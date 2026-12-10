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
        commit: git(repoRoot, ['rev-parse', 'HEAD']),
        uncommittedChanges: !!changes,
        playwrightCore: readJson(playwrightPackage).version,
        node: process.version,
    };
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
    timestamp,
    defaultOutDir,
    assertFreshDir,
    createLogger,
    getHarnessInfo,
};
