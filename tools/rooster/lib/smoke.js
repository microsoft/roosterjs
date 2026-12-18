'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const common = require('./common');

const { repoRoot, sha256, writeJson } = common;
const roosterScript = path.join(__dirname, '..', 'rooster.js');
const firewallScript = path.join(__dirname, 'firewall.js');
const SAMPLE = 'tools/rooster/samples/paste/word-desktop-nested-bullets.json';
// Text and HTML, so the editor shows its "(Ctrl)" paste-options button after the paste (SAMPLE has
// no text), with markers that read "1.", "2.", and "•". "Two" sits in a <b>, and the others' text
// right in their li.
const LIST_SAMPLE = '<ol><li>One</li><li><b>Two</b> words</li></ol><ul><li>Dot</li></ul>';
// Word copies with the settings a Word that a script started writes, as is and as the Paste pane
// masks it, and with only Word's "Rely on CSS for font formatting" off, which a person can choose,
// at 120 pixels per inch.
const wordCopy = settings =>
    `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta name=ProgId content=Word.Document><!--[if gte mso 9]><xml><o:OfficeDocumentSettings>${settings}</o:OfficeDocumentSettings></xml><![endif]--></head><body><p class=MsoNormal>Copied from Word</p></body></html>`;
const SCRIPTED_WORD_SAMPLE = wordCopy('<o:DoNotRelyOnCSS/><o:PixelsPerInch>0</o:PixelsPerInch>');
const MASKED_SCRIPTED_WORD_SAMPLE = wordCopy('<o:PixelsPerInch>■</o:PixelsPerInch>');
const NO_CSS_WORD_SAMPLE = wordCopy('<o:DoNotRelyOnCSS/><o:PixelsPerInch>120</o:PixelsPerInch>');
const SCENARIO = 'tools/rooster/scenarios/tables/merge-row-with-outside-borders.json';

/**
 * The documented first drive, run the way an agent runs it: every step is its own
 * `node tools/rooster/rooster.js ...` process, so argument parsing is covered as well as the
 * session. Every step must exit as expected (0 unless it says otherwise), and some also check what
 * they saved or said. It covers a checks file in the object form with an undo check (after which
 * the session must redo the paste), a scenario played with an undo check (after which the session
 * must redo its last change), one-shot run and verify --sample, and what agents ran into in
 * real use: the sample's two digests, the editor's live Content Model, list marker text, css
 * checks without a selector, the items that can't fail markersMatchText, the "(Ctrl)" paste
 * options after a key, an undo check after one pastes again, verify with one build on both
 * sides, and the warning and note for Word copies that look script-made or have "Rely on CSS"
 * off. It starts with build, which saves what the demo loads from the internet, and runs every
 * other step behind a firewall that blocks every host but this machine (firewall.js), the way
 * Copilot's cloud agent runs after its setup steps: the page must get every file from another host
 * from a saved copy, a tab a title-bar link opens mustn't count as a file it couldn't get, and a
 * canary proves the firewall is on. Only a failed build or up stops the steps after it.
 */
