'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const HARNESS_VERSION = '0.2.0';
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const personalRoot = path.join(repoRoot, '.personal', 'rooster');
// run and verify record a clip, and Playwright records with its own ffmpeg.
const INSTALL_FFMPEG =
    "Install Playwright's ffmpeg with node node_modules/playwright-core/cli.js install ffmpeg.";

/**
 * A run that couldn't validly happen. It's reported as blocked, never as a pass or a fail.
 */
class Blocked extends Error {
    constructor(code, reason) {
        super(reason);
        this.code = code;
    }
}

class UsageError extends Error {}

function git(cwd, args) {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });

    if (result.status !== 0) {
        throw new Error(`git ${args.join(' ')} failed: ${(result.stderr || '').trim()}`);
    }

    return result.stdout.trim();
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

function seconds(ms) {
    return `${Math.round(ms / 1000)}s`;
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function writeJson(file, value) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

function readJson(file) {
    // Windows PowerShell 5's Set-Content -Encoding utf8 starts the file with a byte order mark.
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function renameWithRetry(from, to) {
    for (let attempt = 0; ; attempt++) {
        try {
            fs.renameSync(from, to);
            return;
        } catch (error) {
            // A virus scanner can hold a new file, such as one in a fresh node_modules, for a moment.
            if (attempt >= 10 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) {
                throw error;
            }
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
        }
    }
}

function timestamp() {
    const now = new Date();
    const pad = value => String(value).padStart(2, '0');
    const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;

    return `${date}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

// Results are local working files, so they go in .personal/, the repo's gitignored folder for them.
function defaultOutDir(...nameParts) {
    return path.join(personalRoot, [timestamp(), ...nameParts.filter(Boolean)].join('-'));
}

/**
 * Throws a UsageError unless dir is missing or an empty folder.
 */
function assertFreshDir(dir) {
    if (fs.existsSync(dir) && (!fs.statSync(dir).isDirectory() || fs.readdirSync(dir).length)) {
        throw new UsageError(`${dir} isn't an empty folder. Use a fresh folder for each run.`);
    }
}

function createLogger(logFile) {
    if (logFile) {
        fs.mkdirSync(path.dirname(logFile), { recursive: true });
    }

    return message => {
        const line = `[${new Date().toISOString()}] ${message}`;
        console.log(line);
        if (logFile) {
            fs.appendFileSync(logFile, line + '\n');
        }
    };
}

function getHarnessInfo() {
    const playwrightPackage = path.join(
        path.dirname(require.resolve('playwright-core')),
        'package.json'
    );
    const changes = git(repoRoot, ['status', '--porcelain', '--', 'tools/rooster', 'package.json']);

    return {
        name: 'rooster',
        version: HARNESS_VERSION,
        // What identifies the harness: the git tree of tools/rooster as it is on disk, so a
        // result stays comparable across commits that don't touch the tool.
        tree: harnessTree(),
        commit: git(repoRoot, ['rev-parse', 'HEAD']),
        uncommittedChanges: !!changes,
        playwrightCore: readJson(playwrightPackage).version,
        node: process.version,
    };
}

/**
 * The git tree hash of tools/rooster with the files as they are on disk, committed or not: the
 * same hash as `git rev-parse HEAD:tools/rooster` once they're committed. It writes nothing to git.
 */
function harnessTree() {
    const prefix = 'tools/rooster/';
    const modes = new Map(
        git(repoRoot, ['ls-files', '-s', '--', prefix])
            .split('\n')
            .filter(Boolean)
            .map(line => {
                const [info, file] = line.split('\t');
                return [file, info.split(' ')[0]];
            })
    );
    const files = git(repoRoot, ['ls-files', '--cached', '--others', '--exclude-standard', prefix])
        .split('\n')
        .filter(file => file && fs.existsSync(path.join(repoRoot, file)));
    // hash-object applies the same line-ending filters git add would.
    const hashed = spawnSync('git', ['hash-object', '--stdin-paths'], {
        cwd: repoRoot,
        input: files.join('\n') + '\n',
        encoding: 'utf8',
        windowsHide: true,
    });

    if (hashed.status !== 0) {
        throw new Error(`git hash-object failed: ${(hashed.stderr || '').trim()}`);
    }

    const ids = hashed.stdout.trim().split('\n');
    const root = {};

    files.forEach((file, index) => {
        const parts = file.slice(prefix.length).split('/');
        let node = root;

        parts.slice(0, -1).forEach(part => (node = node[part] = node[part] || {}));
        node[parts[parts.length - 1]] = { id: ids[index], mode: modes.get(file) || '100644' };
    });

    const treeId = node => {
        const entries = Object.keys(node).map(name =>
            node[name].id && typeof node[name].id == 'string'
                ? { name, mode: node[name].mode, id: node[name].id, order: name }
                : { name, mode: '40000', id: treeId(node[name]), order: name + '/' }
        );
        entries.sort((a, b) => Buffer.compare(Buffer.from(a.order), Buffer.from(b.order)));

        const body = Buffer.concat(
            entries.map(entry =>
                Buffer.concat([
                    Buffer.from(`${entry.mode} ${entry.name}\0`),
                    Buffer.from(entry.id, 'hex'),
                ])
            )
        );

        return crypto
            .createHash('sha1')
            .update(Buffer.concat([Buffer.from(`tree ${body.length}\0`), body]))
            .digest('hex');
    };

    return treeId(root);
}

/**
 * Text on one line: whitespace collapsed, ends trimmed. An undo comparison reads text this way.
 */
function oneLine(text) {
    return (text || '').replace(/\s+/g, ' ').trim();
}

function clip(text, length = 60) {
    const value = String(text);
    return value.length > length ? value.slice(0, length - 1) + '…' : value;
}

/**
 * The part of the text that changed, with a little context, on one line; null when the two read
 * the same on one line (only line breaks or spaces changed).
 */
function showTextChange(baseText, candidateText) {
    const a = oneLine(baseText);
    const b = oneLine(candidateText);

    if (a == b) {
        return null;
    }

    let start = 0;
    let endA = a.length;
    let endB = b.length;

    while (start < a.length && start < b.length && a[start] == b[start]) {
        start++;
    }
    while (endA > start && endB > start && a[endA - 1] == b[endB - 1]) {
        endA--;
        endB--;
    }

    const from = Math.max(0, start - 20);
    const piece = (text, end) => {
        const to = Math.min(text.length, Math.max(end, start) + 20);
        return clip(`${from ? '…' : ''}${text.slice(from, to)}${to < text.length ? '…' : ''}`, 80);
    };

    return { base: piece(a, endA), candidate: piece(b, endB) };
}

/**
 * Why a page that records a clip didn't open, from its error's first line, with how to install
 * Playwright's ffmpeg when that's what's missing.
 */
function describeRecordingProblem(problem) {
    return /ffmpeg/i.test(problem) ? `${problem}. ${INSTALL_FFMPEG}` : `${problem}.`;
}

/**
 * What one Ctrl+Z took back on a base and a candidate, from each one's undoRestores house rule,
 * when it differs: a different change, such as a step on one build and an undo step the editor took
 * on its own on the other (see Demo.ownUndoStep), or, from the same text, the same kind of change
 * that left different text, such as one more of the editor's own steps in the same part. Returns
 * { base, candidate }, each { change, textAfter }, or null when they're the same, or when either
 * side's rule didn't pass or didn't check: then what that Ctrl+Z took back isn't known.
 */
function undoneChanges(baseRules, candidateRules) {
    const undone = rules =>
        rules && rules.undoRestores && rules.undoRestores.ok === true && rules.undoRestores.change
            ? rules.undoRestores
            : null;
    const base = undone(baseRules);
    const candidate = undone(candidateRules);
    const differs =
        !!base &&
        !!candidate &&
        (base.change != candidate.change ||
            (base.textBefore === candidate.textBefore && base.textAfter !== candidate.textAfter));

    return differs
        ? {
              base: { change: base.change, textAfter: base.textAfter },
              candidate: { change: candidate.change, textAfter: candidate.textAfter },
          }
        : null;
}

module.exports = {
    HARNESS_VERSION,
    repoRoot,
    personalRoot,
    Blocked,
    UsageError,
    git,
    sha256,
    short,
    firstLine,
    seconds,
    sleep,
    writeJson,
    readJson,
    renameWithRetry,
    timestamp,
    defaultOutDir,
    assertFreshDir,
    createLogger,
    getHarnessInfo,
    oneLine,
    clip,
    showTextChange,
    describeRecordingProblem,
    undoneChanges,
};
