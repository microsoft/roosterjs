'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');
const scripts = require('./pageScripts');
const { BUNDLE_FILE, describeBuild } = require('./builds');
const { serveCopies, countCopies, describeMissing } = require('./cdn');
const { inferPasteSource, describePasteSource, WAC_IDENTIFY_SELECTOR } = require('./pasteSource');
const { sampleDigests } = require('./samples');
const { startServer } = require('./server');
const {
    CLICKS,
    describeStep,
    describeTarget,
    macKeyProblem,
    macHeldKeyProblem,
    macDropProblem,
    macHeldWarning,
    characterOf,
} = require('./steps');
const {
    Blocked,
    firstLine,
    sha256,
    short,
    sleep,
    writeJson,
    describeRecordingProblem,
} = require('./common');

const EDITOR_SELECTOR = '#RoosterJsContentDiv';
// The Content Model's selection flags: any selected item's (Selectable), an image selected as an
// image (ContentModelImage), and the document's (ContentModelDocument).
const SELECTION_FLAGS = ['isSelected', 'isSelectedAsImageSelection', 'hasRevertedRangeSelection'];
// How many of an ambiguous target's matches a message names.
const MAX_NAMED_MATCHES = 10;
const REQUIRED_FILES = ['index.html', BUNDLE_FILE];
const VIEWPORT = { width: 1280, height: 800 };
const BROWSER_NAMES = { msedge: 'Microsoft Edge', chrome: 'Google Chrome' };
const NO_HOOK_NOTE =
    'This build has no DevTools hook (it was added in #3455), so the Content Model and the paste path are unavailable.';

// Computed styles recorded for every element in the editor, for diffs and observations.
const STYLE_PROPS = [
    'display',
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'color',
    'background-color',
    'text-decoration-line',
    'vertical-align',
    'line-height',
    'text-align',
    'text-indent',
    'white-space',
    'direction',
    'list-style-type',
    'list-style-position',
    'margin-top',
    'margin-right',
    'margin-bottom',
    'margin-left',
    'padding-top',
    'padding-right',
    'padding-bottom',
    'padding-left',
    'border-top-width',
    'border-top-style',
    'border-top-color',
    'border-right-width',
    'border-right-style',
    'border-right-color',
    'border-bottom-width',
    'border-bottom-style',
    'border-bottom-color',
    'border-left-width',
    'border-left-style',
    'border-left-color',
    'width',
    'height',
];

/**
 * One demo build served on 127.0.0.1 and open in a fresh browser profile, driven like a user.
 */
class Demo {
    /**
     * @param options.build The build that was asked for.
     * @param options.servedBuild The build to actually serve (differs only in the wrong-build
     * self-test).
     * @param options.knownBuilds Builds this run knows, to name the one a wrong page came from.
     * @param options.channel msedge or chrome.
     * @param options.headed Show the browser window.
     * @param options.videoDir Record a clip into this folder.
     */
    static async launch({ build, servedBuild, knownBuilds, channel, headed, videoDir }) {
        const demo = new Demo();
        demo.build = build;
        demo.knownBuilds = knownBuilds || [build];
        demo.channel = channel;
        demo.headed = !!headed;
        demo.nonce = crypto.randomBytes(8).toString('hex');
        demo.pageErrors = [];
        demo.consoleErrors = [];
        demo.notes = [];

        try {
            demo.server = await startServer((servedBuild || build).dir, demo.nonce);
            demo.origin = `http://127.0.0.1:${demo.server.port}`;

            try {
                demo.browser = await chromium.launch({ channel, headless: !headed });
            } catch (error) {
                throw new Blocked(
                    'browser-unavailable',
                    `Couldn't start ${channel}: ${firstLine(error)}`
                );
            }

            const contextOptions = { viewport: VIEWPORT };

            if (videoDir) {
                try {
                    demo.videoDir = videoDir;
                    demo.context = await demo.browser.newContext({
                        ...contextOptions,
                        recordVideo: { dir: videoDir, size: VIEWPORT },
                    });
                } catch (error) {
                    demo.videoDir = null;
                    demo.notes.push(`No clip: video recording failed (${firstLine(error)}).`);
                }
            }

            demo.context = demo.context || (await demo.browser.newContext(contextOptions));
            // What the page loads from other hosts comes from rooster's copies (see cdn.js).
            demo.copies = await serveCopies(demo.context, url => url.origin == demo.origin);
            await demo.context.grantPermissions(['clipboard-read', 'clipboard-write'], {
                origin: demo.origin,
            });
            await demo.context.addInitScript(scripts.installObservers, {
                wacSelector: WAC_IDENTIFY_SELECTOR,
                editorSelector: EDITOR_SELECTOR,
            });
            try {
                demo.page = await demo.context.newPage();
            } catch (error) {
                // Playwright opens a page that records a clip only with its ffmpeg.
                throw demo.videoDir
                    ? new Blocked(
                          'clip-unavailable',
                          `Couldn't open a page that records a clip: ${describeRecordingProblem(
                              firstLine(error)
                          )}`
                      )
                    : error;
            }
            demo.page.on('pageerror', error =>
                demo.pageErrors.push({ message: firstLine(error), at: new Date().toISOString() })
            );
            demo.page.on('console', message => {
                if (message.type() == 'error') {
                    demo.consoleErrors.push({
                        text: message.text().slice(0, 500),
                        url: (message.location() || {}).url || null,
                    });
                }
            });
            demo.page.on('response', response => {
                if (demo.responses && response.url().startsWith(demo.origin + '/')) {
                    demo.responses.push(readResponse(response));
                }
            });
            // rooster answers every file picker itself, so none shows, and a file step picks a
            // file in the one the step before opened (see pickFile and takeStep).
            demo.page.on('filechooser', chooser => (demo.fileChooser = chooser));
        } catch (error) {
            await demo.close();
            throw error;
        }

        return demo;
    }

    get browserInfo() {
        return {
            channel: this.channel,
            name: BROWSER_NAMES[this.channel],
            version: this.browser ? this.browser.version() : null,
            headless: !this.headed,
            freshProfile: true,
        };
    }

    /**
     * Load the demo fresh (a new page load, so a new editor and undo stack) and prove the page
     * served the requested build. Returns the build check; a mismatch throws Blocked.
     */
    async open() {
        const page = this.page;
        this.responses = [];
        this.pageErrors.length = 0;
        this.consoleErrors.length = 0;
        this.prePaste = null;
        this.lastPaste = null;
        this.lastChange = null;
        this.preview = null;
        this.stateNote = null;
        this.fileChooser = null;
        const failedBefore = this.copies.failed.length;

        try {
            await page.goto(this.origin + '/', { waitUntil: 'load', timeout: 60000 });
            await page.waitForSelector(`${EDITOR_SELECTOR}[contenteditable="true"]`, {
                timeout: 30000,
            });
        } catch (error) {
            const missing = this.copies.failed.slice(failedBefore);

            throw new Blocked(
                'demo-not-ready',
                missing.length
                    ? `The demo editor didn't load. ${describeMissing(
                          missing,
                          this.build.sha
                      )} (${firstLine(error)})`
                    : `The demo editor didn't load: ${firstLine(error)}`
            );
        }

        const responses = await Promise.all(this.responses);
        this.responses = null;
        this.buildCheck = checkBuild(
            responses,
            this.build,
            this.knownBuilds,
            this.nonce,
            this.origin
        );

        if (!this.buildCheck.matchesRequested) {
            throw new Blocked('wrong-build', this.buildCheck.reason);
        }

        // Errors while the demo loads aren't the paste's, so keep them apart.
        this.loadErrors = this.pageErrors.splice(0);
        this.loadConsoleErrors = this.consoleErrors.splice(0);

        const state = await this.readState({ styles: false });
        this.hasHook = state.hasHook;

        if (state.text.trim()) {
            throw new Blocked('editor-not-empty', 'The editor had content before the paste.');
        }

        return this.buildCheck;
    }

