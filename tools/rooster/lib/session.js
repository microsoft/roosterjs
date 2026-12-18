'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');
const common = require('./common');
const { ensureBuild, isProcessAlive, describeBuild, describeCache, cdnRoot } = require('./builds');
const { countCopies, summarizeCopies, describeFiles, describeMissing } = require('./cdn');
const { Demo, saveContentModels } = require('./demo');
const { loadSample, indexEntryFor, sampleDigests, pickedFile } = require('./samples');
const { INFERRED_SOURCE, UNREACHABLE_SOURCES } = require('./pasteSource');
const { CLICKS, clickName, describeTarget, macKeyWarnings } = require('./steps');
const {
    normalizeChecks,
    readChecksFile,
    startChecks,
    finishChecks,
    verdictOf,
    basisLabel,
} = require('./checks');

const {
    repoRoot,
    personalRoot,
    Blocked,
    UsageError,
    firstLine,
    short,
    sleep,
    writeJson,
    describeRecordingProblem,
} = common;
const sessionsRoot = path.join(personalRoot, 'sessions');
const roosterScript = path.join(__dirname, '..', 'rooster.js');
const EXIT_CODES = { pass: 0, fail: 1, blocked: 2 };
const DEFAULT_IDLE_MINUTES = 30;

async function runSessionCommand(options) {
    switch (options.command) {
        case 'up':
            return up(options);
        case 'doctor':
            return doctor(options);
        case 'down':
            return down(options);
        case '__daemon':
            return runDaemon(options.sessionFile);
        default:
            return drive(options);
    }
}

function sessionFileOf(name) {
    return path.join(sessionsRoot, `${name}.json`);
}

function readSession(file) {
    try {
        return common.readJson(file);
    } catch {
        return null;
    }
}

function listSessions() {
    if (!fs.existsSync(sessionsRoot)) {
        return [];
    }

    return fs
        .readdirSync(sessionsRoot)
        .filter(name => name.endsWith('.json'))
        .map(name => readSession(path.join(sessionsRoot, name)))
        .filter(Boolean);
}

function pickSession(name) {
    if (name) {
        const session = readSession(sessionFileOf(name));

        if (!session) {
            throw new UsageError(
                `No session named ${name}. Start one with: yarn rooster up --sha <sha>`
            );
        }
        return session;
    }

    const sessions = listSessions();

    if (sessions.length == 1) {
        return sessions[0];
    } else if (!sessions.length) {
        throw new UsageError('No session is running. Start one with: yarn rooster up --sha <sha>');
    }

    throw new UsageError(
        `${sessions.length} sessions are running (${sessions
            .map(session => session.name)
            .join(', ')}). Pick one with --session <name>.`
    );
}

/**
 * Build (or reuse) the commit, then start a background process that serves the demo and keeps
 * one browser open on it, until `rooster down` or the idle timeout.
 */
async function up(options) {
    const name = options.session || `${short(options.sha)}${options.patch ? '-patched' : ''}`;

    if (!/^[A-Za-z0-9._-]+$/.test(name)) {
        throw new UsageError(
            'A session name can only have letters, digits, dots, dashes, and underscores.'
        );
    }

    const file = sessionFileOf(name);
    const existing = readSession(file);

    if (existing && isProcessAlive(existing.pid)) {
        throw new UsageError(
            `Session ${name} is already running (${
                existing.demoUrl || 'starting'
            }). Use it, or run: yarn rooster down --session ${name}`
        );
    }

    const evidenceDir = path.join(sessionsRoot, name);
    const log = common.createLogger(path.join(evidenceDir, 'session.log'));
    const build = await ensureBuild({
        repoRoot,
        sha: options.sha,
        patchFile: options.patch,
        logFile: path.join(evidenceDir, 'build.log'),
        log,
    });

    if (!build.ok) {
        log(`Couldn't build ${options.sha}: ${build.error}`);
        return 2;
    }

    const idleMinutes = Number(options.idleMinutes || DEFAULT_IDLE_MINUTES);

    if (!(idleMinutes > 0)) {
        throw new UsageError('--idle-minutes must be a positive number.');
    }

    writeJson(file, {
        name,
        status: 'starting',
        sha: build.sha,
        patch: build.patch ? { file: build.patch.file, sha256: build.patch.sha256 } : null,
        browserChannel: options.browser,
        headed: !!options.headed,
        idleMinutes,
        evidenceDir,
        token: crypto.randomBytes(16).toString('hex'),
        createdAt: new Date().toISOString(),
    });

    // By default the session runs in this process until `rooster down`, Ctrl+C, or the idle
    // timeout, like a dev server: agents start it as a background command and wait for "ready".
    // Some agent shells end every process a command started, so --detach is for terminals.
    if (!options.detach) {
        return runDaemon(file, session => announceReady(session, log), build);
    }

    const output = fs.openSync(path.join(evidenceDir, 'daemon.log'), 'a');
    const child = spawn(process.execPath, [roosterScript, '__daemon', file], {
        cwd: repoRoot,
        detached: true,
        stdio: ['ignore', output, output],
        windowsHide: true,
    });

    child.unref();
    fs.closeSync(output);

    const started = Date.now();

    while (Date.now() - started < 120000) {
        const session = readSession(file);

        if (session && session.status == 'ready') {
            announceReady(session, log);
            return 0;
        } else if (session && session.status == 'failed') {
            log(`Session ${name} couldn't start: ${session.error}`);
            fs.rmSync(file, { force: true });
            return 2;
        } else if (!isProcessAlive(child.pid)) {
            log(
                `Session ${name} exited while starting. See ${path.join(evidenceDir, 'daemon.log')}`
            );
            fs.rmSync(file, { force: true });
            return 2;
        }

        await sleep(250);
    }

    log(
        `Session ${name} didn't start within 2 minutes. See ${path.join(evidenceDir, 'daemon.log')}`
    );
    return 2;
}

