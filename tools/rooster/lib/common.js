'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const HARNESS_VERSION = '0.2.0';
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const personalRoot = path.join(repoRoot, '.personal', 'rooster');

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
};
