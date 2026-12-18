'use strict';

const fs = require('fs');
const path = require('path');
const { Demo, saveContentModels } = require('./demo');
const { loadSample, sampleDigests } = require('./samples');
const {
    normalizeChecks,
    readChecksFile,
    startChecks,
    finishChecks,
    verdictOf,
} = require('./checks');
const { Blocked, firstLine, writeJson, repoRoot, oneLine } = require('./common');
const { describeBuild } = require('./builds');

const EXIT_CODES = { pass: 0, fail: 1, blocked: 2 };
const RESULT_SCHEMA = 2;

/**
 * Load a case from tools/rooster/cases/<id>/case.js and check its shape.
 */
function loadCase(caseDir) {
    const caseDef = require(path.join(caseDir, 'case.js'));
    const origin = `cases/${path.basename(caseDir)}/case.js`;

    caseDef.checks = normalizeChecks(caseDef.checks, origin);
    (caseDef.expectedBaseFailures || []).forEach(id => {
        if (!caseDef.checks.some(check => check.id == id)) {
            throw new Error(`${origin}: expectedBaseFailures names ${id}, which isn't a check.`);
        }
    });

    return caseDef;
}

/**
 * A case made on the spot from a sample and a checks file, for a one-off check (see
 * readChecksFile). Without expectedBaseFailures, verify accepts any failing check on the base; an
 * empty list makes it a control that must pass on both builds. failsOnPurpose is for mapcheck.
 */
function adHocCase(sampleFile, checksFile) {
    const file = readChecksFile(checksFile);

    return {
        id: `ad hoc ${path.basename(sampleFile)}`,
        summary:
            file.about ||
            `${path.basename(sampleFile)} with the checks in ${path.basename(checksFile)}`,
        source: null,
        adHoc: { sample: sampleFile, checks: path.resolve(checksFile), about: file.about },
        sample: path.basename(sampleFile),
        checks: file.checks,
        expectedBaseFailures: file.expectedBaseFailures,
        failsOnPurpose: file.failsOnPurpose,
    };
}

/**
 * Run one case against one demo build and write result.json plus evidence to outDir.
 * Verdicts: pass, fail, or blocked (the run couldn't validly happen). Anything unexpected is
 * blocked, never a pass.
 */
async function runCase(options) {
    const { role, caseDef, caseDir, build, servedBuild, outDir, mode, channel, headed } = options;
    fs.mkdirSync(outDir, { recursive: true });

    const sample = loadSample(path.join(caseDir, caseDef.sample), repoRoot);
    const startTime = Date.now();
    const result = {
        schemaVersion: RESULT_SCHEMA,
        harness: options.harness,
        case: { id: caseDef.id, summary: caseDef.summary, source: caseDef.source },
        role,
        requestedBuild: describeRequestedBuild(build),
        observedBuild: null,
        injectedFault: options.injectedFault || null,
        sample: {
            file: sample.name,
            format: sample.format,
            ...sampleDigests(sample),
            bytes: sample.bytes,
            warnings: sample.warnings,
        },
        mode,
        browser: { channel, version: null, headless: !headed },
        verdict: 'blocked',
        reasonCode: 'not-run',
        reason: 'The run did not finish.',
        checks: caseDef.checks.map(check => ({
            id: check.id,
            kind: check.kind,
            basis: check.basis || null,
            passed: null,
        })),
        houseRules: null,
        observed: {},
        artifacts: {},
        contentModels: null,
        notes: [],
        startedAt: new Date(startTime).toISOString(),
    };
    let demo = null;

    try {
        [build, servedBuild].forEach(item => {
            if (!item.ok) {
                throw new Blocked(
                    'build-failed',
                    `Couldn't build ${item.requestedSha}: ${item.error}`
                );
            }
        });

        demo = await Demo.launch({
            build,
            servedBuild,
            knownBuilds: options.knownBuilds,
            channel,
            headed,
            videoDir: path.join(outDir, '.video'),
        });
        result.browser = demo.browserInfo;
        await demo.open();
        result.observedBuild = demo.buildCheck;
        result.observed.hasHook = demo.hasHook;
        await drive(demo, result, { caseDef, sample, mode, outDir });
    } catch (error) {
        if (demo && demo.buildCheck && !result.observedBuild) {
            result.observedBuild = demo.buildCheck;
        }

        if (error instanceof Blocked) {
            setVerdict(result, 'blocked', error.code, error.message);
        } else {
            setVerdict(
                result,
                'blocked',
                'harness-error',
                `The harness failed: ${firstLine(error)}`
            );
        }
    } finally {
        if (demo) {
            if (await demo.close(path.join(outDir, 'paste.webm'))) {
                result.artifacts.clip = 'paste.webm';
            }
            result.notes.push(...demo.notes);
        }

        result.finishedAt = new Date().toISOString();
        result.elapsedMs = Date.now() - startTime;
        result.exitCode = EXIT_CODES[result.verdict];
        writeJson(path.join(outDir, 'result.json'), result);
    }

    return result;
}