function announceReady(session, log) {
    log(`Session ${session.name} is ready: ${session.demoUrl}`);
    log(session.buildCheck);
    if (session.filesWarning) {
        log(`Warning: ${session.filesWarning}`);
    }
    log(
        `${session.browser.name} ${session.browser.version}${
            session.headed ? '' : ' (headless)'
        }, pid ${session.pid}. It closes after ${session.idleMinutes} idle minutes.`
    );
    log(
        'Next: yarn rooster paste <sample> or play <scenario>   (then: undo, observe, screenshot, down)'
    );
}

/**
 * The session process: owns the demo server and the browser, and answers commands on
 * 127.0.0.1 from callers that know the session's token. Runs until down, a signal, or the idle
 * timeout, then exits the process.
 */
async function runDaemon(file, onReady, preparedBuild) {
    const session = readSession(file);
    const update = changes => {
        Object.assign(session, changes);
        writeJson(file, session);
    };
    let demo = null;
    let server = null;
    let idleTimer = null;
    let queue = Promise.resolve();
    let stopping = false;
    let commandCount = fs.existsSync(session.evidenceDir)
        ? Math.max(
              0,
              ...fs
                  .readdirSync(session.evidenceDir)
                  .map(name => Number((name.match(/^(\d+)-/) || [])[1] || 0))
          )
        : 0;

    const stop = async reason => {
        if (stopping) {
            return;
        }
        stopping = true;
        clearTimeout(idleTimer);
        console.log(`[${new Date().toISOString()}] Stopping: ${reason}`);

        if (server) {
            server.close();
        }
        if (demo) {
            await demo.close();
        }
        if (reason != 'down') {
            fs.rmSync(file, { force: true });
        }
        process.exit(0);
    };
    const resetIdle = () => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(
            () => stop(`idle for ${session.idleMinutes} minutes`),
            session.idleMinutes * 60000
        );
    };

    process.on('SIGINT', () => stop('SIGINT'));
    process.on('SIGTERM', () => stop('SIGTERM'));
    update({ pid: process.pid });

    try {
        const build =
            preparedBuild ||
            (await ensureBuild({
                repoRoot,
                sha: session.sha,
                patchFile: session.patch ? session.patch.file : null,
                logFile: path.join(session.evidenceDir, 'build.log'),
                log: message => console.log(message),
            }));

        if (!build.ok) {
            throw new Error(`couldn't load the build: ${build.error}`);
        }

        demo = await Demo.launch({
            build,
            channel: session.browserChannel,
            headed: session.headed,
        });
        await demo.open();
        session.build = build;

        server = http.createServer((req, res) => {
            const reply = (status, body) => {
                res.writeHead(status, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(body));
            };

            if (req.method != 'POST' || req.headers['x-rooster-token'] !== session.token) {
                reply(403, { error: 'forbidden' });
                return;
            }

            let body = '';
            req.on('data', chunk => (body += chunk));
            req.on('end', () => {
                resetIdle();
                queue = queue.then(async () => {
                    let request;

                    try {
                        request = JSON.parse(body);
                    } catch {
                        reply(400, { error: 'bad request' });
                        return;
                    }

                    if (request.command == 'down') {
                        reply(200, { ok: true });
                        await stop('down');
                        return;
                    }

                    try {
                        commandCount++;
                        reply(200, await handle(demo, session, request, commandCount));
                    } catch (error) {
                        reply(200, {
                            verdict: 'blocked',
                            reasonCode: error instanceof Blocked ? error.code : 'harness-error',
                            reason:
                                error instanceof Blocked
                                    ? error.message
                                    : `The harness failed: ${firstLine(error)}`,
                            exitCode: 2,
                        });
                    }
                    resetIdle();
                });
            });
        });

        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const missing = summarizeCopies(demo.copies).missing;
        update({
            status: 'ready',
            controlPort: server.address().port,
            demoUrl: demo.origin + '/',
            buildCheck: demo.buildCheck.reason,
            bundleSha256: demo.buildCheck.bundleSha256,
            hasHook: demo.hasHook,
            browser: demo.browserInfo,
            filesWarning: missing.length
                ? `${describeMissing(missing, build.sha)} Until then, what ${
                      missing.length == 1 ? 'that file draws' : 'those files draw'
                  }, such as icons, fonts, or badges, doesn't show.`
                : null,
            readyAt: new Date().toISOString(),
        });
        resetIdle();

        if (onReady) {
            onReady(session);
        }
    } catch (error) {
        update({ status: 'failed', error: firstLine(error) });
        console.error(`Session ${session.name} couldn't start: ${firstLine(error)}`);
        if (demo) {
            await demo.close();
        }
        fs.rmSync(file, { force: true });
        return 2;
    }

    // Serve until stop() exits the process.
    return new Promise(() => {});
}

