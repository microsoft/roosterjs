'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const { startServer } = require('./server');

const EDITOR_SELECTOR = '#RoosterJsContentDiv';
const BUNDLE_FILE = 'scripts/demo.js';
const REQUIRED_FILES = ['index.html', BUNDLE_FILE];
const VIEWPORT = { width: 1280, height: 800 };
const BROWSER_NAMES = { msedge: 'Microsoft Edge', chrome: 'Google Chrome' };
const EXIT_CODES = { pass: 0, fail: 1, blocked: 2 };

class Blocked extends Error {
    constructor(code, reason) {
        super(reason);
        this.code = code;
    }
}

/**
 * Run one case against one demo build and write result.json plus evidence to outDir.
 * Verdicts: pass, fail, or blocked (the run couldn't validly happen). Anything unexpected is
 * blocked, never a pass.
 */
async function runCase(options) {
    const {
        role,
        caseDef,
        caseDir,
        expectedBuild,
        outDir,
        mode,
        channel,
        headed,
        harness,
    } = options;
    fs.mkdirSync(outDir, { recursive: true });

    const fixturePath = path.join(caseDir, caseDef.fixture);
    const fixtureHtml = fs.readFileSync(fixturePath, 'utf8').replace(/\r\n/g, '\n');
    const startTime = Date.now();
    const result = {
        schemaVersion: 1,
        harness,
        case: { id: caseDef.id, summary: caseDef.summary, source: caseDef.source },
        role,
        requestedBuild: {
            input: expectedBuild.requestedSha,
            sha: expectedBuild.sha,
            copyHead: expectedBuild.copyHead || null,
        },
        observedBuild: null,
        injectedFault: options.injectedFault || null,
        fixture: {
            file: path.relative(options.repoRoot, fixturePath).replace(/\\/g, '/'),
            sha256: sha256(fixtureHtml),
            bytes: Buffer.byteLength(fixtureHtml),
        },
        mode,
        browser: { channel, name: BROWSER_NAMES[channel], version: null, headless: !headed },
        verdict: 'blocked',
        reasonCode: 'not-run',
        reason: 'The run did not finish.',
        checks: caseDef.checks.map(check => ({
            target: `${check.selector} "${check.text}"`,
            expected: describeStyle(caseDef.shorthand, check.expectedStyle, check.expectedStyle),
            actual: null,
            passed: null,
        })),
        observed: {},
        artifacts: {},
        notes: [],
        startedAt: new Date(startTime).toISOString(),
    };
    const state = { result, outDir, server: null, browser: null, context: null, page: null };

    try {
        await drive(state, options, fixtureHtml);
    } catch (error) {
        if (error instanceof Blocked) {
            setVerdict(result, 'blocked', error.code, error.message);
        } else {
            setVerdict(result, 'blocked', 'harness-error', `The harness failed: ${error.message}`);
        }
    } finally {
        await closeAll(state);
        result.finishedAt = new Date().toISOString();
        result.elapsedMs = Date.now() - startTime;
        result.exitCode = EXIT_CODES[result.verdict];
        fs.writeFileSync(path.join(outDir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
    }

    return result;
}

async function drive(state, options, fixtureHtml) {
    const { result } = state;
    const { caseDef, expectedBuild, servedBuild, mode, channel, headed } = options;

    [expectedBuild, servedBuild].forEach(build => {
        if (!build.ok) {
            throw new Blocked(
                'build-failed',
                `Couldn't build ${build.requestedSha}: ${build.error}`
            );
        }
    });

    const nonce = crypto.randomBytes(8).toString('hex');
    state.server = await startServer(servedBuild.dir, nonce);
    const origin = `http://127.0.0.1:${state.server.port}`;

    try {
        state.browser = await chromium.launch({ channel, headless: !headed });
    } catch (error) {
        throw new Blocked('browser-unavailable', `Couldn't start ${channel}: ${firstLine(error)}`);
    }
    result.browser.version = state.browser.version();
    result.browser.freshProfile = true;
    state.context = await newContext(state);
    await state.context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    const page = (state.page = await state.context.newPage());

    const responses = [];
    page.on('response', response => {
        if (response.url().startsWith(origin + '/')) {
            responses.push(readResponse(response));
        }
    });

    try {
        await page.goto(origin + '/', { waitUntil: 'load', timeout: 60000 });
        await page.waitForSelector(`${EDITOR_SELECTOR}[contenteditable="true"]`, {
            timeout: 30000,
        });
    } catch (error) {
        throw new Blocked(
            'demo-not-ready',
            `The demo editor didn't load (it needs React and Fluent UI from cdnjs): ${firstLine(
                error
            )}`
        );
    }

    result.observedBuild = checkBuild(
        await Promise.all(responses),
        expectedBuild,
        options.knownBuilds,
        nonce,
        origin
    );

    if (!result.observedBuild.matchesRequested) {
        throw new Blocked('wrong-build', result.observedBuild.reason);
    }

    const initialText = await page.$eval(EDITOR_SELECTOR, element => element.textContent);
    if (initialText.trim()) {
        throw new Blocked('editor-not-empty', 'The editor had content before the paste.');
    }

    await page.evaluate(installObservers);
    await page.click(EDITOR_SELECTOR);
    await page.waitForTimeout(500);

    const pasteInput = {
        selector: EDITOR_SELECTOR,
        html: fixtureHtml,
        text: htmlToText(fixtureHtml),
    };

    if (mode == 'browser') {
        try {
            await page.evaluate(writeClipboard, pasteInput);
        } catch (error) {
            throw new Blocked(
                'clipboard-unavailable',
                `Couldn't put the fixture on the clipboard: ${firstLine(error)}`
            );
        }
        await page.keyboard.press('ControlOrMeta+V');
    } else {
        await page.evaluate(dispatchSyntheticPaste, pasteInput);
    }

    await waitFor(
        page,
        () => window.__roosterVerify.pasteEvents.length > 0,
        5000,
        () => {
            throw new Blocked(
                'no-paste-event',
                mode == 'browser' ? 'Ctrl+V did not fire a paste event.' : 'No paste event fired.'
            );
        }
    );
    await waitFor(
        page,
        () => window.__roosterVerify.beforePaste.length > 0,
        10000,
        () => {
            throw new Blocked(
                'paste-not-handled',
                'A paste event fired, but the editor never started a paste (no beforePaste event).'
            );
        }
    );

    const record = await page.evaluate(() => window.__roosterVerify);
    const pasteEvent = record.pasteEvents[0];
    const beforePaste = record.beforePaste[0];
    const pastePath = caseDef.pastePath;
    const processorName = beforePaste.processorOverride[pastePath.processorOverride];

    writeArtifact(state, 'receivedClipboard', 'received-clipboard.html', pasteEvent.html);
    result.observed.pasteEvent = { isTrusted: pasteEvent.isTrusted, types: pasteEvent.types };
    result.observed.beforePaste = beforePaste;
    result.observed.pasteSource =
        processorName == pastePath.processorName ? pastePath.source : null;

    if (mode == 'browser' && !pasteEvent.isTrusted) {
        throw new Blocked(
            'untrusted-paste',
            'The paste event was not trusted, so it did not come from a browser paste.'
        );
    }

    if (!result.observed.pasteSource) {
        throw new Blocked(
            'wrong-paste-source',
            `The paste didn't take the ${pastePath.source} path: processorOverride.${
                pastePath.processorOverride
            } was ${processorName || 'not set'}, expected ${pastePath.processorName}.`
        );
    }

    const targets = caseDef.checks.map(check => ({
        editor: EDITOR_SELECTOR,
        selector: check.selector,
        text: check.text,
    }));
    await page.waitForFunction(findTargets, targets, { timeout: 10000 }).catch(() => {});
    await page.evaluate(
        () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    );
    await page.waitForTimeout(300);

    const properties = [
        ...new Set(caseDef.checks.flatMap(check => Object.keys(check.expectedStyle))),
    ];
    const measured = await page.evaluate(measureTargets, { targets, properties });
    const property = caseDef.shorthand || 'style';

    result.checks.forEach((check, index) => {
        const expectedStyle = caseDef.checks[index].expectedStyle;
        const found = measured[index];

        check.actual = found ? describeStyle(caseDef.shorthand, expectedStyle, found.style) : null;
        check.passed =
            !!found &&
            Object.keys(expectedStyle).every(key => found.style[key] === expectedStyle[key]);
    });

    const missing = result.checks.filter(check => !check.actual);
    const mismatched = result.checks.filter(check => check.actual && !check.passed);

    if (missing.length) {
        setVerdict(
            result,
            'fail',
            'target-missing',
            `The paste finished, but ${missing
                .map(check => check.target)
                .join(' and ')} never appeared.`
        );
    } else if (mismatched.length) {
        setVerdict(
            result,
            'fail',
            'style-mismatch',
            mismatched
                .map(
                    check =>
                        `${check.target} ${property} is ${check.actual.summary}; expected ${check.expected.summary}`
                )
                .join('. ') + '.'
        );
    } else {
        setVerdict(
            result,
            'pass',
            'pass',
            result.checks
                .map(check => `${check.target} ${property} is ${check.actual.summary}`)
                .join('; ') + ', as expected.'
        );
    }

    writeArtifact(
        state,
        'contentModel',
        'content-model.json',
        await page.evaluate(readContentModel, EDITOR_SELECTOR)
    );
    await page.screenshot({ path: path.join(state.outDir, 'screenshot.png') });
    result.artifacts.screenshot = 'screenshot.png';

    await page.evaluate(annotate, {
        boxes: measured
            .map(
                (found, index) => found && { rect: found.rect, passed: result.checks[index].passed }
            )
            .filter(Boolean),
        passed: result.verdict == 'pass',
        lines: [
            `rooster verify · ${caseDef.id} · ${result.role} ${short(result.requestedBuild.sha)}`,
            `${mode == 'browser' ? 'Browser paste (Ctrl+V)' : `Paste mode: ${mode}`} · ${
                result.browser.name
            } ${result.browser.version}${headed ? '' : ' (headless)'}`,
            ...result.checks.map(
                check =>
                    `${check.passed ? '✓' : '✗'} ${check.target} ${property}: ${
                        check.actual ? check.actual.summary : 'missing'
                    } (expected ${check.expected.summary})`
            ),
            `${result.verdict.toUpperCase()}. Outlines and caption added by verify after measuring.`,
        ],
    });
    await page.screenshot({ path: path.join(state.outDir, 'screenshot-annotated.png') });
    result.artifacts.annotatedScreenshot = 'screenshot-annotated.png';
    await page.waitForTimeout(1500);
}

async function newContext(state) {
    const options = { viewport: VIEWPORT };

    try {
        state.videoDir = path.join(state.outDir, '.video');
        return await state.browser.newContext({
            ...options,
            recordVideo: { dir: state.videoDir, size: VIEWPORT },
        });
    } catch (error) {
        state.videoDir = null;
        state.result.notes.push(`No clip: video recording failed (${firstLine(error)}).`);
        return state.browser.newContext(options);
    }
}

async function closeAll(state) {
    const { result, page } = state;

    try {
        if (page && !result.artifacts.screenshot && !page.isClosed()) {
            await page.screenshot({ path: path.join(state.outDir, 'screenshot.png') });
            result.artifacts.screenshot = 'screenshot.png';
        }
    } catch {}

    try {
        if (state.context) {
            await state.context.close();
        }
        if (page && state.videoDir && page.video()) {
            await page.video().saveAs(path.join(state.outDir, 'paste.webm'));
            result.artifacts.clip = 'paste.webm';
        }
    } catch (error) {
        result.notes.push(`No clip: ${firstLine(error)}`);
    }

    if (state.videoDir) {
        fs.rmSync(state.videoDir, { recursive: true, force: true });
    }
    if (state.browser) {
        await state.browser.close().catch(() => {});
    }
    if (state.server) {
        await state.server.close();
    }
}

/**
 * Compare what the browser actually loaded with the build of the requested commit.
 */
function checkBuild(responses, expectedBuild, knownBuilds, nonce, origin) {
    const problems = [];
    const loaded = responses.filter(response => response.status == 200);

    responses.forEach(response => {
        if (response.nonce !== nonce) {
            problems.push(`${response.path} came from a server this run didn't start`);
        }
    });
    loaded.forEach(file => {
        const expected = expectedBuild.files[file.path];

        if (!expected) {
            problems.push(`${file.path} isn't part of the build of ${short(expectedBuild.sha)}`);
        } else if (expected.sha256 !== file.sha256) {
            problems.push(
                `${file.path} has sha256 ${file.sha256.slice(0, 12)}, but the build of ${short(
                    expectedBuild.sha
                )} has ${expected.sha256.slice(0, 12)}`
            );
        }
    });
    REQUIRED_FILES.forEach(file => {
        if (!loaded.some(response => response.path == file)) {
            problems.push(`${file} was never loaded`);
        }
    });

    const bundle = loaded.find(file => file.path == BUNDLE_FILE);
    const builtFrom =
        bundle &&
        knownBuilds.find(build => build.ok && build.files[BUNDLE_FILE].sha256 == bundle.sha256);

    if (problems.length && builtFrom && builtFrom.sha != expectedBuild.sha) {
        problems.push(`the loaded bundle is the build of ${short(builtFrom.sha)}`);
    }

    return {
        url: origin + '/',
        nonce,
        files: responses,
        bundleSha256: bundle ? bundle.sha256 : null,
        expectedBundleSha256: expectedBuild.files[BUNDLE_FILE].sha256,
        bundleBuiltFrom: builtFrom ? builtFrom.sha : null,
        matchesRequested: problems.length == 0,
        reason: problems.length
            ? `The page did not serve the build of ${short(expectedBuild.sha)}: ${problems.join(
                  '; '
              )}.`
            : `The page served the build of ${short(expectedBuild.sha)}.`,
    };
}

async function readResponse(response) {
    const url = new URL(response.url());
    let body = null;

    try {
        body = await response.body();
    } catch {}

    return {
        path: url.pathname == '/' ? 'index.html' : url.pathname.slice(1),
        status: response.status(),
        nonce: response.headers()['x-rooster-run'] || null,
        sha256: body ? sha256(body) : null,
        bytes: body ? body.length : 0,
    };
}

async function waitFor(page, predicate, timeout, onTimeout) {
    try {
        await page.waitForFunction(predicate, null, { timeout });
    } catch {
        onTimeout();
    }
}

function setVerdict(result, verdict, reasonCode, reason) {
    result.verdict = verdict;
    result.reasonCode = reasonCode;
    result.reason = reason;
}

function writeArtifact(state, key, fileName, content) {
    if (content != null) {
        fs.writeFileSync(path.join(state.outDir, fileName), content);
        state.result.artifacts[key] = fileName;
    }
}

function describeStyle(shorthand, expectedStyle, style) {
    const values = {};
    Object.keys(expectedStyle).forEach(key => (values[key] = style[key]));

    const sides = shorthand
        ? ['Top', 'Right', 'Bottom', 'Left'].map(side => style[shorthand + side])
        : [];
    const summary =
        sides.length && sides.every(Boolean)
            ? shorthandOf(sides)
            : Object.keys(values)
                  .map(key => `${key} ${values[key]}`)
                  .join(', ');

    return { ...values, summary };
}

function shorthandOf([top, right, bottom, left]) {
    if (left != right) {
        return `${top} ${right} ${bottom} ${left}`;
    } else if (bottom != top) {
        return `${top} ${right} ${bottom}`;
    } else if (right != top) {
        return `${top} ${right}`;
    }

    return top;
}

function htmlToText(html) {
    return html
        .replace(/<\/(p|li|tr|div)>/gi, '\n')
        .replace(/<\/td>/gi, '\t')
        .replace(/<[^>]*>/g, '')
        .replace(/[ \t]*\n\s*/g, '\n')
        .trim();
}

function sha256(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
}

function short(sha) {
    return (sha || '').slice(0, 7);
}

function firstLine(error) {
    return String((error && error.message) || error).split('\n')[0];
}

// The functions below run inside the page.

function installObservers() {
    const record = { pasteEvents: [], beforePaste: [] };
    const namesOf = map => {
        const names = {};
        Object.keys(map || {}).forEach(key => {
            const value = map[key];
            names[key] = Array.isArray(value)
                ? value.map(item => (item && item.name) || '(anonymous)')
                : (value && value.name) || '(anonymous)';
        });
        return names;
    };

    window.__roosterVerify = record;
    document.addEventListener(
        'paste',
        event => {
            const data = event.clipboardData;
            record.pasteEvents.push({
                isTrusted: event.isTrusted,
                types: data ? Array.from(data.types) : [],
                html: data ? data.getData('text/html') : '',
            });
        },
        true
    );

    // The DevTools hook contract (RoosterJsDevToolsHook) reports plugin events after every plugin
    // has handled them, so this sees which paste path PastePlugin chose. It only observes.
    window.__ROOSTERJS_DEVTOOLS_HOOK__ = {
        onPluginEvent: (editor, event) => {
            if (event.eventType == 'beforePaste') {
                const option = event.domToModelOption || {};
                record.beforePaste.push({
                    pasteType: event.pasteType,
                    pasteNativeEvent: !!event.clipboardData.pasteNativeEvent,
                    clipboardTypes: event.clipboardData.types || [],
                    processorOverride: namesOf(option.processorOverride),
                    additionalFormatParsers: namesOf(option.additionalFormatParsers),
                });
            }
        },
    };
}

async function writeClipboard({ html, text }) {
    await navigator.clipboard.write([
        new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
    ]);
}

function dispatchSyntheticPaste({ selector, html, text }) {
    const data = new DataTransfer();
    data.setData('text/html', html);
    data.setData('text/plain', text);
    document
        .querySelector(selector)
        .dispatchEvent(
            new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
        );
}

function findTargets(targets) {
    return targets.every(({ editor, selector, text }) =>
        Array.from(document.querySelectorAll(`${editor} ${selector}`)).some(
            element => element.textContent.trim() == text
        )
    );
}

function measureTargets({ targets, properties }) {
    return targets.map(({ editor, selector, text }) => {
        const element = Array.from(document.querySelectorAll(`${editor} ${selector}`)).find(
            item => item.textContent.trim() == text
        );

        if (!element) {
            return null;
        }

        const computed = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        const style = {};

        properties.forEach(property => (style[property] = computed[property]));

        return {
            style,
            rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        };
    });
}

function readContentModel(editorSelector) {
    const root = document.querySelector(editorSelector);
    const editors = window.__ROOSTERJS_DEVTOOLS_EDITORS__ || [];
    const match = editors.find(
        item => !item.isDisposed() && item.getDOMHelper().isNodeInEditor(root)
    );

    return match ? JSON.stringify(match.getContentModelCopy('disconnected'), null, 2) : null;
}

function annotate({ boxes, passed, lines }) {
    const colorOf = isPassing => (isPassing ? '#1a7f37' : '#cf222e');
    const caption = document.createElement('div');

    boxes.forEach(({ rect, passed: isPassing }) => {
        const box = document.createElement('div');
        Object.assign(box.style, {
            position: 'fixed',
            left: `${rect.left - 3}px`,
            top: `${rect.top - 3}px`,
            width: `${rect.width + 6}px`,
            height: `${rect.height + 6}px`,
            outline: `2px solid ${colorOf(isPassing)}`,
            pointerEvents: 'none',
            zIndex: '2147483647',
        });
        document.body.append(box);
    });

    caption.textContent = lines.join('\n');
    Object.assign(caption.style, {
        position: 'fixed',
        right: '24px',
        bottom: '24px',
        maxWidth: '680px',
        whiteSpace: 'pre-wrap',
        font: '15px/1.5 "Segoe UI", sans-serif',
        color: '#1f2328',
        background: passed ? '#dafbe1' : '#ffebe9',
        border: `2px solid ${colorOf(passed)}`,
        borderRadius: '6px',
        padding: '10px 14px',
        pointerEvents: 'none',
        zIndex: '2147483647',
    });
    document.body.append(caption);
}

module.exports = { runCase };
