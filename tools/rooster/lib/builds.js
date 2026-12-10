'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const {
    git,
    sha256,
    short,
    sleep,
    firstLine,
    personalRoot,
    writeJson,
    readJson,
} = require('./common');

// Bump when the way builds are made changes, so older cache entries get rebuilt.
const BUILDER_VERSION = 1;
const LOCK_STALE_MS = 30 * 60 * 1000;
const BUNDLE_FILE = 'scripts/demo.js';

// Builds the demo with the commit's own webpack.config.js (the config `yarn start` serves) into
// <copy>/scripts.
const BUILD_SCRIPT = [
    "const webpack = require('webpack');",
    "const config = require('./webpack.config.js');",
    'webpack(config, (error, stats) => {',
    '    if (error) {',
    '        console.error(error);',
    '        process.exit(1);',
    '    }',
    "    console.log(stats.toString({ preset: 'minimal', colors: false }));",
    '    process.exit(stats.hasErrors() ? 1 : 0);',
    '});',
].join('\n');

const INSTALL_ARGS = [
    'install',
    '--frozen-lockfile',
    '--ignore-scripts',
    '--non-interactive',
    '--prefer-offline',
    '--network-timeout',
    '600000',
];

// Lockfiles from before #3442 (2026-08-20) resolve packages from the public npm registry.
const PUBLIC_REGISTRY = /https:\/\/registry\.(yarnpkg\.com|npmjs\.org)\//;

function cacheRoot() {
    return path.join(personalRoot, 'builds');
}

/**
 * Get the demo build of a commit, optionally with a patch applied to the disposable copy (to plant
 * a bug for a self-test; the patch is never committed). Builds are cached in
 * .personal/rooster/builds/<key>, and every cached file's sha256 is checked before it's reused.
 * Returns { requestedSha, sha, patch, key, dir, files, ok, error, fromCache, timings }.
 */
async function ensureBuild({ repoRoot, sha, patchFile, log, logFile, keepCopy }) {
    const started = Date.now();
    const build = {
        requestedSha: sha,
        sha: null,
        patch: null,
        key: null,
        dir: null,
        files: {},
        ok: false,
        error: null,
        fromCache: false,
        timings: {},
    };

    try {
        build.sha = resolveCommit(repoRoot, sha);

        if (patchFile) {
            // Hash and apply the patch with LF line endings, so a CRLF checkout gives the same
            // cache key and still applies.
            const text = fs.readFileSync(patchFile, 'utf8').replace(/\r\n/g, '\n');
            build.patch = { file: path.resolve(patchFile), sha256: sha256(text), text };
        }

        build.key = build.patch
            ? `${build.sha}-patch-${build.patch.sha256.slice(0, 12)}`
            : build.sha;
        build.dir = path.join(cacheRoot(), build.key);

        const unlock = await lock(build.dir + '.lock', log);

        try {
            const cached = readCachedBuild(build);

            if (cached.ok) {
                build.files = cached.files;
                build.installedThrough = cached.installedThrough;
                build.fromCache = true;
                log(`Using the cached build of ${describeBuild(build)}`);
            } else {
                if (cached.problem) {
                    log(`Rebuilding ${describeBuild(build)}: ${cached.problem}`);
                }
                await makeBuild(build, { repoRoot, log, logFile, keepCopy });
            }
        } finally {
            unlock();
        }

        build.ok = true;
    } catch (error) {
        build.error = firstLine(error);
    }

    build.timings.totalMs = Date.now() - started;
    return build;
}

function describeBuild(build) {
    return build.patch
        ? `${short(build.sha)} + patch ${path.basename(build.patch.file)}`
        : short(build.sha);
}

function resolveCommit(repoRoot, sha) {
    if (!/^[0-9a-f]{7,40}$/i.test(sha || '')) {
        throw new Error(`${sha} isn't a commit SHA.`);
    }

    try {
        return git(repoRoot, ['rev-parse', '--verify', '--quiet', `${sha}^{commit}`]);
    } catch {
        throw new Error(`Commit ${sha} isn't in this clone. Fetch it first (git fetch origin).`);
    }
}