    /**
     * Paste a sample like a user: focus the editor, put the sample on the clipboard, press Ctrl+V,
     * and wait until the editor settles. mode 'synthetic-event' dispatches a paste event from
     * script instead; only 'browser' proves the user path.
     */
    async paste(sample, { mode = 'browser' } = {}) {
        const page = this.page;

        await page.click(EDITOR_SELECTOR);
        await sleep(300);
        await page.evaluate(() => {
            const record = window.__rooster;
            record.pasteEvents.length = 0;
            record.beforePaste.length = 0;
            record.contentChanged.length = 0;
        });
        this.prePaste = await this.readState({ styles: false });
        // One Ctrl+Z should undo the last change, and this paste is it until a step changes more.
        this.lastChange = { before: this.prePaste, label: 'the paste' };

        const input = {
            selector: EDITOR_SELECTOR,
            html: sample.html,
            text: sample.text,
            imageDataUri: sample.imageDataUri,
            customTypes: sample.customTypes || [],
        };
        let customTypes = null;

        if (mode == 'browser') {
            customTypes = await this.writeClipboard(sample);
            await page.keyboard.press('ControlOrMeta+V');
        } else if (mode == 'synthetic-event') {
            await page.evaluate(scripts.dispatchSyntheticPaste, input);
        } else {
            throw new Error(`Unknown paste mode ${mode}`);
        }

        const hasPasteEvent = await waitUntil(
            page,
            () => window.__rooster.pasteEvents.length > 0,
            5000
        );

        if (!hasPasteEvent) {
            throw new Blocked(
                'no-paste-event',
                mode == 'browser' ? 'Ctrl+V did not fire a paste event.' : 'No paste event fired.'
            );
        }

        if (this.hasHook) {
            await waitUntil(
                page,
                () => window.__rooster.contentChanged.some(event => event.source == 'Paste'),
                10000
            );
        } else {
            await waitUntil(
                page,
                ({ selector, html }) => document.querySelector(selector).innerHTML !== html,
                10000,
                { selector: EDITOR_SELECTOR, html: this.prePaste.html }
            );
        }

        const settled = await this.waitForSettle();
        const record = await page.evaluate(() => window.__rooster);
        const after = await this.readState({ styles: false });
        const pasteEvent = record.pasteEvents[0];
        const beforePaste = record.beforePaste[0] || null;
        // RoosterJS's detection rules on the clipboard as received; this needs no DevTools hook.
        const clipboard = await this.scratchPage()
            .then(scratch =>
                scratch.evaluate(scripts.clipboardFacts, {
                    html: pasteEvent.html,
                    types: pasteEvent.types,
                    wacSelector: WAC_IDENTIFY_SELECTOR,
                })
            )
            .catch(error => ({ unavailable: firstLine(error) }));
        const result = {
            mode,
            sample: {
                name: sample.name,
                file: sample.file,
                format: sample.format,
                ...sampleDigests(sample),
                warnings: sample.warnings,
            },
            pasteEvent: {
                isTrusted: pasteEvent.isTrusted,
                types: pasteEvent.types,
                htmlSha256: pasteEvent.html ? sha256(pasteEvent.html) : null,
                textMatches: normalizeNewlines(pasteEvent.text) == normalizeNewlines(sample.text),
            },
            receivedHtml: pasteEvent.html,
            customTypes: input.customTypes.length
                ? {
                      requested: input.customTypes.map(item => item.type),
                      written: customTypes ? customTypes.written : null,
                      received: input.customTypes
                          .map(item => item.type)
                          .filter(type => pasteEvent.types.includes(type)),
                      error: customTypes ? customTypes.error : null,
                  }
                : null,
            hasHook: this.hasHook,
            beforePaste,
            pasteChanged: !!record.contentChanged.find(event => event.source == 'Paste'),
            pasteSource: describePasteSource(
                this.hasHook
                    ? inferPasteSource(beforePaste)
                    : { source: null, inferred: false, evidence: NO_HOOK_NOTE },
                this.hasHook ? beforePaste : null,
                clipboard
            ),
            editorChanged: after.html != this.prePaste.html,
            settled,
        };

        result.handled = this.hasHook ? !!beforePaste && result.pasteChanged : result.editorChanged;

        if (mode == 'browser' && !pasteEvent.isTrusted) {
            throw new Blocked(
                'untrusted-paste',
                'The paste event was not trusted, so it did not come from a browser paste.'
            );
        } else if (mode == 'browser' && !result.pasteEvent.textMatches) {
            throw new Blocked(
                'clipboard-mismatch',
                "The paste event's text/plain isn't the sample's, so something else was on the clipboard."
            );
        } else if (!result.handled) {
            throw new Blocked(
                'paste-not-handled',
                this.hasHook
                    ? 'A paste event fired, but the editor never finished a paste (no beforePaste and contentChanged events).'
                    : "A paste event fired, but the editor's content didn't change."
            );
        }

        this.lastPaste = result;
        return result;
    }

    /**
     * A blank page in a context of its own, for parsing HTML. The demo's CSP lets only DOMPurify
     * make TrustedHTML, so the demo page can't parse a plain string, and rooster leaves it alone.
     */
    async scratchPage() {
        if (!this.scratch || this.scratch.isClosed()) {
            const context = await this.browser.newContext();
            this.scratch = await context.newPage();
        }

        return this.scratch;
    }

    /**
     * Whether two editor HTML strings make the same DOM. Attribute order doesn't count: the editor
     * can write a table's id before or after its style, depending on how it last rendered it. With
     * ignoreSelectionIds, neither do tables' and images' ids: selecting table cells or an image
     * gives it an id (ensureUniqueId in roosterjs-content-model-core) without an undo snapshot.
     */
    async sameHtml(first, second, { ignoreSelectionIds = false } = {}) {
        if (first == second) {
            return true;
        }

        const scratch = await this.scratchPage();

        return scratch.evaluate(
            ([a, b, ignoreIds]) => {
                const parse = html => {
                    const template = document.createElement('template');
                    template.innerHTML = html;
                    if (ignoreIds) {
                        template.content
                            .querySelectorAll('table[id], img[id]')
                            .forEach(element => element.removeAttribute('id'));
                    }
                    return template.content;
                };

                return parse(a).isEqualNode(parse(b));
            },
            [first || '', second || '', ignoreSelectionIds]
        );
    }

    /**
     * For a list check with markersInside: each list item's marker ink, from pixels, against the
     * inner edge of the nearest ancestor matching markersInside. Scroll positions are put back.
     */
    async measureMarkerInk(check, items) {
        const page = this.page;
        const results = [];

        await page.evaluate(scripts.saveScroll, EDITOR_SELECTOR);
        try {
            for (let index = 0; index < items.length; index++) {
                const item = items[index];
                const band = await page.evaluate(scripts.markerBand, {
                    selector: EDITOR_SELECTOR,
                    liIndex: item.liIndex,
                    within: check.expect.markersInside,
                });
                const result = { index, text: item.text, ...band };

                if (band.hasAncestor && !band.error) {
                    const png = await page.screenshot({ clip: band.clip });
                    Object.assign(
                        result,
                        await page.evaluate(scripts.inkScan, {
                            selector: EDITOR_SELECTOR,
                            liIndex: item.liIndex,
                            clip: band.clip,
                            png: png.toString('base64'),
                        })
                    );
                }
                results.push(result);
            }
        } finally {
            await page.evaluate(scripts.restoreScroll).catch(() => {});
        }

        return results;
    }

    /**
     * Each of the editor's li elements' bullet or number as the browser renders it, trimmed, such
     * as "1.", "2.1", "a)", or "•", in document order: "" for an item that shows none, and null
     * for an li the browser doesn't take for a list item, such as one with role="none". A
     * ::marker's text isn't in the DOM, so this reads Chromium's accessibility tree, which
     * resolves the list's counters and list-style-type the way the page shows them.
     */
    async readMarkerTexts() {
        const client = await this.page.context().newCDPSession(this.page);

        try {
            const { root } = await client.send('DOM.getDocument', { depth: 0 });
            const { nodeId: editorId } = await client.send('DOM.querySelector', {
                nodeId: root.nodeId,
                selector: EDITOR_SELECTOR,
            });
            const { nodeIds: itemIds } = await client.send('DOM.querySelectorAll', {
                nodeId: editorId,
                selector: 'li',
            });
            const query = role =>
                client.send('Accessibility.queryAXTree', { nodeId: editorId, role });
            const { nodes: items } = await query('listitem');
            const { nodes: markers } = await query('ListMarker');
            const { nodeIds: itemNodeIds } = await client.send(
                'DOM.pushNodesByBackendIdsToFrontend',
                {
                    backendNodeIds: items.map(item => item.backendDOMNodeId),
                }
            );
            const texts = itemIds.map(() => null);

            items.forEach((item, index) => {
                const marker = markers.find(node => node.parentId == item.nodeId);
                const at = itemIds.indexOf(itemNodeIds[index]);

                if (at >= 0) {
                    texts[at] = marker
                        ? String((marker.name && marker.name.value) || '').trim()
                        : '';
                }
            });
            return texts;
        } finally {
            await client.detach().catch(() => {});
        }
    }