/**
 * Run one command inside the daemon.
 */
async function handle(demo, session, request, count) {
    switch (request.command) {
        case 'doctor':
            return doctorChecks(demo, session);
        case 'screenshot': {
            const file =
                request.file || path.join(session.evidenceDir, `${pad(count)}-screenshot.png`);
            await demo.screenshot(file, {
                selector: request.selector,
                onPage: request.page,
                scale: request.scale,
                padding: request.padding || 0,
            });
            return { verdict: 'pass', exitCode: 0, reason: `Saved ${file}`, file };
        }
        case 'paste':
        case 'play':
        case 'observe':
        case 'undo':
        case 'key':
        case 'click':
        case 'hover':
        case 'select':
        case 'file':
        case 'clipboard':
            return observe(demo, session, request, count);
        default:
            throw new Error(`Unknown command ${request.command}`);
    }
}

async function observe(demo, session, request, count) {
    const sample = request.sample ? loadSample(request.sample, repoRoot) : null;
    const outDir =
        request.out ||
        path.join(
            session.evidenceDir,
            `${pad(count)}-${request.command}${
                sample ? '-' + path.basename(sample.file).replace(/\.[^.]+$/, '') : ''
            }`
        );
    const checks = request.checks ? normalizeChecks(request.checks, '--checks') : [];
    const record = {
        schemaVersion: 1,
        command: request.command,
        session: session.name,
        about: request.about || null,
        build: {
            sha: session.sha,
            patch: session.patch,
            bundleSha256: demo.buildCheck.bundleSha256,
            servedBuildCheck: demo.buildCheck.reason,
        },
        hasHook: demo.hasHook,
        browser: demo.browserInfo,
        artifacts: {},
        startedAt: new Date().toISOString(),
    };

    fs.mkdirSync(outDir, { recursive: true });

    // A file picker is modal, so any command that acts but file cancels one that's open, as a
    // user's next action would (see takeStep): observe acts only through an undo check's keys.
    if (
        request.command != 'file' &&
        (request.command != 'observe' || checks.some(check => check.kind == 'undo'))
    ) {
        demo.fileChooser = null;
    }

    if (request.command == 'paste' || request.command == 'play') {
        await demo.open();
        record.build.servedBuildCheck = demo.buildCheck.reason;
        const played = await demo.play(sample, { mode: request.mode || 'browser' });
        const paste = played.paste;

        record.sample = {
            name: sample.name,
            file: sample.file,
            format: sample.format,
            ...sampleDigests(sample),
            warnings: sample.warnings,
        };

        if (played.steps) {
            record.steps = played.steps;
        }

        if (paste) {
            record.mode = paste.mode;
            record.paste = {
                sample: paste.sample.name,
                pasteEvent: paste.pasteEvent,
                beforePaste: paste.beforePaste,
                pasteSource: paste.pasteSource,
                handled: paste.handled,
                settled: paste.settled,
            };
            fs.writeFileSync(
                path.join(outDir, 'received-clipboard.html'),
                paste.receivedHtml || ''
            );
            record.artifacts.receivedClipboard = 'received-clipboard.html';

            // The library's index.json says which path each sample should take; some can't on
            // the demo.
            const entry = indexEntryFor(paste.sample.file);
            if (entry && entry.pasteSource && paste.pasteSource.source) {
                const wanted = INFERRED_SOURCE[entry.pasteSource] || entry.pasteSource;
                record.expectedPasteSource = {
                    expected: entry.pasteSource,
                    actual: paste.pasteSource.source,
                    matches: paste.pasteSource.source == wanted,
                    onTheDemo: UNREACHABLE_SOURCES[entry.pasteSource] || null,
                };
            }
        }
    } else if (request.command == 'key') {
        record.warnings = macKeyWarnings([{ key: request.keys }], () => 'This key command');
        record.step = await demo.pressEach(`the keys ${request.keys.join(', ')}`, request.keys);
    } else if (request.command == 'click') {
        const kind = request.click || 'click';
        const name = clickName(kind, request.target);

        if (name != 'click') {
            record.click = name;
        }
        if (request.target.hold) {
            record.hold = request.target.hold;
        }
        record.warnings = macKeyWarnings([{ [kind]: request.target }], () => 'This click command');
        record.step = await demo.act(`the ${name} on ${describeTarget(request.target)}`, () =>
            demo.clickTarget(request.target, CLICKS[kind])
        );
    } else if (request.command == 'hover') {
        record.step = await demo.act(`the hover over ${describeTarget(request.target)}`, () =>
            demo.hoverTarget(request.target)
        );
    } else if (request.command == 'select') {
        record.step = await demo.act(
            `the choice of "${request.option}" in ${describeTarget(request.target)}`,
            () => demo.selectOption({ in: request.target, option: request.option })
        );
    } else if (request.command == 'file') {
        record.step = await demo.act(`picking the file ${path.basename(request.pick)}`, () =>
            demo.pickFile(pickedFile(request.pick))
        );
    } else if (request.command == 'clipboard') {
        record.sample = {
            name: sample.name,
            file: sample.file,
            format: sample.format,
            ...sampleDigests(sample),
            warnings: sample.warnings,
        };
        record.step = await demo.act(`putting ${sample.name} on the clipboard`, () =>
            demo.putOnClipboard(sample)
        );
    } else if (request.command == 'undo') {
        const undo = await demo.undo();
        // Like an undo key: after this Ctrl+Z, rooster can't tell what one more Ctrl+Z undoes.
        demo.lastChange = {
            label: 'the undo command',
            unknown:
                "The undo command pressed Ctrl+Z, so rooster can't tell what one more Ctrl+Z undoes.",
        };
        record.undo = {
            compared: undo.compared,
            restored: undo.restored,
            htmlRestored: undo.htmlRestored,
            modelRestored: undo.modelRestored,
            reason: undo.reason,
        };
    }

    const results = checks.length ? await startChecks(demo, checks) : [];
    const state = await demo.readState({ styles: true, liveModel: true });

    record.contentModels = saveContentModels(outDir, state, record.artifacts);
    fs.writeFileSync(path.join(outDir, 'editor.html'), state.html || '');
    fs.writeFileSync(path.join(outDir, 'text.txt'), state.text || '');
    writeJson(path.join(outDir, 'styles.json'), state.styles);
    await demo.screenshot(path.join(outDir, 'screenshot.png'));
    Object.assign(record.artifacts, {
        editorHtml: 'editor.html',
        text: 'text.txt',
        styles: 'styles.json',
        screenshot: 'screenshot.png',
    });

    if (checks.length) {
        await finishChecks(demo, checks, results);

        if (checks.some(check => check.kind == 'undo')) {
            // The undo check pressed Ctrl+Z; redo the last change so the session can keep going.
            // Its Ctrl+Z focuses the editor, which ends a live preview, so the redo can bring back
            // only the editor from before the preview.
            const redo = await demo.redo(state.inShadowEdit && demo.preview ? demo.preview : state);
            record.redo = { restored: redo.restored, keys: redo.keys || null, reason: redo.reason };
        }

        record.checks = results.map(result => {
            const copy = { ...result };
            delete copy.rect;
            delete copy.pending;
            return copy;
        });
        Object.assign(record, verdictOf(results));
    } else if (request.command == 'undo') {
        // Like an undo check: one Ctrl+Z that doesn't put the editor back fails, and one that
        // rooster can't compare, after an undo or with nothing changed yet, is blocked.
        Object.assign(record, {
            verdict: !record.undo.compared ? 'blocked' : record.undo.restored ? 'pass' : 'fail',
            reasonCode: !record.undo.compared
                ? 'check-unavailable'
                : record.undo.restored
                ? 'observed'
                : 'undo-mismatch',
            reason: record.undo.reason,
        });
    } else {
        Object.assign(record, {
            verdict: 'pass',
            reasonCode: 'observed',
            reason: record.step
                ? `${describeStep(record)} Saved what the editor shows now.`
                : `Saved what the editor shows${
                      record.steps ? ' after the steps' : record.paste ? ' after the paste' : ''
                  }.`,
        });
    }

    record.pageErrors = demo.pageErrors.slice();
    record.consoleErrors = demo.consoleErrors.slice();
    record.note = demo.stateNote || null;
    record.text = (state.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    record.exitCode = EXIT_CODES[record.verdict];
    record.outDir = outDir;
    record.finishedAt = new Date().toISOString();
    writeJson(path.join(outDir, 'observation.json'), record);

    return record;
}

async function doctorChecks(demo, session) {
    const items = [];
    const add = (ok, label, detail, optional) => items.push({ ok, label, detail, optional });
    const page = demo.page;

    add(
        demo.browser.isConnected(),
        'Browser is connected',
        `${demo.browserInfo.name} ${demo.browserInfo.version}`
    );
    add(!page.isClosed(), 'Demo page is open', demo.origin + '/');

    for (const file of ['index.html', 'scripts/demo.js']) {
        try {
            const response = await httpGet(`${demo.origin}/${file}`);
            const digest = common.sha256(response.body);
            const expected = session.build.files[file].sha256;
            add(
                response.headers['x-rooster-run'] == demo.nonce && digest == expected,
                `Server serves the build of ${describeBuild(session)}: ${file}`,
                `sha256 ${digest.slice(0, 12)}, expected ${expected.slice(0, 12)}`
            );
        } catch (error) {
            add(false, `Server answers for ${file}`, firstLine(error));
        }
    }

    const editor = await page
        .evaluate(() => {
            const root = document.querySelector('#RoosterJsContentDiv');
            return root ? root.getAttribute('contenteditable') : null;
        })
        .catch(() => null);
    add(editor == 'true', 'Editor is ready', '#RoosterJsContentDiv is contenteditable');
    add(
        true,
        'DevTools hook',
        demo.hasHook
            ? 'present: Content Model and paste path available'
            : 'absent (before #3455): DOM observations only'
    );

    const permission = await page
        .evaluate(
            async () => (await navigator.permissions.query({ name: 'clipboard-write' })).state
        )
        .catch(error => firstLine(error));
    add(permission == 'granted', 'Clipboard permission', permission);
    add(
        demo.pageErrors.length == 0,
        'No uncaught page errors since the last load',
        demo.pageErrors.map(error => error.message).join(' | ') || 'none'
    );

    const files = summarizeCopies(demo.copies);
    // What a missing font, icon, or badge draws doesn't show, but the editor works, so it warns.
    add(
        !files.missing.length && !files.unsaveable.length,
        'Files from other hosts',
        [
            `${files.served} from saved copies`,
            `${files.fetched || 'none'} fetched`,
            files.unsaveable.length ? `couldn't save ${describeFiles(files.unsaveable)}` : null,
            files.missing.length ? `couldn't get ${describeFiles(files.missing)}` : null,
        ]
            .filter(Boolean)
            .join(', '),
        true
    );

    const ok = items.every(item => item.ok || item.optional);
    return {
        verdict: ok ? 'pass' : 'blocked',
        exitCode: ok ? 0 : 2,
        items,
        reason: ok ? 'Healthy.' : 'Not healthy.',
    };
}

/**
 * paste, observe, undo, screenshot: send the command to the session's background process.
 */
async function drive(options) {
    const session = pickSession(options.session);
    const request = { command: options.command };

    if (options.command == 'paste' || options.command == 'play') {
        request.sample = path.resolve(options.sample);
        request.mode = options.mode;

        if (
            loadSample(request.sample, repoRoot).format == 'scenario' &&
            options.command == 'paste'
        ) {
            throw new UsageError(
                `${options.sample} is a scenario, not a clipboard. Play it with: yarn rooster play ${options.sample}`
            );
        }
    } else if (options.command == 'key') {
        request.keys = options.keys;
    } else if (['click', 'hover', 'select'].includes(options.command)) {
        request.target = options.target;
        request.click = options.click;
        request.option = options.option;
    } else if (options.command == 'file') {
        request.pick = path.resolve(options.file);
    } else if (options.command == 'clipboard') {
        request.sample = path.resolve(options.sample);

        if (loadSample(request.sample, repoRoot).format == 'scenario') {
            throw new UsageError(
                `${options.sample} is a scenario, not a clipboard. Play it with: yarn rooster play ${options.sample}`
            );
        }
    } else if (options.command == 'screenshot' && options.file) {
        request.file = path.resolve(options.file);
    }
    if (options.command == 'screenshot') {
        request.selector = options.selector || null;
        request.page = !!options.page;
        request.scale = options.scale ? Number(options.scale) : 1;
        request.padding = options.padding !== undefined ? Number(options.padding) : 0;

        if (!(request.scale >= 1 && request.scale <= 8)) {
            throw new UsageError('--scale must be a number from 1 to 8.');
        } else if (!(request.padding >= 0 && request.padding <= 400)) {
            throw new UsageError('--padding must be a number of px from 0 to 400.');
        } else if (options.padding !== undefined && !request.selector) {
            throw new UsageError('--padding goes with --selector: room around that element.');
        } else if (request.page && !request.selector) {
            throw new UsageError(
                '--page goes with --selector: look for that element anywhere on the page.'
            );
        }
    }
    if (options.out) {
        request.out = path.resolve(options.out);
        common.assertFreshDir(request.out);
    }
    if (options.checks) {
        // A session runs the checks only; expectedBaseFailures matters to verify.
        const file = readChecksFile(options.checks);
        request.checks = file.checks;
        request.about = file.about;
    }

    const reply = await send(session, request);
    printReply(reply);
    return typeof reply.exitCode == 'number' ? reply.exitCode : 2;
}

function printReply(reply) {
    if (reply.paste) {
        console.log(
            `Pasted ${reply.paste.sample} (${
                reply.mode == 'browser' ? 'browser paste, Ctrl+V' : reply.mode
            }) into ${describeBuild(reply.build)} in ${reply.browser.name} ${
                reply.browser.version
            }.`
        );
    }
    // What to know about the sample, such as a Word copy a script made, or the keys, such as one
    // a Mac sends as something else.
    [
        ...((reply.sample && reply.sample.warnings) || []),
        ...(reply.warnings || []),
    ].forEach(warning =>
        console.log(`${warning.level == 'warning' ? 'Warning' : 'Note'}: ${warning.text}`)
    );
    if (reply.paste) {
        const source = reply.paste.pasteSource;
        console.log(
            source.source
                ? `Paste path: ${source.source} (inferred: ${source.evidence})`
                : `Paste path: unknown. ${source.evidence}`
        );
        const rules = source.rules || {};
        if (rules.editor && rules.clipboard && rules.editor.source == rules.clipboard.source) {
            console.log(
                `By RoosterJS's rules: ${rules.editor.source} (${rules.editor.because}), for both the clipboard and what the editor got.`
            );
        } else {
            if (rules.editor) {
                console.log(
                    `By RoosterJS's rules, what the editor got: ${rules.editor.source} (${rules.editor.because}).`
                );
            }
            if (rules.clipboard) {
                console.log(
                    `By RoosterJS's rules, the clipboard as received: ${
                        rules.clipboard.source || 'unknown'
                    } (${rules.clipboard.because}).`
                );
            }
        }
        (source.notes || []).forEach(note => console.log(`Note: ${note}`));
        const expected = reply.expectedPasteSource;
        if (expected && !expected.matches) {
            console.log(
                `Note: index.json expects ${expected.expected}${
                    expected.onTheDemo
                        ? `, which is expected on the demo: ${expected.onTheDemo}.`
                        : `, but this paste took ${expected.actual}.`
                }`
            );
        }
    }
    if (reply.step) {
        console.log(describeStep(reply));
    }
    (reply.steps || []).forEach((step, index) => {
        console.log(
            `Step ${index + 1}, ${step.step}: ${
                step.changed ? 'changed the editor' : "didn't change the editor"
            }${
                step.contentChanged && step.contentChanged.length
                    ? ` (content changed: ${step.contentChanged.join(', ')})`
                    : ''
            }${step.pastes.length ? `; the editor pasted: ${step.pastes.join(', ')}` : ''}.`
        );
        // What rooster could tell only after the step, such as who took a drag's drop.
        (step.warnings || []).forEach(warning => console.log(`Warning: ${warning.text}`));
    });
    if (reply.undo) {
        console.log(`Undo: ${reply.undo.reason}`);
    }
    if (reply.text !== undefined) {
        console.log(`Editor text: "${reply.text}${reply.text.length >= 200 ? '…' : ''}"`);
    }
    (reply.checks || []).forEach(check =>
        console.log(
            check.passed
                ? `✓ ${check.id}: ${check.summary}`
                : `${check.blocked ? '?' : '✗'} ${check.id} [${basisLabel(check)}]: ${
                      check.summary
                  }`
        )
    );
    if (reply.redo) {
        console.log(`Redo after the undo check: ${reply.redo.reason}`);
    }
    if (reply.note && !(reply.redo && !reply.redo.restored)) {
        console.log(`Note: ${reply.note}`);
    }
    (reply.pageErrors || []).forEach(error => console.log(`Page error: ${error.message}`));
    console.log(`${reply.verdict.toUpperCase()}: ${reply.reason}`);
    if (reply.outDir) {
        console.log(`Evidence: ${reply.outDir}`);
    }
}

function send(session, request, timeoutMs = 300000) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(request);
        const req = http.request(
            {
                host: '127.0.0.1',
                port: session.controlPort,
                method: 'POST',
                path: '/',
                // No pooled connection, so the command can end as soon as it has its reply.
                agent: false,
                headers: {
                    'Content-Type': 'application/json',
                    Connection: 'close',
                    'x-rooster-token': session.token,
                },
                timeout: timeoutMs,
            },
            res => {
                let data = '';
                res.on('data', chunk => (data += chunk));
                res.on('end', () => {
                    try {
                        resolve(JSON.parse(data));
                    } catch (error) {
                        reject(
                            new Error(
                                `Session ${session.name} sent a bad reply: ${firstLine(error)}`
                            )
                        );
                    }
                });
            }
        );

        req.on('timeout', () => req.destroy(new Error('timed out')));
        req.on('error', error =>
            reject(
                new UsageError(
                    `Session ${session.name} isn't answering (${firstLine(
                        error
                    )}). Run: yarn rooster doctor, or yarn rooster down --session ${session.name}`
                )
            )
        );
        req.end(body);
    });
}