async function drive(demo, result, { caseDef, sample, mode, outDir }) {
    const played = await demo.play(sample, { mode });
    const paste = played.paste;

    if (played.steps) {
        result.observed.steps = played.steps;
    }

    if (paste) {
        fs.writeFileSync(path.join(outDir, 'received-clipboard.html'), paste.receivedHtml || '');
        result.artifacts.receivedClipboard = 'received-clipboard.html';
        result.observed.paste = {
            pasteEvent: paste.pasteEvent,
            beforePaste: paste.beforePaste,
            pasteSource: paste.pasteSource,
            handled: paste.handled,
            editorChanged: paste.editorChanged,
            settled: paste.settled,
        };
    }

    if (caseDef.pasteSource && !paste) {
        throw new Blocked(
            'wrong-paste-source',
            `This case needs the ${caseDef.pasteSource} paste path, but its sample pastes nothing.`
        );
    } else if (caseDef.pasteSource && paste.pasteSource.source !== caseDef.pasteSource) {
        throw paste.hasHook
            ? new Blocked(
                  'wrong-paste-source',
                  `The paste took the ${paste.pasteSource.source} path (${paste.pasteSource.evidence}), not ${caseDef.pasteSource}, so it can't test this case.`
              )
            : new Blocked(
                  'needs-devtools-hook',
                  `This case needs the ${caseDef.pasteSource} paste path, which this build can't report: ${paste.pasteSource.evidence}`
              );
    }

    const results = await startChecks(demo, caseDef.checks);
    const state = await demo.readState({ styles: false, liveModel: true });

    result.contentModels = saveContentModels(outDir, state, result.artifacts);
    fs.writeFileSync(path.join(outDir, 'editor.html'), state.html || '');
    result.artifacts.editorHtml = 'editor.html';

    await demo.screenshot(path.join(outDir, 'screenshot.png'));
    result.artifacts.screenshot = 'screenshot.png';

    const measured = results.filter(item => !item.pending && !item.blocked);
    const pending = results.filter(item => item.pending);
    const sofar = verdictOf(measured).verdict;

    await demo.annotate({
        boxes: measured
            .filter(item => item.rect)
            .map(item => ({ rect: item.rect, passed: item.passed })),
        passed: sofar == 'pass',
        lines: [
            `rooster · ${caseDef.id} · ${result.role} ${describeBuild(result.requestedBuild)}`,
            `${describePlay(played, mode)} · ${demo.browserInfo.name} ${demo.browserInfo.version}${
                demo.headed ? '' : ' (headless)'
            }`,
            ...measured.map(item => `${item.passed ? '✓' : '✗'} ${item.summary}`),
            ...(pending.length ? [`Next: ${pending.map(item => item.kind).join(' and ')}`] : []),
            `${sofar.toUpperCase()}${
                pending.length ? ' so far' : ''
            }. Outlines and caption added by rooster after measuring.`,
        ],
    });
    await demo.screenshot(path.join(outDir, 'screenshot-annotated.png'));
    result.artifacts.annotatedScreenshot = 'screenshot-annotated.png';
    await demo.page.waitForTimeout(1200);
    await demo.removeAnnotations();

    await finishChecks(demo, caseDef.checks, results);

    if (pending.length) {
        await demo.screenshot(path.join(outDir, 'screenshot-after-undo.png'));
        result.artifacts.afterUndoScreenshot = 'screenshot-after-undo.png';
    }

    result.checks = results.map(item => {
        const copy = { ...item };
        delete copy.rect;
        delete copy.pending;
        return copy;
    });
    result.observed.pageErrors = demo.pageErrors.slice();
    result.observed.consoleErrors = demo.consoleErrors.slice();
    result.observed.loadErrors = demo.loadErrors;
    result.houseRules = await readHouseRules(demo, results, !!paste, state.text);

    const verdict = verdictOf(results);
    setVerdict(result, verdict.verdict, verdict.reasonCode, verdict.reason);
}