function readCachedBuild(build) {
    const manifestFile = path.join(build.dir, 'build.json');

    if (!fs.existsSync(manifestFile)) {
        return { ok: false, problem: fs.existsSync(build.dir) ? 'it has no build.json' : null };
    }

    try {
        const manifest = readJson(manifestFile);
        const patchSha = build.patch ? build.patch.sha256 : null;

        if (manifest.builderVersion !== BUILDER_VERSION) {
            return { ok: false, problem: 'it was made by an older version of rooster' };
        } else if (manifest.sha !== build.sha || manifest.patchSha256 !== patchSha) {
            return { ok: false, problem: "its build.json doesn't match the commit and patch" };
        }

        const actual = hashFiles(build.dir);
        const expected = manifest.files || {};
        const names = new Set([...Object.keys(actual), ...Object.keys(expected)]);

        for (const name of names) {
            if (!actual[name] || !expected[name] || actual[name].sha256 !== expected[name].sha256) {
                return { ok: false, problem: `${name} doesn't match its recorded sha256` };
            }
        }

        return { ok: true, files: expected, installedThrough: manifest.installedThrough || null };
    } catch (error) {
        return { ok: false, problem: firstLine(error) };
    }
}

async function makeBuild(build, { repoRoot, log, logFile, keepCopy }) {
    const copyDir = fs.mkdtempSync(path.join(os.tmpdir(), `rooster-${short(build.sha)}-`));
    const timings = build.timings;
    let stepStart = Date.now();
    const step = (name, message) => {
        log(message);
        stepStart = Date.now();
        return () => (timings[name] = Date.now() - stepStart);
    };
    let isWorktree = false;

    // mkdtemp made the folder, but git worktree add wants to create it.
    fs.rmSync(copyDir, { recursive: true, force: true });

    try {
        let done = step('copyMs', `Copying ${short(build.sha)} to ${copyDir}`);
        git(repoRoot, ['worktree', 'add', '--detach', copyDir, build.sha]);
        isWorktree = true;

        const copyHead = git(copyDir, ['rev-parse', 'HEAD']);
        if (copyHead != build.sha) {
            throw new Error(`the copy is at ${copyHead}, not ${build.sha}`);
        }

        if (build.patch) {
            const patchCopy = path.join(copyDir, '.rooster-planted.patch');

            fs.writeFileSync(patchCopy, build.patch.text);
            try {
                git(copyDir, ['apply', '--whitespace=nowarn', patchCopy]);
            } catch (error) {
                throw new Error(`the patch doesn't apply to ${short(build.sha)}: ${error.message}`);
            } finally {
                fs.rmSync(patchCopy, { force: true });
            }
        }
        const statusBefore = git(copyDir, ['status', '--porcelain', '--untracked-files=no']);
        done();

        done = step('installMs', 'Installing with its yarn.lock');
        // One install at a time across rooster processes: parallel yarn installs share a cache.
        const unlockInstall = await lock(path.join(cacheRoot(), 'yarn-install.lock'), log);
        const lockFile = path.join(copyDir, 'yarn.lock');
        const lockText = fs.readFileSync(lockFile, 'utf8');
        const usesPublicRegistry = PUBLIC_REGISTRY.test(lockText);
        const registry = process.env.ROOSTER_NPM_REGISTRY || readNpmrcRegistry(repoRoot);
        let installCode;

        // Lockfiles from before #3442 resolve from the public npm registry. Point the copy's
        // lockfile at the registry this checkout uses (its .npmrc, or ROOSTER_NPM_REGISTRY) for
        // the install only. The lockfile's hashes still pin every package, and yarn.lock is
        // restored before the build is checked.
        if (usesPublicRegistry && registry && !PUBLIC_REGISTRY.test(registry)) {
            fs.writeFileSync(
                lockFile,
                lockText.replace(
                    new RegExp(PUBLIC_REGISTRY.source, 'g'),
                    registry.endsWith('/') ? registry : registry + '/'
                )
            );
            build.installedThrough = process.env.ROOSTER_NPM_REGISTRY
                ? 'ROOSTER_NPM_REGISTRY'
                : '.npmrc registry';
            log(
                `Its yarn.lock uses the public npm registry; installing through the ${build.installedThrough}`
            );
        }

        try {
            const [command, args, shell] = yarnCommand(INSTALL_ARGS);
            installCode = await runLogged(command, args, copyDir, logFile, shell);
        } finally {
            unlockInstall();
            if (build.installedThrough) {
                git(copyDir, ['checkout', '--', 'yarn.lock']);
            }
        }
        if (installCode !== 0) {
            throw new Error(
                `yarn install failed (exit ${installCode}); see ${logFile}${
                    usesPublicRegistry && !build.installedThrough
                        ? '. Its yarn.lock uses the public npm registry; if your network blocks it, set ROOSTER_NPM_REGISTRY to an npm registry you can reach'
                        : ''
                }`
            );
        }
        done();

        done = step('buildMs', 'Building the demo');
        const buildArgs = ['--max-old-space-size=4096', '-e', BUILD_SCRIPT];
        const buildCode = await runLogged(process.execPath, buildArgs, copyDir, logFile, false);
        if (buildCode !== 0) {
            throw new Error(`the demo build failed (exit ${buildCode}); see ${logFile}`);
        }
        done();

        const statusAfter = git(copyDir, ['status', '--porcelain', '--untracked-files=no']);
        if (statusAfter != statusBefore) {
            throw new Error(
                `install or build changed tracked files: ${statusAfter.split('\n')[0]}`
            );
        }

        const files = hashFiles(copyDir);
        if (!files['index.html'] || !files[BUNDLE_FILE]) {
            throw new Error(`the build did not produce index.html and ${BUNDLE_FILE}`);
        }

        done = step('cacheMs', `Saving the build to ${build.dir}`);
        const staging = `${build.dir}.tmp-${process.pid}`;
        fs.rmSync(staging, { recursive: true, force: true });
        Object.keys(files).forEach(name => {
            fs.mkdirSync(path.dirname(path.join(staging, name)), { recursive: true });
            fs.copyFileSync(path.join(copyDir, name), path.join(staging, name));
        });
        writeJson(path.join(staging, 'build.json'), {
            builderVersion: BUILDER_VERSION,
            sha: build.sha,
            patchSha256: build.patch ? build.patch.sha256 : null,
            patchFile: build.patch ? build.patch.file : null,
            installedThrough: build.installedThrough || null,
            files,
            builtAt: new Date().toISOString(),
            node: process.version,
        });
        fs.rmSync(build.dir, { recursive: true, force: true, maxRetries: 3 });
        fs.renameSync(staging, build.dir);
        build.files = files;
        done();
    } finally {
        if (keepCopy) {
            log(`Kept the disposable copy in ${copyDir}`);
        } else {
            removeCopy(repoRoot, copyDir, isWorktree, log);
        }
    }
}