/**
 * Check the setup (Node, playwright-core, git, the browser, and the files the demo loads from the
 * internet) and every running session.
 */
async function doctor(options) {
    const items = [];
    const add = (ok, label, detail, optional) => items.push({ ok, label, detail, optional });
    const { chromium } = require('playwright-core');
    let clipProblem;

    add(true, 'Node', process.version);
    add(true, 'playwright-core', common.getHarnessInfo().playwrightCore);
    add(spawnSync('git', ['--version'], { windowsHide: true }).status === 0, 'git', 'on PATH');

    for (const channel of ['msedge', 'chrome']) {
        try {
            const browser = await chromium.launch({ channel, headless: true });
            add(true, `Browser ${channel}`, browser.version(), channel != 'msedge');
            if (clipProblem === undefined) {
                clipProblem = await recordingProblem(browser);
            }
            await browser.close();
        } catch (error) {
            add(false, `Browser ${channel}`, firstLine(error), channel != 'msedge');
        }
    }

    // Pages load React, Fluent UI, and fonts from rooster's copies (see cdn.js), so only with no
    // copies yet does the next page load need the internet, and only then does doctor ask cdnjs.
    const copiesLabel = 'Files the demo loads from the internet';
    let copies = null;

    try {
        copies = countCopies();
    } catch (error) {
        add(false, copiesLabel, `can't read ${cdnRoot()}: ${firstLine(error)}`);
    }

    if (copies) {
        add(
            true,
            copiesLabel,
            `${copies} saved in ${cdnRoot()}, which every run serves instead of fetching them`
        );
    } else if (copies === 0) {
        try {
            const response = await httpGet(
                'https://cdnjs.cloudflare.com/ajax/libs/react/16.14.0/umd/react.production.min.js'
            );
            const ok = response.status >= 200 && response.status < 300;
            add(
                ok,
                copiesLabel,
                ok
                    ? 'none saved yet, and cdnjs answers, so the first page load saves them'
                    : `none saved yet, and cdnjs answers HTTP ${response.status}`
            );
        } catch (error) {
            add(
                false,
                copiesLabel,
                `none saved yet, and cdnjs can't be reached (${firstLine(
                    error
                )}): run yarn rooster build --sha <sha> where it can`
            );
        }
    }

    add(true, 'Build cache', describeCache());
    // Optional: sessions and diff don't record, so they work without it.
    add(
        clipProblem === null,
        'ffmpeg, which run, verify, and mapcheck need to record their clips',
        clipProblem === null
            ? 'a page that records a clip opens'
            : clipProblem === undefined
            ? 'no browser to try it in'
            : `run, verify, and mapcheck are blocked: ${describeRecordingProblem(clipProblem)}`,
        true
    );

    const sessions = options.session ? [pickSession(options.session)] : listSessions();

    for (const session of sessions) {
        const alive = isProcessAlive(session.pid);
        add(
            alive,
            `Session ${session.name}: process ${session.pid}`,
            alive ? session.status : 'not running (run down to clean up)'
        );

        if (alive && session.status == 'ready') {
            try {
                const reply = await send(session, { command: 'doctor' }, 60000);
                reply.items.forEach(item =>
                    add(
                        item.ok,
                        `Session ${session.name}: ${item.label}`,
                        item.detail,
                        item.optional
                    )
                );
            } catch (error) {
                add(false, `Session ${session.name}: answers`, firstLine(error));
            }
        }
    }

    if (!sessions.length) {
        add(true, 'Sessions', 'none running');
    }

    items.forEach(item =>
        console.log(`${item.ok ? '✓' : item.optional ? '-' : '✗'} ${item.label}: ${item.detail}`)
    );

    const ok = items.every(item => item.ok || item.optional);
    console.log(ok ? 'Healthy.' : 'Not healthy. Fix the ✗ items, then run doctor again.');
    return ok ? 0 : 2;
}

