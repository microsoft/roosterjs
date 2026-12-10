'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const common = require('./common');

const { repoRoot, writeJson } = common;
const roosterScript = path.join(__dirname, '..', 'rooster.js');
const SAMPLE = 'tools/rooster/samples/paste/word-desktop-nested-bullets.json';

/**
 * The documented first drive, run the way an agent runs it: every step is its own
 * `node tools/rooster/rooster.js ...` process, so argument parsing is covered as well as the
 * session. Every step must exit 0. It also covers a checks file in the object form with an undo
 * check (after which the session must redo the paste), and one-shot run and verify --sample.
 */
async function runSmoke({ sha, out, log, browser = 'msedge' }) {
    const started = Date.now();
    const session = `smoke-${process.pid}`;
    const checksFile = path.join(out, 'checks.json');
    const controlFile = path.join(out, 'control.json');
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

    const at = name => path.join(out, name);
    const steps = [
        ['up', '--sha', sha, '--session', session, '--browser', browser, '--detach'],
        ['doctor', '--session', session],
        ['paste', SAMPLE, '--session', session, '--out', at('paste')],
        ['observe', '--session', session, '--out', at('observe')],
        [
            'paste',
            SAMPLE,
            '--session',
            session,
            '--checks',
            checksFile,
            '--out',
            at('paste-checks'),
        ],
        // After the undo check, the paste must be back for this to find a list item.
        ['screenshot', at('after-undo-check.png'), '--session', session, '--selector', 'li'],
        // Escape closes the "(Ctrl)" paste options; clicking the editor changes nothing.
        ['key', 'Escape', '--session', session, '--out', at('key')],
        ['click', '--selector', '#RoosterJsContentDiv', '--session', session, '--out', at('click')],
        ['undo', '--session', session, '--out', at('undo')],
        ['down', '--session', session],
        ['checks'],
        ['run', '--sample', SAMPLE, '--checks', checksFile, '--sha', sha, '--out', at('run')],
        [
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
    ];
    const results = [];
    let isUp = false;

    try {
        for (const args of steps) {
            const result = await runStep(args, at(`${pad(results.length + 1)}-${args[0]}.log`));

            results.push(result);
            log(`first drive: ${result.command} exited ${result.code}`);
            isUp = (isUp || args[0] == 'up') && args[0] != 'down';

            if (result.code !== 0) {
                break;
            }
        }
    } finally {
        if (isUp) {
            await runStep(['down', '--session', session], at('cleanup-down.log'));
        }
    }

    const failed = results.find(result => result.code !== 0) || null;
    const ok = !failed && results.length == steps.length;
    const summary = {
        ok,
        sha,
        steps: results,
        failed: failed ? `${failed.command} exited ${failed.code}: ${failed.lastLine}` : null,
        elapsedMs: Date.now() - started,
    };

    writeJson(path.join(out, 'smoke.json'), summary);
    return summary;
}

function runStep(args, logFile) {
    const command = `rooster ${args.join(' ')}`.split(repoRoot + path.sep).join('');

    return new Promise(resolve => {
        const child = spawn(process.execPath, [roosterScript, ...args], {
            cwd: repoRoot,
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
        const timer = setTimeout(() => child.kill(), args[0] == 'up' ? 900000 : 300000);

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