    /**
     * Press keys like a user, in order. Each is a Playwright key name or chord, such as Control,
     * t, Enter, or Control+Z. Keys go to whatever has focus; with nothing focused, the editor.
     * Returns the paste types of any pastes the editor made meanwhile, such as a "(Ctrl)" option,
     * and the "(Ctrl)" paste options before and after (see pasteOptionsState).
     */
    async pressKeys(keys) {
        const page = this.page;
        const before = await this.pasteCount();
        const optionsBefore = await page.evaluate(scripts.pasteOptionsState);
        const focusedEditor = await this.focusEditorIfNothingIs();

        for (const key of keys) {
            await page.keyboard.press(key);
        }
        await this.waitForSettle();

        return {
            keys,
            focusedEditor,
            pastes: await this.pastesSince(before),
            pasteOptions: {
                before: optionsBefore,
                after: await page.evaluate(scripts.pasteOptionsState),
            },
        };
    }

    /**
     * Type text like a user, one key at a time, into whatever has focus; with nothing focused, the
     * editor. A character Playwright's US keyboard layout has is a key press. A character another
     * keyboard layout has a key for, such as a Hebrew letter or é (see typedByLayout), goes as a
     * key press with that character as its text, the way that layout sends it. Anything else, such
     * as an emoji, a keycap such as 1️⃣, or Chinese, Japanese, or Korean text, goes in one
     * character at a time as text input with no key press, which the editor's undo doesn't count
     * (UndoPlugin counts key presses and IME compositions). An IME commits its text as a
     * composition, which rooster doesn't make yet, so an undo check right after such text can
     * fail on a correct build.
     */
    async typeText(text) {
        await this.focusEditorIfNothingIs();

        const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
        const runs = Array.from(segmenter.segment(text), ({ segment }) => segment).reduce(
            (list, segment) => {
                const kind = typedByLayout(segment)
                    ? 'layout'
                    : /^[\x00-\x7f]+$/.test(segment)
                    ? 'us'
                    : 'input';
                const last = list[list.length - 1];

                if (last && last.kind == kind && kind != 'input') {
                    last.text += segment;
                } else {
                    list.push({ kind, text: segment });
                }
                return list;
            },
            []
        );
        const cdp = runs.some(run => run.kind == 'layout')
            ? await this.context.newCDPSession(this.page)
            : null;

        try {
            for (const run of runs) {
                if (run.kind == 'us') {
                    await this.page.keyboard.type(run.text);
                    continue;
                } else if (run.kind == 'input') {
                    // Playwright's type would press the 1 of 1️⃣ as a key.
                    await this.page.keyboard.insertText(run.text);
                    continue;
                }

                for (const char of run.text) {
                    await cdp.send('Input.dispatchKeyEvent', {
                        type: 'keyDown',
                        key: char,
                        text: char,
                        unmodifiedText: char,
                    });
                    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: char });
                }
            }
        } finally {
            if (cdp) {
                await cdp.detach().catch(() => {});
            }
        }

        await this.waitForSettle();
    }

    /**
     * Whether keys and typing go to the editor: it has focus, or nothing does (see
     * focusEditorIfNothingIs).
     */
    focusIsInEditor() {
        return this.page.evaluate(selector => {
            const active = document.activeElement;
            return (
                !active ||
                active == document.body ||
                document.querySelector(selector).contains(active)
            );
        }, EDITOR_SELECTOR);
    }

    focusEditorIfNothingIs() {
        return this.page.evaluate(selector => {
            const active = document.activeElement;
            if (!active || active == document.body) {
                document.querySelector(selector).focus();
                return true;
            }
            return false;
        }, EDITOR_SELECTOR);
    }

    /**
     * Click one element on the page like a user: the element whose visible text contains text, the
     * one with exactly that title or accessible label (aria-label), a CSS selector, or a table cell
     * in the editor (see findTarget), in the middle or at the target's at point (see pointOn),
     * holding the target's with keys, and holding the mouse button down for its hold ms. how is
     * Playwright's click options for the kind of click (CLICKS in steps.js). Returns the pastes
     * the editor made meanwhile, like pressKeys, and the "(Ctrl)" paste options before and after.
     */
    async clickTarget(target, how = {}) {
        const before = await this.pasteCount();
        const found = await this.findTarget(target);
        blockMacHeldKeys(target.with, `the click on ${found.label}`);
        const position = await pointOn(found, target.at);
        const optionsBefore = await this.page.evaluate(scripts.pasteOptionsState);

        try {
            await found.element.click({
                timeout: 5000,
                ...how,
                ...(position ? { position } : {}),
                ...(target.with ? { modifiers: target.with.split('+') } : {}),
                ...(target.hold ? { delay: target.hold } : {}),
            });
        } catch (error) {
            const problem = clickProblem(error);

            if (!problem) {
                throw error;
            }
            throw new Blocked('target-unclickable', `Couldn't click ${found.label}: ${problem}.`);
        }
        await this.waitForSettle();

        return {
            target: found.label,
            matched: found.matched,
            pastes: await this.pastesSince(before),
            pasteOptions: {
                before: optionsBefore,
                after: await this.page.evaluate(scripts.pasteOptionsState),
            },
        };
    }

    /**
     * Move the mouse over one element like a user, in the middle or at the target's at point, and
     * leave it there, such as over a table to show its inserters. A disabled element shows its
     * tooltip too, so it counts.
     */
    async hoverTarget(target) {
        const found = await this.findTarget(target, { enabledOnly: false });
        const position = await pointOn(found, target.at);

        try {
            await found.element.hover({ timeout: 5000, ...(position ? { position } : {}) });
        } catch (error) {
            const problem = clickProblem(error, 'the mouse would be over that instead');

            if (!problem) {
                throw error;
            }
            throw new Blocked(
                'target-unclickable',
                `Couldn't hover over ${found.label}: ${problem}.`
            );
        }
        await this.waitForSettle();

        return { target: found.label, matched: found.matched };
    }

    /**
     * Drag the mouse like a user, from the middle of one target, or its at point, to the middle or
     * the at point of another, or by [x, y] px from where it started, such as across table cells
     * to select them, holding the with keys from the press to the release, such as ControlOrMeta
     * to copy what's dragged, and with hold, the button that many ms before it moves, as a hand
     * does. Returns { dropProblem } when the page left the drop to the browser and the held keys
     * copy by its rule on a Mac but move elsewhere, or the other way around (see macDropProblem in
     * steps.js); on a Mac, that's blocked.
     */
    async drag({ from, to, by, with: held, hold }) {
        const page = this.page;
        const start = await this.findTarget(from);
        const end = to ? await this.findTarget(to) : null;

        blockMacHeldKeys(held, `the drag from ${start.label}`, { drag: true });
        await start.element.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});

        const points = [];

        for (const [found, at] of [[start, from.at], ...(end ? [[end, to.at]] : [])]) {
            const box = await found.element.boundingBox();

            if (!box) {
                throw new Blocked('target-hidden', `${found.label} isn't on screen.`);
            }

            const point = pointIn(box, at, found.label);
            points.push({ x: box.x + point.x, y: box.y + point.y });
        }
        if (!end) {
            points.push({ x: points[0].x + by[0], y: points[0].y + by[1] });
        }

        const keys = held ? held.split('+') : [];
        // A press the page saw before this drag isn't this drag's (see the hold it reports).
        const dropsBefore = await page.evaluate(() => {
            if (window.__rooster) {
                window.__rooster.press = null;
            }
            return window.__roosterDrops ? window.__roosterDrops().length : 0;
        });

        await page.mouse.move(points[0].x, points[0].y);

        for (const key of keys) {
            await page.keyboard.down(key);
        }
        try {
            await page.mouse.down();
            // The editor can change what's under the mouse right after the press, such as a
            // clicked image's editing frame, which comes back on the next animation frame, so a
            // drag that moves at once can race it.
            if (hold) {
                await sleep(hold);
            }
            await page.mouse.move(points[1].x, points[1].y, { steps: 10 });
            await page.mouse.up();
        } finally {
            for (const key of keys.slice().reverse()) {
                await page.keyboard.up(key);
            }
        }
        await this.waitForSettle();

        // A drop the page didn't take with preventDefault, as the editor's own drop does, went by
        // the browser's copy key. No drop event means nothing took it, on any platform. With hold,
        // the step also says how long the page saw the button held before the mouse moved.
        const seen = await page.evaluate(
            from => ({
                drop: window.__roosterDrops ? window.__roosterDrops()[from] || null : null,
                stillFor:
                    window.__rooster && window.__rooster.press
                        ? window.__rooster.press.stillFor
                        : null,
            }),
            dropsBefore
        );
        const dropProblem = seen.drop && !seen.drop.prevented ? macDropProblem(held) : null;

        if (dropProblem && process.platform == 'darwin') {
            throw new Blocked(
                'mac-key',
                `On a Mac, holding ${held} ${dropProblem.problem}, so the drag from ${start.label} didn't do there what it does on Windows and Linux. ${dropProblem.advice}`
            );
        }

        return {
            ...(dropProblem ? { dropProblem } : {}),
            ...(hold ? { heldMs: seen.stillFor === null ? null : Math.round(seen.stillFor) } : {}),
        };
    }

    /**
     * Choose an option in a <select> like a user, by the text it shows (its label), such as a
     * size in a dialog. Blocked when the target isn't a <select>, a user couldn't click it, as for
     * a click, or none of its options, or more than one, shows that text; the message lists them.
     */
    async selectOption({ in: target, option }) {
        const found = await this.findTarget(target);
        const select = await found.element.evaluate(node => ({
            tag: node.tagName.toLowerCase(),
            options: node.tagName == 'SELECT' ? Array.from(node.options, item => item.label) : [],
        }));
        const matches = select.options.filter(label => label == option).length;
        const listed = select.options.map(text => `"${text}"`).join(', ') || 'none';

        if (select.tag != 'select') {
            throw new Blocked(
                'target-not-select',
                `${found.label} is a <${select.tag}>, not a <select>, so it has no options to choose from.`
            );
        } else if (matches != 1) {
            throw new Blocked(
                matches ? 'option-ambiguous' : 'option-missing',
                matches
                    ? `${found.label} has ${matches} options "${option}", so rooster can't tell which one a user would choose. Its options are ${listed}.`
                    : `${found.label} has no option "${option}". Its options are ${listed}.`
            );
        }

        // A user clicks the list to choose, so it must be where a click would reach it, and that
        // click gives it focus, which Playwright's choice alone doesn't.
        try {
            await found.element.click({ trial: true, timeout: 5000 });
        } catch (error) {
            const problem = clickProblem(
                error,
                "a user's click on the list would land on that instead"
            );

            if (!problem) {
                throw error;
            }
            throw new Blocked(
                'target-unclickable',
                `Couldn't choose in ${found.label}: ${problem}.`
            );
        }
        await found.element.focus();
        await found.element.selectOption({ label: option }, { timeout: 5000 });
        await this.waitForSettle();

        return { target: found.label, matched: found.matched, option };
    }

    /**
     * Pick a file in the file picker the step before opened, such as Insert image's, like a user:
     * input is { file, sha256 } (see stepInputs in samples.js). rooster answers every file picker
     * itself (see launch), so none shows; blocked when none is open.
     */
    async pickFile({ file, sha256 }) {
        const chooser = this.fileChooser;

        if (!chooser) {
            throw new Blocked(
                'no-file-picker',
                'No file picker is open, so there is nothing to pick a file in. A file step comes right after the step that opens one, such as a click on Insert image.'
            );
        }

        this.fileChooser = null;
        await chooser.setFiles(file);
        await this.waitForSettle();

        return { file: { name: path.basename(file), sha256 } };
    }

    /**
     * Put a clipboard sample on the clipboard as a copy in another app would, and say what the
     * browser kept of its web custom types: { requested, written, error }, or null when it has
     * none. Blocked when the page can't write the clipboard.
     */
    async writeClipboard(sample) {
        const customTypes = sample.customTypes || [];
        let write;

        try {
            write = await this.page.evaluate(scripts.writeClipboard, {
                html: sample.html,
                text: sample.text,
                imageDataUri: sample.imageDataUri,
                customTypes,
            });
        } catch (error) {
            throw new Blocked(
                'clipboard-unavailable',
                `Couldn't put ${sample.name} on the clipboard: ${firstLine(error)}`
            );
        }

        return customTypes.length
            ? {
                  requested: customTypes.map(item => item.type),
                  written: write.customTypesWritten,
                  error: write.error || null,
              }
            : null;
    }

    /**
     * Put a clipboard sample on the clipboard without pasting it, like a copy in another app, for
     * a later Ctrl+V or the ribbon's Paste (see writeClipboard).
     */
    async putOnClipboard(sample) {
        return {
            clipboard: { sample: sample.name, customTypes: await this.writeClipboard(sample) },
        };
    }

    /**
     * The one element a target names: { element, label, matched }. A cell is [<row>, <cell>] in
     * the editor's table number target.table (the first one, 0, by default): the row's index in
     * the table and the cell's index in that row, as the DOM has them. Text, title, label, and
     * selector search the whole page. Of several matches, nth picks one (0 is the first, and
     * hidden ones count); without it, the target is the only visible match, or for text, the only
     * visible one whose whole text it is (see pickMatch). A disabled element is blocked too, with
     * enabledOnly: a user can't click it.
     */
    async findTarget(target, { enabledOnly = true } = {}) {
        const page = this.page;
        const label = describeTarget(target);
        let element = null;
        let matched = 1;

        if (target.cell) {
            const handle = await page.evaluateHandle(
                ({ selector, table, row, cell }) => {
                    const element = document.querySelectorAll(`${selector} table`)[table];
                    const tr = element && element.rows[row];
                    return (tr && tr.cells[cell]) || null;
                },
                {
                    selector: EDITOR_SELECTOR,
                    table: target.table || 0,
                    row: target.cell[0],
                    cell: target.cell[1],
                }
            );

            element = handle.asElement();

            if (!element) {
                await handle.dispose();
                throw new Blocked(
                    'target-missing',
                    `The editor has no ${label}.${this.stateNote ? ' ' + this.stateNote : ''}`
                );
            }
        } else {
            // Visible text often shares its element with an icon's glyph, so text isn't exact.
            const locator =
                target.text !== undefined
                    ? page.getByText(target.text)
                    : target.title !== undefined
                    ? page.getByTitle(target.title, { exact: true })
                    : target.label !== undefined
                    ? page.getByLabel(target.label, { exact: true })
                    : page.locator(target.selector);

            matched = await locator.count();

            if (!matched) {
                throw new Blocked('target-missing', `Nothing on the page matches ${label}.`);
            } else if (target.nth !== undefined && target.nth >= matched) {
                throw new Blocked(
                    'target-missing',
                    `${matched} elements match ${label}, so there's no nth ${target.nth}.`
                );
            }

            element =
                target.nth !== undefined || matched == 1
                    ? locator.nth(target.nth || 0)
                    : await pickMatch(locator, matched, target, label);
        }

        if (enabledOnly && (await element.isDisabled())) {
            throw new Blocked('target-disabled', `${label} is disabled, so a user can't click it.`);
        }

        return { element, label, matched };
    }

    /**
     * Play a sample like a user: paste a clipboard sample, or for a scenario, paste its clipboard
     * if it names one and then take its steps in order. Returns { paste, steps }: paste is null
     * when nothing was pasted, and steps is null for a clipboard sample.
     */
    async play(sample, { mode = 'browser' } = {}) {
        if (sample.format != 'scenario') {
            return { paste: await this.paste(sample, { mode }), steps: null };
        }

        const paste = sample.paste ? await this.paste(sample.paste, { mode }) : null;
        const steps = [];

        for (const [index, step] of sample.steps.entries()) {
            steps.push(await this.takeStep(step, index + 1, sample.stepInputs[index]));
        }

        return { paste, steps };
    }

    /**
     * Take one step of a scenario and say what it did: whether the editor's HTML changed, the
     * sources of the content changes the editor reported (null without the DevTools hook), the
     * paste types of any pastes, and for a file step, the file it picked, or for a clipboard step,
     * what went on the clipboard, and for a drag whose drop the browser took, a warning when the
     * held keys copy or move by its rule on a Mac where they don't elsewhere (see drag), and for a
     * drag that holds the button, how long the page saw it held before the mouse moved (heldMs,
     * null when the page saw no press). input is what a file or clipboard step needs (stepInputs
     * in samples.js). A file picker is modal: a user picks a file in it or cancels it before doing
     * anything else, so any step but a file step cancels one that's open.
     */
    async takeStep(step, number, input = null) {
        const changes = await this.contentChangedCount();
        const label = `step ${number} (${describeStep(step)})`;
        const kind = Object.keys(step)[0];

        if (kind != 'file') {
            this.fileChooser = null;
        }

        const action =
            kind == 'key'
                ? await this.pressEach(label, [].concat(step.key))
                : kind == 'type'
                ? await this.typeEach(label, step.type)
                : await this.act(label, () =>
                      CLICKS[kind]
                          ? this.clickTarget(step[kind], CLICKS[kind])
                          : kind == 'hover'
                          ? this.hoverTarget(step.hover)
                          : kind == 'drag'
                          ? this.drag(step.drag)
                          : kind == 'select'
                          ? this.selectOption(step.select)
                          : kind == 'file'
                          ? this.pickFile(input)
                          : this.putOnClipboard(input)
                  );

        return {
            step: describeStep(step),
            changed: action.changed,
            contentChanged: this.hasHook ? await this.contentChangedSince(changes) : null,
            pastes: action.pastes || [],
            ...(action.file ? { file: action.file } : {}),
            ...(action.clipboard ? { clipboard: action.clipboard } : {}),
            ...(action.heldMs !== undefined ? { heldMs: action.heldMs } : {}),
            ...(action.dropProblem
                ? {
                      warnings: [
                          macHeldWarning(`Step ${number}`, step.drag.with, action.dropProblem),
                      ],
                  }
                : {}),
        };
    }

    /**
     * Press keys in parts, each its own action (see act), where the editor's undo would split them,
     * so the last part is the change one Ctrl+Z undoes (see splitKeys): the editor makes an undo
     * step of a key like Enter. Outside the editor, such as in a size box, each key is a part.
     * Returns { keys, focusedEditor, changed, pastes, pasteOptions }, with the "(Ctrl)" paste
     * options before the first key and after the last (see pressKeys).
     */
    async pressEach(label, keys) {
        const result = { keys, focusedEditor: false, changed: false, pastes: [] };
        const macKey = process.platform == 'darwin' ? keys.find(macKeyProblem) : null;

        // This key acts differently on a Mac, so the step can't do what it does on Windows and
        // Linux (see macKeyProblem).
        if (macKey) {
            throw new Blocked(
                'mac-key',
                `On a Mac, ${macKey} ${macKeyProblem(
                    macKey
                )}, so ${label} can't do there what it does on Windows and Linux.`
            );
        }

        const inEditor = await this.focusIsInEditor();
        const parts = inEditor ? splitKeys(keys) : keys.map(key => [key]);

        for (const [index, part] of parts.entries()) {
            const partLabel =
                parts.length > 1 ? `${part.join(', ')}, part ${index + 1} of ${label}` : label;
            const one = await this.act(partLabel, () => this.pressKeys(part), {
                undoesOrRedoes: part.some(isUndoOrRedoKey),
                typesText: inEditor && part.every(key => typedCharacter(key) !== null),
            });

            result.focusedEditor = result.focusedEditor || one.focusedEditor;
            result.changed = result.changed || one.changed;
            result.pastes.push(...one.pastes);
            result.pasteOptions = {
                before: result.pasteOptions ? result.pasteOptions.before : one.pasteOptions.before,
                after: one.pasteOptions.after,
            };
        }

        return result;
    }

    /**
     * Type text in parts, each its own action (see act), where the editor's undo would split it,
     * so the last part is the change one Ctrl+Z undoes (see splitTyping).
     */
    async typeEach(label, text) {
        const inEditor = await this.focusIsInEditor();
        const parts = splitTyping(text, inEditor);
        let changed = false;

        for (const [index, part] of parts.entries()) {
            const partLabel =
                parts.length > 1 ? `${JSON.stringify(part)}, part ${index + 1} of ${label}` : label;
            changed =
                (await this.act(partLabel, () => this.typeText(part), { typesText: inEditor }))
                    .changed || changed;
        }

        return { changed };
    }

    /**
     * Run one user action and say whether it changed the editor's HTML. An action that changes it
     * becomes the last change, the one a Ctrl+Z should undo, unless all it changed is a table's
     * or an image's id, which selecting it adds without an undo snapshot (see sameHtml), or an
     * image edit starting or ending (see installObservers in pageScripts.js). An action that
     * pastes again, such as a "(Ctrl)" paste option, counts too: the editor makes each paste its
     * own undo step. So does a change the editor makes on its own while text is typed in it (see
     * ownUndoStep). After an undo or redo key, rooster can't tell what one more Ctrl+Z undoes, so
     * the last change is unknown. A live preview (shadow edit), such as a ribbon font under the
     * mouse, shows on the page without an undo snapshot, and ending it puts the content back. So
     * an action that leaves one showing isn't a change, and one that ends it, with Escape or a
     * click that applies the font, is compared with the editor from before the preview.
     */
    async act(label, action, { undoesOrRedoes = false, typesText = false } = {}) {
        const changes = await this.contentChangedCount();
        const before = await this.readState({ styles: false });
        const result = (await action()) || {};
        const after = await this.readState({ styles: false });
        const changed = after.html != before.html;
        // A step that starts in a live preview is compared with the editor from before the
        // preview. One that starts after a preview ended between steps, such as when an undo
        // focused the editor, is compared like any other step.
        const beforePreview = before.inShadowEdit ? this.preview : null;
        const from = beforePreview || before;

        this.preview = after.inShadowEdit ? from : null;

        if (undoesOrRedoes) {
            this.lastChange = {
                label,
                unknown: `${label} pressed undo or redo, so rooster can't tell what one more Ctrl+Z undoes.`,
            };
        } else if (
            !after.inShadowEdit &&
            // Applying a previewed font leaves the page's HTML as the preview showed it.
            (changed || !!beforePreview) &&
            !(await this.sameHtml(contentOf(from), contentOf(after), {
                ignoreSelectionIds: true,
            }))
        ) {
            this.lastChange = (typesText &&
                (await this.ownUndoStep(label, changes, from, after))) || {
                before: from,
                label,
                isStep: true,
            };
        }

        return { ...result, changed };
    }

    /**
     * While text is typed, the editor can change the content on its own, with an auto-format, a
     * Markdown conversion, a new text direction, or a paste from a "(Ctrl)" paste option's letter,
     * and formatContentModel makes each such change an undo step of its own, with an undo snapshot
     * before it and after it (see installObservers in pageScripts.js). Then one Ctrl+Z undoes from
     * the last such change on: back to just before it, or when more was typed after it, back to
     * just after it. Returns that last change, as lastChange takes it, or null when the editor made
     * no such change since change number from, or when that change is all the action did, from
     * where it started: then the action is the change, as for any other step. An undo snapshot is
     * HTML, so the change has the HTML only, and htmlOnly says so.
     */
    async ownUndoStep(label, from, before, after) {
        const changes = await this.page.evaluate(
            start =>
                window.__rooster
                    ? window.__rooster.contentChanged
                          .slice(start)
                          .filter(change => change.before !== undefined)
                    : [],
            from
        );
        const last = changes[changes.length - 1];

        if (!last) {
            return null;
        }

        const typedAfter = !(await this.sameHtml(last.after, contentOf(after), {
            ignoreSelectionIds: true,
        }));

        if (
            !typedAfter &&
            (await this.sameHtml(last.before, contentOf(before), { ignoreSelectionIds: true }))
        ) {
            return null;
        }

        const change =
            last.source == 'Paste'
                ? 'the paste'
                : `the editor's own ${last.source ? `${last.source} ` : ''}change`;

        return {
            before: { html: typedAfter ? last.after : last.before, model: null },
            label: typedAfter ? `the typing in ${label} after ${change}` : `${change} in ${label}`,
            isStep: true,
            htmlOnly: true,
        };
    }

    contentChangedCount() {
        return this.page.evaluate(() =>
            window.__rooster ? window.__rooster.contentChanged.length : 0
        );
    }

    contentChangedSince(count) {
        return this.page.evaluate(
            from =>
                window.__rooster
                    ? window.__rooster.contentChanged.slice(from).map(event => event.source)
                    : [],
            count
        );
    }

    pasteCount() {
        return this.page.evaluate(() =>
            window.__rooster ? window.__rooster.beforePaste.length : 0
        );
    }

    pastesSince(count) {
        return this.page.evaluate(
            from =>
                window.__rooster
                    ? window.__rooster.beforePaste.slice(from).map(paste => paste.pasteType)
                    : [],
            count
        );
    }

    /**
     * Wait until the editor's HTML stops changing and its images finish loading.
     */
    async waitForSettle({ timeout = 10000, quietMs = 500 } = {}) {
        const started = Date.now();
        let last = null;
        let stableSince = Date.now();

        while (Date.now() - started < timeout) {
            const fingerprint = await this.page.evaluate(
                scripts.editorFingerprint,
                EDITOR_SELECTOR
            );

            if (fingerprint != last) {
                last = fingerprint;
                stableSince = Date.now();
            } else if (Date.now() - stableSince >= quietMs && !/:[1-9]\d*$/.test(fingerprint)) {
                await this.page.evaluate(
                    () =>
                        new Promise(resolve =>
                            requestAnimationFrame(() => requestAnimationFrame(resolve))
                        )
                );
                return true;
            }

            await sleep(100);
        }

        this.notes.push(`The editor was still changing after ${timeout / 1000}s.`);
        return false;
    }

    /**
     * What the editor shows now: HTML, text, the Content Model (null without the DevTools hook),
     * and optionally the computed styles of every element and the editor's own cached model (see
     * readEditorState).
     */
    readState({ styles = true, liveModel = false } = {}) {
        return this.page.evaluate(scripts.readEditorState, {
            selector: EDITOR_SELECTOR,
            styleProps: styles ? STYLE_PROPS : null,
            liveModel,
        });
    }

    probe(checks) {
        return this.page.evaluate(scripts.probeChecks, { selector: EDITOR_SELECTOR, checks });
    }

    /**
     * Press Ctrl+Z like a user and compare the editor with how it was right before the last
     * change: the paste, or a later action that changed the editor (see act).
     */
    async undo() {
        const page = this.page;

        await this.focusEditor();
        await page.keyboard.press('ControlOrMeta+Z');
        await this.waitForSettle();

        const after = await this.readState({ styles: false });
        const change = this.lastChange;

        if (!change || !change.before) {
            return {
                compared: false,
                restored: null,
                after,
                change: change ? change.label : null,
                reason: change ? change.unknown : 'Nothing was pasted or changed yet.',
            };
        }

        const before = change.before;
        // After a step, Ctrl+Z puts the selection back as the editor's last undo snapshot had it,
        // and selecting alone doesn't take a snapshot, so a step compares content only:
        // the HTML without the ids selecting adds (see sameHtml), and the model without its
        // selection. Clicking an image starts an edit, which wraps the image in a span and marks
        // it with the hidden imageState, both without an undo snapshot, so the state before leaves
        // them out (see contentOf and withoutImageState). After the Ctrl+Z, a wrapper that's still
        // there counts.
        const htmlRestored = await this.sameHtml(contentOf(before), after.html, {
            ignoreSelectionIds: !!change.isStep,
        });
        const hasModels = !!(before.model && after.model);
        const beforeModel = hasModels ? withoutImageState(before.model) : null;
        const afterModel = hasModels ? withoutImageState(after.model) : null;
        const sameModel = hasModels
            ? JSON.stringify(beforeModel) == JSON.stringify(afterModel)
            : null;
        const modelRestored =
            hasModels && change.isStep
                ? JSON.stringify(withoutSelection(beforeModel)) ==
                  JSON.stringify(withoutSelection(afterModel))
                : sameModel;
        const restored = htmlRestored && modelRestored !== false;

        return {
            compared: true,
            restored,
            htmlRestored,
            modelRestored,
            after,
            before,
            change: change.label,
            reason: restored
                ? `One Ctrl+Z put the editor back to how it was before ${change.label}.${
                      sameModel === false
                          ? " The selection came back as the editor's last undo snapshot had it."
                          : ''
                  }${
                      change.htmlOnly && after.model
                          ? ' rooster compared the HTML only, which is all an undo snapshot holds.'
                          : ''
                  }`
                : `After one Ctrl+Z the editor still differs from before ${change.label} (${
                      htmlRestored ? 'same HTML' : 'different HTML'
                  }${modelRestored === false ? ', different Content Model' : ''}). It shows: "${(
                      after.text || ''
                  )
                      .replace(/\s+/g, ' ')
                      .trim()
                      .slice(0, 80)}"`,
        };
    }

    async focusEditor() {
        const isFocused = await this.page.evaluate(
            selector => document.activeElement == document.querySelector(selector),
            EDITOR_SELECTOR
        );

        if (!isFocused) {
            await this.page.focus(EDITOR_SELECTOR);
        }
    }

    /**
     * After an undo check in a session: press redo like a user (Ctrl+Shift+Z, then Ctrl+Y for
     * builds that only have that) and say whether the editor shows the content of expected, a
     * state readState read before the undo, again (see contentOf). If it doesn't, later commands
     * say why the editor looks as it did before the last change.
     */
    async redo(expected) {
        const change =
            this.lastChange && this.lastChange.before ? this.lastChange.label : 'the last change';
        let after = null;

        for (const keys of ['ControlOrMeta+Shift+Z', 'Control+Y']) {
            await this.focusEditor();
            await this.page.keyboard.press(keys);
            await this.waitForSettle();
            after = await this.readState({ styles: false });

            // The snapshot redo restores can predate a selection's table or image id (see act),
            // or an image edit.
            if (
                await this.sameHtml(contentOf(after), contentOf(expected), {
                    ignoreSelectionIds: true,
                })
            ) {
                this.stateNote = null;
                return { restored: true, keys, reason: `${keys} redid ${change}.` };
            }
        }

        this.stateNote = `The undo check pressed Ctrl+Z and redo didn't redo ${change}, so the editor still shows how it was before it. Paste or play again to keep going.`;
        return { restored: false, reason: this.stateNote };
    }

    /**
     * Save a screenshot: the page, the editor, or one element (selector: the first match in the
     * editor, or with onPage, on the whole page, such as a dialog), cropped to the element plus
     * padding px around it (a list's markers sit outside its items, so take the list, or add
     * padding). scale renders the picture at that many times the pixel density, so a 1px
     * difference is easy to see; the page's layout doesn't change.
     */
    async screenshot(
        file,
        { editorOnly = false, selector = null, onPage = false, scale = 1, padding = 0 } = {}
    ) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const zoom = !!scale && scale != 1;

        if (editorOnly && !selector && !zoom) {
            await this.page.locator(EDITOR_SELECTOR).screenshot({ path: file });
            return file;
        }

        let clip = { x: 0, y: 0, width: VIEWPORT.width, height: VIEWPORT.height };

        if (selector || editorOnly) {
            const target = this.page
                .locator(
                    !selector
                        ? EDITOR_SELECTOR
                        : onPage
                        ? selector
                        : `${EDITOR_SELECTOR} ${selector}`
                )
                .first();
            const where = onPage ? 'on the page' : 'in the editor';

            if (!(await target.count())) {
                throw new Blocked(
                    'target-missing',
                    `Nothing ${where} matches ${selector || EDITOR_SELECTOR}.${
                        this.stateNote ? ' ' + this.stateNote : ''
                    }`
                );
            }

            await target.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
            const box = await target.boundingBox({ timeout: 2000 }).catch(() => null);

            if (!box) {
                throw new Blocked(
                    'target-hidden',
                    `${
                        selector || EDITOR_SELECTOR
                    } ${where} isn't visible, so there's nothing to capture.`
                );
            }

            // Only what's on screen can be captured, so the crop stops at the viewport's edges.
            const pad = selector ? padding : 0;
            const x = Math.max(0, box.x - pad);
            const y = Math.max(0, box.y - pad);
            clip = {
                x,
                y,
                width: Math.min(box.x + box.width + pad, VIEWPORT.width) - x,
                height: Math.min(box.y + box.height + pad, VIEWPORT.height) - y,
            };

            if (clip.width <= 0 || clip.height <= 0) {
                throw new Blocked(
                    'target-hidden',
                    `${selector || EDITOR_SELECTOR} isn't on screen, so there's nothing to capture.`
                );
            }
        }

        if (!zoom) {
            await this.page.screenshot(selector ? { path: file, clip } : { path: file });
            return file;
        }

        // Playwright always captures at the context's own pixel density, so ask the browser
        // directly. Its clip is in page coordinates, which differ from the viewport's once the
        // window has scrolled.
        const scroll = await this.page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
        const cdp = await this.context.newCDPSession(this.page);

        try {
            const { data } = await cdp.send('Page.captureScreenshot', {
                format: 'png',
                clip: { ...clip, x: clip.x + scroll.x, y: clip.y + scroll.y, scale },
            });
            fs.writeFileSync(file, Buffer.from(data, 'base64'));
        } finally {
            await cdp.detach().catch(() => {});
        }

        return file;
    }

    annotate(options) {
        return this.page.evaluate(scripts.annotate, options);
    }

    removeAnnotations() {
        return this.page.evaluate(scripts.removeAnnotations);
    }

    /**
     * Close everything. With a clip, saves it as clipFile and returns true.
     */
    async close(clipFile) {
        let savedClip = false;

        try {
            if (this.context) {
                await this.context.close();
            }
            if (clipFile && this.videoDir && this.page && this.page.video()) {
                await this.page.video().saveAs(clipFile);
                savedClip = true;
            }
        } catch (error) {
            this.notes.push(`No clip: ${firstLine(error)}`);
        }

        if (this.videoDir) {
            fs.rmSync(this.videoDir, { recursive: true, force: true });
        }
        if (this.browser) {
            await this.browser.close().catch(() => {});
        }
        if (this.server) {
            await this.server.close();
        }

        return savedClip;
    }
}