/**
 * Why browser can't open a page that records a clip, as run and verify do, or null when it can.
 * Playwright records with its own ffmpeg, from where it keeps its downloads
 * (PLAYWRIGHT_BROWSERS_PATH, or its own folder), so this finds a missing one wherever it looks.
 */
async function recordingProblem(browser) {
    let dir = null;
    let context = null;

    try {
        dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rooster-clip-'));
        context = await browser.newContext({ recordVideo: { dir } });
        await context.newPage();
        return null;
    } catch (error) {
        return firstLine(error);
    } finally {
        if (context) {
            await context.close().catch(() => {});
        }
        if (dir) {
            fs.rmSync(dir, { recursive: true, force: true });
        }
    }
}

async function down(options) {
    const sessions = options.all ? listSessions() : [pickSession(options.session)];

    for (const session of sessions) {
        const file = sessionFileOf(session.name);

        if (isProcessAlive(session.pid) && session.controlPort) {
            await send(session, { command: 'down' }, 30000).catch(() => {});
        }

        for (let i = 0; i < 40 && isProcessAlive(session.pid); i++) {
            await sleep(250);
        }

        if (isProcessAlive(session.pid) && isNodeProcess(session.pid)) {
            process.kill(session.pid);
        }

        fs.rmSync(file, { force: true });
        console.log(`Closed session ${session.name}. Evidence stays in ${session.evidenceDir}`);
    }

    if (!sessions.length) {
        console.log('No sessions to close.');
    }
    return 0;
}