/**
 * The npm registry in this checkout's .npmrc, if it names one.
 */
function readNpmrcRegistry(repoRoot) {
    try {
        const match = fs
            .readFileSync(path.join(repoRoot, '.npmrc'), 'utf8')
            .match(/^\s*registry\s*=\s*(\S+)/m);
        return match ? match[1] : null;
    } catch {
        return null;
    }
}

/**
 * Remove a disposable copy and its worktree registration.
 */
function removeCopy(repoRoot, dir, isWorktree, log) {
    if (!fs.existsSync(dir)) {
        return;
    }

    try {
        // Node deletes long node_modules paths more reliably than git does on Windows.
        fs.readdirSync(dir)
            .filter(entry => entry != '.git')
            .forEach(entry =>
                fs.rmSync(path.join(dir, entry), { recursive: true, force: true, maxRetries: 3 })
            );

        if (isWorktree) {
            git(repoRoot, ['worktree', 'remove', '--force', dir]);
        }
    } catch (error) {
        log(`Couldn't fully remove ${dir}: ${error.message}`);
    }
}

/**
 * sha256 of every file the demo server can serve: index.html and scripts/, without source maps.
 */
function hashFiles(dir) {
    const files = {};
    const add = relativePath => {
        const data = fs.readFileSync(path.join(dir, relativePath));
        files[relativePath] = { sha256: sha256(data), bytes: data.length };
    };
    const walk = relativeDir =>
        fs.readdirSync(path.join(dir, relativeDir), { withFileTypes: true }).forEach(entry => {
            const relativePath = `${relativeDir}/${entry.name}`;

            if (entry.isDirectory()) {
                walk(relativePath);
            } else if (!entry.name.endsWith('.map')) {
                add(relativePath);
            }
        });

    if (fs.existsSync(path.join(dir, 'index.html'))) {
        add('index.html');
    }
    if (fs.existsSync(path.join(dir, 'scripts'))) {
        walk('scripts');
    }

    return files;
}