async function runSmoke({ sha, out, log, browser = 'msedge' }) {
    const started = Date.now();
    const session = `smoke-${process.pid}`;
    const checksFile = path.join(out, 'checks.json');
    const controlFile = path.join(out, 'control.json');
    const sameBuildFile = path.join(out, 'same-build.json');
    const listSample = path.join(out, 'list-markers.html');
    const scriptedWordSample = path.join(out, 'scripted-word.html');
    const maskedScriptedWordSample = path.join(out, 'masked-scripted-word.html');
    const noCssWordSample = path.join(out, 'rely-on-css-off-word.html');
    const markerChecksFile = path.join(out, 'marker-checks.json');
    const cssChecksFile = path.join(out, 'css-checks.json');
    const pseudoChecksFile = path.join(out, 'css-pseudo-checks.json');
    const scenarioChecksFile = path.join(out, 'scenario-checks.json');
    const undoChecksFile = path.join(out, 'undo-checks.json');
    const checks = [
        { id: 'has-list', kind: 'dom', selector: 'li', expect: { min: 1 } },
        { id: 'no-errors', kind: 'noPageErrors' },
        { id: 'undo', kind: 'undo' },
    ];

    fs.mkdirSync(out, { recursive: true });
    writeJson(checksFile, { about: 'rooster smoke test', checks });
    writeJson(controlFile, {
        about: 'rooster smoke test control',
        checks,
        expectedBaseFailures: [],
    });
    writeJson(sameBuildFile, {
        about:
            'rooster smoke test: a check every build fails, with one build as base and candidate',
        checks: [{ id: 'no-h6', kind: 'dom', basis: 'report', selector: 'h6', expect: { min: 1 } }],
    });
    fs.writeFileSync(listSample, LIST_SAMPLE);
    fs.writeFileSync(scriptedWordSample, SCRIPTED_WORD_SAMPLE);
    fs.writeFileSync(maskedScriptedWordSample, MASKED_SCRIPTED_WORD_SAMPLE);
    fs.writeFileSync(noCssWordSample, NO_CSS_WORD_SAMPLE);
    writeJson(markerChecksFile, {
        about:
            "rooster smoke test: list marker text, and the items that can't fail markersMatchText",
        checks: [
            {
                id: 'marker-text',
                kind: 'list',
                expect: {
                    items: [
                        { markerText: '1.', text: 'One' },
                        { markerText: '2.', text: 'Two words' },
                        { markerText: '•', text: 'Dot' },
                    ],
                },
            },
            { id: 'markers-match-text', kind: 'list', expect: { markersMatchText: ['fontSize'] } },
        ],
    });
    writeJson(cssChecksFile, {
        about: 'rooster smoke test: css checks without a selector',
        checks: [
            { id: 'css-by-text', kind: 'css', text: 'Dot', expect: { listStyleType: 'disc' } },
            { id: 'css-piece', kind: 'css', piece: 'Two', expect: { fontWeight: '700' } },
            { id: 'css-editor', kind: 'css', effective: true, expect: { fontStyle: 'normal' } },
        ],
    });
    // Without a selector, "Dot" finds its whole ul, whose ::marker isn't the item's.
    writeJson(pseudoChecksFile, {
        about: 'rooster smoke test: pseudo without a selector',
        checks: [
            {
                id: 'css-pseudo',
                kind: 'css',
                text: 'Dot',
                pseudo: '::marker',
                expect: { fontSize: '16px' },
            },
        ],
    });
    writeJson(scenarioChecksFile, {
        about: 'rooster smoke test scenario',
        checks: [
            { id: 'merged-row', kind: 'dom', selector: 'td[colspan="3"]', expect: { count: 1 } },
            { id: 'undo', kind: 'undo' },
        ],
    });

    writeJson(undoChecksFile, {
        about: 'rooster smoke test: undo only',
        checks: [{ id: 'undo', kind: 'undo' }],
    });

    const at = name => path.join(out, name);
    const sampleSha256 = sha256(fs.readFileSync(path.join(repoRoot, SAMPLE)));
    const steps = [
        // Outside the firewall, like Copilot's setup steps: build the demo and save what its page
        // loads from the internet. It exits 2 if it couldn't save all of it.
        {
            args: ['build', '--sha', sha, '--browser', browser],
            online: true,
            check: result =>
                printedProblem(
                    result,
                    /Saved what its page loads from the internet: \d+ new, \d+ in all/
                ),
        },
        { args: ['up', '--sha', sha, '--session', session, '--browser', browser, '--detach'] },
        // Behind the firewall, the page got every file from another host from a saved copy.
        {
            args: ['doctor', '--session', session],
            check: result => [
                printedProblem(result, /^✓ Files the demo loads from the internet: \d+ saved in /m),
                printedProblem(
                    result,
                    /^✓ Session \S+: Files from other hosts: [1-9]\d* from saved copies, none fetched/m
                ),
            ],
        },
        // The canary: with no saved files, the firewall keeps doctor from reaching cdnjs. Without
        // it, every step behind the firewall would pass whether the firewall works or not.
        {
            args: ['doctor', '--session', session],
            env: { ROOSTER_BUILD_CACHE: at('no-saved-files') },
            code: 2,
            check: result =>
                printedProblem(
                    result,
                    /^✗ Files the demo loads from the internet: none saved yet, and cdnjs can't be reached \(getaddrinfo ENOTFOUND cdnjs\.cloudflare\.com\)/m
                ),
        },
        {
            args: ['paste', SAMPLE, '--session', session, '--out', at('paste')],
            check: () => [
                sampleDigestProblem(at('paste'), 'observation.json', sampleSha256),
                liveModelProblem(at('paste'), 'observation.json'),
                listStylePositionProblem(at('paste')),
                sampleWarningsProblem(at('paste'), 'observation.json', []),
            ],
        },
        { args: ['observe', '--session', session, '--out', at('observe')] },
        {
            args: [
                'paste',
                SAMPLE,
                '--session',
                session,
                '--checks',
                checksFile,
                '--out',
                at('paste-checks'),
            ],
        },
        // After the undo check, the paste must be back for this to find a list item.
        {
            args: [
                'screenshot',
                at('after-undo-check.png'),
                '--session',
                session,
                '--selector',
                'li',
            ],
        },
        // SAMPLE has no text, so no "(Ctrl)" button shows: Escape and a click change nothing.
        { args: ['key', 'Escape', '--session', session, '--out', at('key')] },
        {
            args: [
                'click',
                '--selector',
                '#RoosterJsContentDiv',
                '--session',
                session,
                '--out',
                at('click'),
            ],
        },
        { args: ['undo', '--session', session, '--out', at('undo')] },
        // A scenario with an undo check: the session must redo its last change afterward.
        {
            args: [
                'play',
                SCENARIO,
                '--session',
                session,
                '--checks',
                scenarioChecksFile,
                '--out',
                at('play-checks'),
            ],
        },
        // After the undo check, the merge must be back for this to find the merged cell.
        {
            args: [
                'screenshot',
                at('after-scenario-undo-check.png'),
                '--session',
                session,
                '--selector',
                'td[colspan="3"]',
            ],
        },
        {
            args: [
                'paste',
                listSample,
                '--session',
                session,
                '--checks',
                markerChecksFile,
                '--out',
                at('paste-markers'),
            ],
            check: () => markerProblems(at('paste-markers')),
        },
        {
            args: [
                'observe',
                '--session',
                session,
                '--checks',
                cssChecksFile,
                '--out',
                at('observe-css'),
            ],
            check: () => cssTargetProblems(at('observe-css')),
        },
        // pseudo needs a selector, so this is a usage error, and the session doesn't run it.
        {
            args: ['observe', '--session', session, '--checks', pseudoChecksFile],
            code: 2,
            check: result =>
                /pseudo .*needs a selector/.test(result.lastLine)
                    ? null
                    : `pseudo without a selector wasn't refused for needing one: ${result.lastLine}`,
        },
        // The "(Ctrl)" button still shows, so Control opens its options and leaves them open.
        {
            args: ['key', 'Control+i', '--session', session, '--out', at('key-options')],
            check: () =>
                pasteOptionsProblem(at('key-options'), 'button', 'options', /pastes again/),
        },
        {
            args: ['key', 'Escape', '--session', session, '--out', at('key-close')],
            check: () => pasteOptionsProblem(at('key-close'), 'options', 'none', /closed them/),
        },
        // Paste text from the "(Ctrl)" options pastes again, and the editor undoes each paste on
        // its own, so one Ctrl+Z leaves the first paste.
        { args: ['paste', listSample, '--session', session, '--out', at('paste-again')] },
        {
            args: [
                'key',
                'Control',
                't',
                '--session',
                session,
                '--checks',
                undoChecksFile,
                '--out',
                at('key-paste-text'),
            ],
            check: () => pastedAgainProblem(at('key-paste-text')),
        },
        // A Word copy with a script-started Word's settings warns, masked or not; Rely on CSS off,
        // at 120 pixels per inch, only notes.
        {
            args: [
                'paste',
                scriptedWordSample,
                '--session',
                session,
                '--out',
                at('paste-scripted'),
            ],
            check: result => [
                sampleWarningsProblem(at('paste-scripted'), 'observation.json', ['warning']),
                printedProblem(
                    result,
                    /^Warning: The sample looks copied from a Word that a script started/m
                ),
            ],
        },
        {
            args: ['paste', noCssWordSample, '--session', session, '--out', at('paste-no-css')],
            check: result => [
                sampleWarningsProblem(at('paste-no-css'), 'observation.json', ['note']),
                printedProblem(result, /^Note: The sample was copied with Word's "Rely on CSS/m),
            ],
        },
        // A tab a title-bar link opens is on another host, so it goes to the network as it is:
        // behind the firewall it doesn't load, and it isn't a file the page couldn't get.
        { args: ['click', '--text', 'Wiki', '--session', session, '--out', at('click-link')] },
        // Every page load of the demo since up got every file from another host from a saved copy.
        {
            args: ['doctor', '--session', session],
            check: result =>
                printedProblem(
                    result,
                    /^✓ Session \S+: Files from other hosts: [1-9]\d* from saved copies, none fetched/m
                ),
        },
        { args: ['down', '--session', session] },
        { args: ['checks'] },
        {
            args: [
                'run',
                '--sample',
                SAMPLE,
                '--checks',
                checksFile,
                '--sha',
                sha,
                '--out',
                at('run'),
            ],
            check: () => [
                sampleDigestProblem(at('run'), 'result.json', sampleSha256),
                liveModelProblem(at('run'), 'result.json'),
                sampleWarningsProblem(at('run'), 'result.json', []),
            ],
        },
        {
            args: [
                'verify',
                '--sample',
                SAMPLE,
                '--checks',
                controlFile,
                '--base',
                sha,
                '--candidate',
                sha,
                '--out',
                at('verify-control'),
            ],
            check: () => verifyProblem(at('verify-control'), 'verified', /as this control expects/),
        },
        // One build on both sides tests no fix, so a failing check can't make it not fixed. The
        // sample is a masked copy from a Word that a script started, so verify.json warns too.
        {
            args: [
                'verify',
                '--sample',
                maskedScriptedWordSample,
                '--checks',
                sameBuildFile,
                '--base',
                sha,
                '--candidate',
                sha,
                '--out',
                at('verify-same-build'),
            ],
            code: 2,
            check: () => [
                verifyProblem(at('verify-same-build'), 'inconclusive', /same build byte for byte/),
                verifyWarningProblem(
                    at('verify-same-build'),
                    /a Word that a script started: it has <o:PixelsPerInch>0<\/o:PixelsPerInch>, masked as ■/
                ),
            ],
        },
    ];
    const results = [];
    let isUp = false;

    try {
        for (const step of steps) {
            const args = step.args;
            const expectedCode = step.code === undefined ? 0 : step.code;
            const result = await runStep(args, at(`${pad(results.length + 1)}-${args[0]}.log`), {
                firewall: !step.online,
                env: step.env,
            });
            const problems = [];

            if (result.code !== expectedCode) {
                problems.push(
                    `exited ${result.code}, expected ${expectedCode}: ${result.lastLine}`
                );
            }
            if (step.check) {
                try {
                    problems.push(...[].concat(step.check(result)).filter(Boolean));
                } catch (error) {
                    problems.push(`couldn't check what it saved: ${common.firstLine(error)}`);
                }
            }

            result.problems = problems;
            results.push(result);
            log(
                `first drive: ${result.command} exited ${result.code}${
                    problems.length ? `: ${problems.join('; ')}` : ''
                }`
            );
            isUp = (isUp || args[0] == 'up') && args[0] != 'down';

            // Every later step needs the build and the session, so don't blame them for it.
            if (['build', 'up'].includes(args[0]) && problems.length) {
                break;
            }
        }
    } finally {
        if (isUp) {
            await runStep(['down', '--session', session], at('cleanup-down.log'));
        }
    }

    const failures = results
        .filter(result => result.problems.length)
        .map(result => `${result.command}: ${result.problems.join('; ')}`);
    const ok = !failures.length && results.length == steps.length;
    const summary = {
        ok,
        sha,
        steps: results,
        failed: failures.length ? failures.join(' | ') : null,
        elapsedMs: Date.now() - started,
    };

    writeJson(path.join(out, 'smoke.json'), summary);
    return summary;
}

// The sample's digests: fileSha256 is the file's, as sha256sum gives it; clipboardSha256 is the
// clipboard's, which sha256 still holds for older readers.
function sampleDigestProblem(dir, file, fileSha256) {
    const sample = common.readJson(path.join(dir, file)).sample || {};

    if (sample.fileSha256 !== fileSha256) {
        return `${file}'s sample.fileSha256 is ${sample.fileSha256}, not the file's sha256 ${fileSha256}`;
    } else if (!/^[0-9a-f]{64}$/.test(sample.clipboardSha256 || '')) {
        return `${file} has no sample.clipboardSha256`;
    } else if (sample.sha256 !== sample.clipboardSha256) {
        return `${file}'s sample.sha256 isn't the clipboard's digest anymore`;
    }
    return null;
}

// The editor's own cached Content Model is saved next to the re-parsed one, and both are named.
function liveModelProblem(dir, file) {
    const record = common.readJson(path.join(dir, file));
    const live = record.artifacts && record.artifacts.liveContentModel;

    if (live !== 'content-model-live.json' || !fs.existsSync(path.join(dir, live))) {
        return `${file} names no content-model-live.json`;
    } else if (common.readJson(path.join(dir, live)).blockGroupType !== 'Document') {
        return "content-model-live.json isn't a Content Model";
    } else if (!/re-parsed/.test(record.contentModels || '')) {
        return `${file} doesn't say which Content Model is which`;
    }
    return null;
}

function listStylePositionProblem(dir) {
    const styles = common.readJson(path.join(dir, 'styles.json'));

    return styles.some(entry => entry.tag == 'li' && entry.style['list-style-position'])
        ? null
        : "styles.json has no li's list-style-position";
}

// Every item's marker reads as it shows, and markersMatchText names the items whose text sits
// right in their li, so they can't fail it.
function markerProblems(dir) {
    const record = common.readJson(path.join(dir, 'observation.json'));
    const byId = id => (record.checks || []).find(check => check.id == id) || {};
    const markers = (byId('marker-text').actual || []).map(item => item.markerText);
    const compared = byId('markers-match-text');

    return [
        markers.join(' ') == '1. 2. •' ? null : `marker text reads ${JSON.stringify(markers)}`,
        /Items 1 and 3 can't fail markersMatchText/.test(compared.summary || '') &&
        ((compared.actual || [])[0] || {}).textHolder == 'li'
            ? null
            : `markersMatchText doesn't name the items that can't fail it: ${compared.summary}`,
    ];
}

// With text, a css check without a selector reads the element with it; with none, the editor.
function cssTargetProblems(dir) {
    const record = common.readJson(path.join(dir, 'observation.json'));
    const summaryOf = id => ((record.checks || []).find(check => check.id == id) || {}).summary;

    return [
        /^\* "Dot" /.test(summaryOf('css-by-text') || '')
            ? null
            : `css-by-text read ${summaryOf('css-by-text')}`,
        /^Editor's text /.test(summaryOf('css-editor') || '')
            ? null
            : `css-editor read ${summaryOf('css-editor')}`,
    ];
}

function pasteOptionsProblem(dir, before, after, saying) {
    const record = common.readJson(path.join(dir, 'observation.json'));
    const options = (record.step && record.step.pasteOptions) || {};

    return options.before === before && options.after === after && saying.test(record.reason)
        ? null
        : `the "(Ctrl)" paste options went ${options.before} → ${options.after}, expected ${before} → ${after}, and it said: ${record.reason}`;
}

// The keys pasted again, one Ctrl+Z left the paste before them, and redo brought them back.
function pastedAgainProblem(dir) {
    const record = common.readJson(path.join(dir, 'observation.json'));
    const undo = (record.checks || []).find(check => check.kind == 'undo') || {};

    if (!((record.step && record.step.pastes) || []).length) {
        return `the keys didn't paste again: ${record.reason}`;
    } else if (undo.passed !== true) {
        return `one Ctrl+Z didn't leave the paste before them: ${undo.summary}`;
    } else if (!(record.redo && record.redo.restored)) {
        return `redo didn't paste them again: ${record.redo && record.redo.reason}`;
    }
    return null;
}

function verifyProblem(dir, outcome, saying) {
    const summary = common.readJson(path.join(dir, 'verify.json'));

    return summary.outcome === outcome && saying.test(summary.reason)
        ? null
        : `verify said ${summary.outcome}, expected ${outcome}: ${summary.reason}`;
}

// The sample's warnings and notes for a Word copy, by level, in the order given.
function sampleWarningsProblem(dir, file, levels) {
    const warnings = (common.readJson(path.join(dir, file)).sample || {}).warnings;

    if (!Array.isArray(warnings)) {
        return `${file} has no sample.warnings`;
    }

    const actual = warnings.map(warning => warning.level).join(', ') || 'none';
    const expected = levels.join(', ') || 'none';

    return actual == expected
        ? null
        : `${file}'s sample warnings are ${actual}, expected ${expected}`;
}

// What the step printed, from its log.
function printedProblem(result, pattern) {
    return pattern.test(fs.readFileSync(path.join(repoRoot, result.log), 'utf8'))
        ? null
        : `it didn't print ${pattern}`;
}

function verifyWarningProblem(dir, pattern) {
    const warnings = common.readJson(path.join(dir, 'verify.json')).warnings;

    return warnings.some(text => pattern.test(text))
        ? null
        : `verify.json's warnings don't include ${pattern}`;
}

/**
 * Run one rooster command as its own process, with env added to its environment. With firewall,
 * it and any session it starts can reach no host but this machine (see firewall.js).
 */
function runStep(args, logFile, { firewall = false, env = {} } = {}) {
    const command = `rooster ${args.join(' ')}`.split(repoRoot + path.sep).join('');
    const stepEnv = { ...process.env, ...env };

    // NODE_OPTIONS reaches a session's background process too. Inside its quotes, a backslash
    // escapes the next character, as in JSON.
    if (firewall) {
        stepEnv.NODE_OPTIONS = [
            process.env.NODE_OPTIONS,
            `--require ${JSON.stringify(firewallScript)}`,
        ]
            .filter(Boolean)
            .join(' ');
    }

    return new Promise(resolve => {
        const child = spawn(process.execPath, [roosterScript, ...args], {
            cwd: repoRoot,
            env: stepEnv,
            windowsHide: true,
        });
        let output = '';
        let settled = false;
        const finish = code => {
            if (!settled) {
                settled = true;
                clearTimeout(timer);
                fs.writeFileSync(logFile, output);
                resolve({
                    command,
                    code,
                    lastLine: output.trim().split(/\r?\n/).pop() || '',
                    log: path.relative(repoRoot, logFile),
                });
            }
        };
        // A build that isn't cached yet takes several minutes.
        const timer = setTimeout(() => child.kill(), args[0] == 'build' ? 900000 : 300000);

        child.stdout.on('data', chunk => (output += chunk));
        child.stderr.on('data', chunk => (output += chunk));
        child.on('error', error => {
            output += `\n${error.message}`;
            finish(null);
        });
        child.on('close', code => finish(code));
    });
}

function pad(count) {
    return String(count).padStart(2, '0');
}

module.exports = { runSmoke };