function isNodeProcess(pid) {
    if (process.platform != 'win32') {
        const result = spawnSync('ps', ['-p', String(pid), '-o', 'comm='], { encoding: 'utf8' });
        return /node/i.test(result.stdout || '');
    }

    const result = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], {
        encoding: 'utf8',
        windowsHide: true,
    });
    return /^"node\.exe"/i.test((result.stdout || '').trim());
}

/**
 * GET a URL without keeping its connection open, so the process can end on its own afterward.
 * Resolves { status, headers, body }.
 */
function httpGet(url, timeoutMs = 8000) {
    const client = url.startsWith('https:') ? require('https') : http;

    return new Promise((resolve, reject) => {
        const req = client.get(
            url,
            { agent: false, headers: { Connection: 'close' }, timeout: timeoutMs },
            res => {
                const chunks = [];
                res.on('data', chunk => chunks.push(chunk));
                res.on('end', () =>
                    resolve({
                        status: res.statusCode,
                        headers: res.headers,
                        body: Buffer.concat(chunks),
                    })
                );
                res.on('error', reject);
            }
        );

        req.on('timeout', () => req.destroy(new Error(`timed out after ${timeoutMs / 1000}s`)));
        req.on('error', reject);
    });
}

function pad(count) {
    return String(count).padStart(3, '0');
}