/**
 * List cached builds, for `rooster builds`.
 */
function listBuilds() {
    const root = cacheRoot();

    if (!fs.existsSync(root)) {
        return [];
    }

    return fs
        .readdirSync(root, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && !entry.name.includes('.tmp-'))
        .map(entry => {
            const dir = path.join(root, entry.name);
            let manifest = {};

            try {
                manifest = readJson(path.join(dir, 'build.json'));
            } catch {}

            const bytes = Object.values(manifest.files || {}).reduce(
                (sum, file) => sum + file.bytes,
                0
            );

            return {
                key: entry.name,
                dir,
                sha: manifest.sha || null,
                patchFile: manifest.patchFile || null,
                builtAt: manifest.builtAt || null,
                bytes,
            };
        });
}

function clearBuilds(log) {
    listBuilds().forEach(build => {
        if (fs.existsSync(build.dir + '.lock')) {
            log(`Skipping ${build.key}: another rooster process is using it.`);
        } else {
            fs.rmSync(build.dir, { recursive: true, force: true, maxRetries: 3 });
            log(`Removed ${build.key}`);
        }
    });
}

/**
 * A lock file, so two rooster processes don't build the same commit at once.
 */
async function lock(lockFile, log) {
    fs.mkdirSync(path.dirname(lockFile), { recursive: true });
    let waitingSince = null;

    for (;;) {
        try {
            fs.writeFileSync(lockFile, String(process.pid), { flag: 'wx' });
            if (waitingSince) {
                log(
                    `It's this process's turn now, after waiting ${Math.round(
                        (Date.now() - waitingSince) / 1000
                    )}s for ${path.basename(lockFile)}`
                );
            }
            return () => fs.rmSync(lockFile, { force: true });
        } catch (error) {
            if (error.code != 'EEXIST') {
                throw error;
            }
        }

        let isStale = false;

        try {
            const owner = Number(fs.readFileSync(lockFile, 'utf8'));
            const age = Date.now() - fs.statSync(lockFile).mtimeMs;
            isStale = age > LOCK_STALE_MS || !isProcessAlive(owner);
        } catch {
            continue;
        }

        if (isStale) {
            fs.rmSync(lockFile, { force: true });
        } else {
            if (!waitingSince) {
                log(
                    `Waiting for another rooster process to finish with ${path.basename(lockFile)}`
                );
                waitingSince = Date.now();
            }
            await sleep(1000);
        }
    }
}

function isProcessAlive(pid) {
    if (!pid) {
        return false;
    }

    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error.code == 'EPERM';
    }
}

function yarnCommand(args) {
    // `yarn rooster` sets npm_execpath to yarn's own script, which runs without a shell.
    const yarnScript = process.env.npm_execpath;

    return yarnScript && /yarn/i.test(path.basename(yarnScript))
        ? [process.execPath, [yarnScript, ...args], false]
        : ['yarn', args, process.platform == 'win32'];
}

function runLogged(command, args, cwd, logFile, shell) {
    return new Promise(resolve => {
        fs.mkdirSync(path.dirname(logFile), { recursive: true });
        fs.appendFileSync(logFile, `\n> ${path.basename(command)} ${args[0]} (in ${cwd})\n`);
        const output = fs.openSync(logFile, 'a');
        let settled = false;
        const finish = code => {
            if (!settled) {
                settled = true;
                fs.closeSync(output);
                resolve(code);
            }
        };
        const child = spawn(command, args, {
            cwd,
            shell,
            stdio: ['ignore', output, output],
            windowsHide: true,
        });

        child.on('error', error => {
            fs.appendFileSync(logFile, `${error.message}\n`);
            finish(-1);
        });
        child.on('close', code => finish(code === null ? -1 : code));
    });
}

module.exports = {
    BUNDLE_FILE,
    ensureBuild,
    describeBuild,
    hashFiles,
    listBuilds,
    clearBuilds,
    isProcessAlive,
};