/**
 * Load the build's demo once, and every font its page can use, so rooster has a copy of all the
 * page can load from the internet (see cdn.js): a font loads only when text first uses it, so a
 * later page can use one this load didn't, such as a Segoe UI weight on a machine without Segoe
 * UI (a machine that has it uses its own). Returns what happened to the files (see serveCopies),
 * plus how many usable copies there are now.
 */
async function saveWhatTheDemoLoads({ build, channel }) {
    const demo = await Demo.launch({ build, channel });

    try {
        await demo.open();
        await demo.page.evaluate(() => {
            // Fluent UI declares an icon font only when it first draws an icon from it, so ask it
            // for every icon it knows, and every icon font is declared too.
            const fluent = window.FluentUIReact;
            const icons =
                fluent && fluent.getIcon && fluent.GlobalSettings
                    ? fluent.GlobalSettings.getValue('icons') || {}
                    : {};

            Object.keys(icons)
                .filter(name => !name.startsWith('__'))
                .forEach(name => fluent.getIcon(name));

            return Promise.allSettled(Array.from(document.fonts).map(face => face.load()));
        });

        return { ...demo.copies, total: countCopies() };
    } finally {
        await demo.close();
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

    if (problems.length && builtFrom && builtFrom.key != expectedBuild.key) {
        problems.push(`the loaded bundle is the build of ${describeBuild(builtFrom)}`);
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
            ? `The page did not serve the build of ${describeBuild(expectedBuild)}: ${problems.join(
                  '; '
              )}.`
            : `The page served the build of ${describeBuild(expectedBuild)}.`,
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

async function waitUntil(page, predicate, timeout, arg = null) {
    try {
        await page.waitForFunction(predicate, arg, { timeout });
        return true;
    } catch {
        return false;
    }
}

/**
 * The element a target without nth means, of the matched elements of locator (more than one):
 * the only visible one, or for text, the only visible one whose whole text is the target's.
 * Otherwise the target is ambiguous: blocked, naming each visible match with the nth that picks
 * it (nth counts every match, hidden ones too).
 */
async function pickMatch(locator, matched, target, label) {
    const visible = [];

    for (let nth = 0; nth < matched; nth++) {
        const element = locator.nth(nth);

        if (await element.isVisible()) {
            visible.push({
                nth,
                element,
                ...(await element.evaluate(node => {
                    // Icon fonts draw with private-use characters, which a reader doesn't see.
                    const text = (node.textContent || '')
                        .replace(/[\uE000-\uF8FF]/g, '')
                        .replace(/\s+/g, ' ')
                        .trim();
                    const name = node.getAttribute('aria-label') || node.getAttribute('title');
                    const shown = Array.from(text).slice(0, 40).join('');

                    return {
                        text,
                        description: `<${node.tagName.toLowerCase()}>${
                            text
                                ? ` "${shown}${shown.length < text.length ? '…' : ''}"`
                                : name
                                ? ` labeled "${name}"`
                                : ''
                        }`,
                    };
                })),
            });
        }
    }

    const wanted = target.text === undefined ? null : target.text.replace(/\s+/g, ' ').trim();
    const exact = visible.filter(match => match.text === wanted);
    const picked = visible.length == 1 ? visible[0] : exact.length == 1 ? exact[0] : null;

    if (picked) {
        return picked.element;
    }

    // Name a few, and where each is on the page when two read the same.
    const named = visible.slice(0, MAX_NAMED_MATCHES);

    for (const match of named) {
        if (named.some(other => other != match && other.description == match.description)) {
            const box = await match.element.boundingBox();
            match.description += box ? ` at (${Math.round(box.x)}, ${Math.round(box.y)})` : '';
        }
    }

    throw new Blocked(
        'target-ambiguous',
        visible.length
            ? `${visible.length} visible elements match ${label}: ${named
                  .map(match => `nth ${match.nth} is ${match.description}`)
                  .join(', ')}${
                  visible.length > named.length ? `, and ${visible.length - named.length} more` : ''
              }. Pick one with nth (--nth <n>).`
            : `${matched} elements match ${label}, and none of them is visible. Pick one with nth (--nth <n>), 0 for the first.`
    );
}

/**
 * On a Mac, block a click or a drag that holds keys that act differently there (see
 * macHeldKeyProblem in steps.js): it can't do there what it does on Windows and Linux.
 */
function blockMacHeldKeys(keys, label, { drag = false } = {}) {
    const found = process.platform == 'darwin' ? macHeldKeyProblem(keys, { drag }) : null;

    if (found) {
        throw new Blocked(
            'mac-key',
            `On a Mac, holding ${keys} ${found.problem}, so ${label} can't do there what it does on Windows and Linux. ${found.advice}`
        );
    }
}

/**
 * Why Playwright couldn't click an element, from the log in its error: what covers it, or that it
 * isn't visible. Null when the log doesn't say. landing says where the user's action would go
 * instead of the covered element.
 */
function clickProblem(error, landing = "a user's click would land on that instead") {
    const log = String((error && error.message) || '')
        // Playwright dims its call log with terminal color codes.
        .replace(/\u001b\[\d+m/g, '')
        .split('\n')
        .map(line => line.replace(/^\s*-\s*/, '').trim());
    const cover = log.filter(line => line.endsWith(' intercepts pointer events')).pop();

    return cover
        ? `${cover.replace(/ intercepts pointer events$/, '')} covers it, so ${landing}`
        : log.includes('element is not visible')
        ? "it isn't visible"
        : null;
}

/**
 * Where a target's at point is in box, from its top-left corner: [x, y] in px, where a negative
 * number counts from the right or bottom edge. The middle without at. Blocked when the point is
 * off the box.
 */
function pointIn(box, at, label) {
    if (!at) {
        return { x: box.width / 2, y: box.height / 2 };
    }

    const x = at[0] < 0 ? box.width + at[0] : at[0];
    const y = at[1] < 0 ? box.height + at[1] : at[1];

    if (x < 0 || y < 0 || x >= box.width || y >= box.height) {
        throw new Blocked(
            'target-point-outside',
            `${label} is off the element, which is ${Math.round(box.width)} × ${Math.round(
                box.height
            )} px.`
        );
    }
    return { x, y };
}

/**
 * A target's at point on found's element as Playwright's click and hover position, which counts
 * from inside the element's border: Playwright adds the computed border widths, as parseInt reads
 * them (getElementBorderWidth), so this takes the same off. Null without at, for Playwright's
 * own, the middle.
 */
async function pointOn(found, at) {
    if (!at) {
        return null;
    }

    const box = await found.element.boundingBox();

    if (!box) {
        throw new Blocked('target-hidden', `${found.label} isn't on screen.`);
    }

    const point = pointIn(box, at, found.label);
    const [left, top] = await found.element.evaluate(node => {
        const style = getComputedStyle(node);
        return [parseInt(style.borderLeftWidth, 10), parseInt(style.borderTopWidth, 10)];
    });

    return { x: point.x - left, y: point.y - top };
}

function normalizeNewlines(text) {
    return (text || '').replace(/\r\n/g, '\n');
}

/**
 * Save the editor's Content Models from readState({ liveModel: true }) into outDir, name them in
 * artifacts, and return what they are, for result.json and observation.json; null without the
 * DevTools hook. They can differ: the live model can hold a format the page doesn't show, and the
 * editor's next command acts on it.
 */
function saveContentModels(outDir, state, artifacts) {
    if (!state.model) {
        return null;
    }

    writeJson(path.join(outDir, 'content-model.json'), state.model);
    artifacts.contentModel = 'content-model.json';

    const reparsed =
        "content-model.json is the page re-parsed into a Content Model (getContentModelCopy('disconnected'), which skips the editor's cache), which model checks and diff read.";

    if (state.liveModelError) {
        return `${reparsed} rooster couldn't read the editor's cached model (${state.liveModelError}), so there's no content-model-live.json.`;
    } else if (!state.liveModel) {
        return `${reparsed} The editor had no cached model, so its next command re-parses the page too.`;
    }

    writeJson(path.join(outDir, 'content-model-live.json'), state.liveModel);
    artifacts.liveContentModel = 'content-model-live.json';

    return `${reparsed} content-model-live.json is the editor's own cached model, which its next command, such as Ctrl+I, starts from; it can hold formats the page doesn't show.`;
}

/**
 * Text to type in parts that each end where the editor's undo would start a new step. In the
 * editor, that's before a space that follows another character (UndoPlugin in
 * roosterjs-content-model-core) and on both sides of a new line, since Enter is its own step
 * (keyboardEnter), so one Ctrl+Z after typing "Hello world" leaves "Hello". Anywhere else, such
 * as a size box that applies at every keystroke, it's every character.
 */
function splitTyping(text, inEditor) {
    if (!inEditor) {
        return Array.from(text);
    }

    const parts = [];
    let start = 0;

    for (let index = 1; index < text.length; index++) {
        const char = text[index];
        const previous = text[index - 1];

        if (char == '\n' || previous == '\n' || (char == ' ' && previous != ' ')) {
            parts.push(text.slice(start, index));
            start = index;
        }
    }

    return parts.concat(text.slice(start));
}

/**
 * A key step's keys in parts that each end where the editor's undo would start a new step
 * (UndoPlugin in roosterjs-content-model-core): a run of the same Backspace or Delete is one
 * part, and so are characters, which split like typed text (see splitTyping). Any other key,
 * such as Enter, Tab, an arrow, or a shortcut, is its own part.
 */
function splitKeys(keys) {
    const parts = [];

    keys.forEach((key, index) => {
        const previous = keys[index - 1];
        const char = typedCharacter(key);
        const previousChar = index > 0 ? typedCharacter(previous) : null;
        const continues =
            index > 0 &&
            ((key == previous && (key == 'Backspace' || key == 'Delete')) ||
                (char !== null && previousChar !== null && !(char == ' ' && previousChar != ' ')));

        if (continues) {
            parts[parts.length - 1].push(key);
        } else {
            parts.push([key]);
        }
    });

    return parts;
}

// A letter, mark, digit, punctuation mark, or currency sign, or a Latin-1 symbol such as ° or ±,
// which keyboard layouts have keys for.
const LAYOUT_CHARACTER = /^[\p{L}\p{M}\p{N}\p{P}\p{Sc}\u00A1-\u00AC\u00AE-\u00FF]$/u;
// What an IME gives instead: Chinese, Japanese, and Korean, with their punctuation (the CJK
// blocks from U+2E80 to U+33FF, such as 。 and ー), compatibility forms, and fullwidth forms, such
// as ！. And what makes an emoji of a character a layout has, as in the keycap 1️⃣.
const IME_OR_EMOJI = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}\u2E80-\u33FF\uFE30-\uFE4F\uFF00-\uFFEF\uFE0F\u20E3]/u;

/**
 * Whether a character (a grapheme, such as a letter with its accents) outside ASCII is one a
 * keyboard layout types with key presses, such as a Hebrew letter, Cyrillic, or é: each of its
 * code points is a LAYOUT_CHARACTER, and none comes from an IME or makes an emoji. Emoji and
 * symbols outside Latin-1, such as ™ or →, come from an emoji panel or a character map, and
 * Chinese, Japanese, and Korean from an IME, not from a key press.
 */
function typedByLayout(grapheme) {
    return (
        /[^\x00-\x7f]/.test(grapheme) &&
        Array.from(grapheme).every(char => LAYOUT_CHARACTER.test(char)) &&
        !IME_OR_EMOJI.test(grapheme)
    );
}

/**
 * The character a key types, with or without Shift, such as "a" for a or KeyA, or " " for Space
 * (see characterOf); null for any other key.
 */
function typedCharacter(key) {
    return characterOf(key.replace(/^Shift\+(?=.)/, ''));
}

/**
 * Whether a key chord moves through the undo history, such as Control+Z or Meta+Shift+Z, rather
 * than changing the content itself.
 */
function isUndoOrRedoKey(key) {
    const parts = key.toLowerCase().split('+');
    const last = parts.pop();

    return (
        (last == 'z' || last == 'y') &&
        parts.some(part => part == 'control' || part == 'meta' || part == 'controlormeta')
    );
}

/**
 * A copy of a Content Model without its selection: no selection flags (SELECTION_FLAGS) and no
 * selection markers, the text a marker split joined back up, and no id on a table or an image,
 * which selecting it can add (see Demo.sameHtml).
 */
function withoutSelection(value) {
    if (Array.isArray(value)) {
        return value
            .filter(item => !(item && item.segmentType == 'SelectionMarker'))
            .map(withoutSelection)
            .reduce((joined, item) => {
                const last = joined[joined.length - 1];
                const sameButText = (a, b) =>
                    JSON.stringify({ ...a, text: '' }) == JSON.stringify({ ...b, text: '' });

                if (
                    last &&
                    item &&
                    last.segmentType == 'Text' &&
                    item.segmentType == 'Text' &&
                    sameButText(last, item)
                ) {
                    last.text += item.text;
                } else {
                    joined.push(item);
                }
                return joined;
            }, []);
    } else if (value && typeof value == 'object') {
        const copy = {};
        const dropsId = value.blockType == 'Table' || value.segmentType == 'Image';

        Object.keys(value)
            .filter(key => !SELECTION_FLAGS.includes(key))
            .forEach(key => (copy[key] = withoutSelection(value[key])));

        if (dropsId && copy.format) {
            delete copy.format.id;
        }
        return copy;
    }

    return value;
}

/**
 * The HTML that's content in a state readState read: without the wrapper of an image being
 * edited, which starting an edit adds without an undo snapshot (see installObservers in
 * pageScripts.js).
 */
function contentOf(state) {
    return state.contentHtml || state.html;
}

/**
 * A copy of a Content Model without an image's imageState, the hidden property
 * (domUtils/hiddenProperties in roosterjs-content-model-dom) an image edit sets, such as
 * isEditing, without an undo snapshot.
 */
function withoutImageState(value) {
    if (Array.isArray(value)) {
        return value.map(withoutImageState);
    } else if (value && typeof value == 'object') {
        const copy = {};

        Object.keys(value)
            .filter(key => key != 'imageState')
            .forEach(key => (copy[key] = withoutImageState(value[key])));
        return copy;
    }

    return value;
}

module.exports = {
    Demo,
    EDITOR_SELECTOR,
    STYLE_PROPS,
    NO_HOOK_NOTE,
    saveContentModels,
    saveWhatTheDemoLoads,
};