// How a session's step command says what it did, by command, from its record.
const STEP_DONE = {
    key: record => `Pressed ${record.step.keys.join(', ')}.`,
    click: record => {
        const name = record.click || 'click';

        return `${name[0].toUpperCase()}${name.slice(1)}ed ${record.step.target}${
            record.hold ? `, holding the button ${record.hold} ms` : ''
        }.`;
    },
    hover: record => `Moved the mouse over ${record.step.target}.`,
    select: record => `Chose "${record.step.option}" in ${record.step.target}.`,
    file: record => `Picked the file ${record.step.file.name}.`,
    clipboard: record => `Put ${record.step.clipboard.sample} on the clipboard.`,
};

function describeStep(record) {
    const step = record.step;
    const pastes = step.pastes || [];

    return `${STEP_DONE[record.command](record)} ${
        pastes.length
            ? `The editor pasted again: ${pastes.join(', ')}.`
            : `The editor made no new paste${step.changed ? ', and its HTML changed' : ''}.`
    }${describePasteOptions(step)}`;
}

/**
 * What a key or click step did to the paste-options "(Ctrl)" button. While it shows, Control
 * opens its options, even as part of a shortcut such as Ctrl+I that still reaches the editor, and
 * while they're open, the next P, T, M, or I, or Enter, pastes again.
 */
function describePasteOptions(step) {
    const { before, after } = step.pasteOptions || {};

    if (after == 'options') {
        const how =
            before == 'options'
                ? 'are still open'
                : before == 'button'
                ? `are open: ${step.keys ? 'Control' : 'the click'} opened them`
                : 'are open';

        return ` The "(Ctrl)" paste options ${how}, so the next P, T, M, or I, or Enter, pastes again. key Escape closes them.`;
    } else if (after == 'button') {
        return ' The "(Ctrl)" paste-options button is showing, so the next Control, even in a shortcut such as Ctrl+I, opens its options.';
    } else if (before == 'options') {
        return ' The "(Ctrl)" paste options were open, and this step closed them.';
    } else if (before == 'button') {
        return ' The "(Ctrl)" paste-options button was showing, and this step closed it.';
    }

    return '';
}

module.exports = { runSessionCommand, listSessions };