/**
 * How the sample was played, for the annotated screenshot: a paste, steps, or both.
 */
function describePlay({ paste, steps }, mode) {
    return [
        paste ? (mode == 'browser' ? 'Browser paste (Ctrl+V)' : `Paste mode: ${mode}`) : null,
        steps ? `${steps.length} step${steps.length == 1 ? '' : 's'} like a user` : null,
    ]
        .filter(Boolean)
        .join(', then ');
}

/**
 * The house rules every run keeps, whatever the checks ask: a paste was handled (or the run is
 * blocked; only when the sample pastes), no page errors, and one Ctrl+Z undoes the last change.
 * They're reported, not part of the verdict; a check of kind undo or noPageErrors makes one count.
 * Without an undo check, this presses Ctrl+Z once more, after everything else is measured and
 * saved. textBefore is the editor's text right before that Ctrl+Z, which undoRestores keeps with
 * the text after it, for comparing two builds (see undoneChanges in common.js).
 */
async function readHouseRules(demo, results, pasted, textBefore) {
    const rules = {};

    if (pasted) {
        rules.pasteHandled = {
            ok: true,
            detail: demo.hasHook
                ? 'The editor ran beforePaste and finished with a Paste change.'
                : "The editor's content changed.",
        };
    }

    rules.noPageErrors = {
        ok: demo.pageErrors.length == 0,
        detail: demo.pageErrors.length
            ? demo.pageErrors.map(error => error.message).join(' | ')
            : 'No uncaught errors.',
    };

    const undoCheck = results.find(item => item.kind == 'undo' && item.undo);

    if (undoCheck && undoCheck.blocked) {
        // The undo check couldn't compare, such as after an undo or redo key.
        rules.undoRestores = { ok: null, detail: undoCheck.summary };
    } else if (undoCheck) {
        const restored = undoCheck.undo.htmlRestored && undoCheck.undo.modelRestored !== false;

        try {
            // The undo check's Ctrl+Z is the last thing the run did, so the editor still shows its
            // result, all of it.
            const after = await demo.readState({ styles: false });

            rules.undoRestores = {
                ok: restored,
                detail: restored
                    ? `One Ctrl+Z put the editor back to how it was before ${undoCheck.undo.change}.`
                    : `After one Ctrl+Z the editor still differs from before ${
                          undoCheck.undo.change
                      }. It shows: "${undoCheck.undo.textAfter.slice(0, 80)}"`,
                change: undoCheck.undo.change,
                textBefore: oneLine(textBefore),
                textAfter: oneLine(after.text),
            };
        } catch (error) {
            rules.undoRestores = { ok: null, detail: `Couldn't check: ${firstLine(error)}` };
        }
    } else {
        try {
            const undo = await demo.undo();
            rules.undoRestores = {
                ok: undo.compared ? undo.restored : null,
                detail: undo.reason,
                change: undo.change,
                textBefore: oneLine(textBefore),
                textAfter: oneLine(undo.after.text),
            };
        } catch (error) {
            rules.undoRestores = { ok: null, detail: `Couldn't check: ${firstLine(error)}` };
        }
    }

    return rules;
}

function describeRequestedBuild(build) {
    return {
        input: build.requestedSha,
        sha: build.sha,
        patch: build.patch
            ? {
                  file: path.relative(repoRoot, build.patch.file).replace(/\\/g, '/'),
                  sha256: build.patch.sha256,
              }
            : null,
        fromCache: build.fromCache,
        installedThrough: build.installedThrough || null,
    };
}

function setVerdict(result, verdict, reasonCode, reason) {
    result.verdict = verdict;
    result.reasonCode = reasonCode;
    result.reason = reason;
}

module.exports = {
    loadCase,
    adHocCase,
    runCase,
    describeRequestedBuild,
    EXIT_CODES,
    RESULT_SCHEMA,
};
