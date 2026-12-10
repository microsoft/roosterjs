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
// Bump when the way installs are kept changes, so older kept installs aren't reused.
const INSTALL_VERSION = 1;
// Kept installs are a few hundred MB each, so only the most recently used stay.
const MAX_KEPT_INSTALLS = 4;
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

// Builds and kept installs live in .personal/rooster/, or with ROOSTER_BUILD_CACHE set, in that
// folder, which several checkouts can share: builds are keyed by commit and patch digest, every
// cached file is rehashed before use, and lock files keep two processes from making one build.
function sharedCache() {
    return process.env.ROOSTER_BUILD_CACHE ? path.resolve(process.env.ROOSTER_BUILD_CACHE) : null;
}

function cacheRoot() {
    return path.join(sharedCache() || personalRoot, 'builds');
}

function describeCache() {
    return sharedCache()
        ? `${sharedCache()} (ROOSTER_BUILD_CACHE, shared by every checkout that sets it)`
        : `${personalRoot} (set ROOSTER_BUILD_CACHE to share builds across checkouts)`;
}

/**
 * Get the demo build of a commit, optionally with a patch applied to the disposable copy (to try
 * a fix or plant a bug; the patch is never committed). Builds are cached in
 * .personal/rooster/builds/<key>, or ROOSTER_BUILD_CACHE/builds/<key>, and every cached file's
 * sha256 is checked before it's reused.
 * Returns { requestedSha, sha, patch, key, dir, files, ok, error, fromCache, warnings, timings }.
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
        warnings: [],
        timings: {},
    };

    try {
        build.sha = resolveCommit(repoRoot, sha);

        if (patchFile) {
            // Hash and apply the patch as UTF-8 with LF line endings and no byte order mark, so a
            // CRLF checkout or a file PowerShell wrote (with a byte order mark, or as UTF-16 from
            // Windows PowerShell's >) gives the same cache key and still applies.
            const bytes = fs.readFileSync(patchFile);
            const text = (bytes[0] == 0xff && bytes[1] == 0xfe
                ? bytes.toString('utf16le')
                : bytes.toString('utf8')
            )
                .replace(/^\uFEFF/, '')
                .replace(/\r\n/g, '\n');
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

        const unchanged = build.patch && unchangedByPatch(build);

        if (unchanged) {
            build.warnings.push(unchanged);
            log(`Warning: ${unchanged}`);
        }
    } catch (error) {
        build.error = firstLine(error);
    }

    build.timings.totalMs = Date.now() - started;
    return build;
}

/**
 * A patched build whose bundle is byte-identical to the same commit's build without the patch
 * runs exactly the same code, so the patch can't change what a user sees. Compares with the
 * unpatched build when it's cached; returns a warning, or null.
 */
function unchangedByPatch(build) {
    try {
        const plain = readJson(path.join(cacheRoot(), build.sha, 'build.json'));
        const plainBundle = plain.files && plain.files[BUNDLE_FILE];

        return plain.patchSha256 === null &&
            plainBundle &&
            plainBundle.sha256 == build.files[BUNDLE_FILE].sha256
            ? `${describeBuild(build)} has the same bundle as ${short(
                  build.sha
              )} without the patch (${BUNDLE_FILE} sha256 ${plainBundle.sha256.slice(
                  0,
                  12
              )}), so the patch changes nothing the demo runs.`
            : null;
    } catch {
        return null;
    }
}

/**
 * How every command names a build: the commit, plus the patch's file name and digest when there
 * is one, such as "cc69e7f + fix.patch (sha256 1a2b3c4d5e6f)". Takes a build, or anything with
 * { sha, patch: { file, sha256 } }.
 */
function describeBuild(build) {
    return build.patch
        ? `${short(build.sha)} + ${path.basename(
              build.patch.file
          )} (sha256 ${build.patch.sha256.slice(0, 12)})`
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
    let install = null;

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
            applyPatch(build, copyDir, log);
        }
        const statusBefore = git(copyDir, ['status', '--porcelain', '--untracked-files=no']);
        done();

        done = step('installMs', 'Installing with its yarn.lock');
        install = await prepareInstall(build, copyDir, { repoRoot, log, logFile });
        done();

        done = step('buildMs', 'Building the demo');
        const buildArgs = ['--max-old-space-size=4096', '-e', BUILD_SCRIPT];
        const buildCode = await runLogged(process.execPath, buildArgs, copyDir, logFile, false);
        if (buildCode !== 0) {
            throw new Error(`the demo build failed (exit ${buildCode}); see ${logFile}`);
        }
        done();

        // The next build with this lockfile can have node_modules now.
        install.release();
        install = null;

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
            install: build.install || null,
            files,
            builtAt: new Date().toISOString(),
            node: process.version,
        });
        fs.rmSync(build.dir, { recursive: true, force: true, maxRetries: 3 });
        fs.renameSync(staging, build.dir);
        build.files = files;
        done();
    } finally {
        if (install) {
            install.release();
        }
        if (keepCopy) {
            log(`Kept the disposable copy in ${copyDir}, without node_modules`);
        } else {
            // The build is ready now; the copy goes away while the caller carries on.
            track(removeCopy(repoRoot, copyDir, isWorktree, log));
        }
    }
}

/**
 * Apply the build's patch to the copy, and say so, with what it changes.
 */
function applyPatch(build, copyDir, log) {
    const patchCopy = path.join(copyDir, '.rooster-planted.patch');

    fs.writeFileSync(patchCopy, build.patch.text);
    try {
        git(copyDir, ['apply', '--whitespace=nowarn', patchCopy]);
    } catch (error) {
        throw new Error(`the patch doesn't apply to ${short(build.sha)}: ${error.message}`);
    } finally {
        fs.rmSync(patchCopy, { force: true });
    }

    // Porcelain lines are "XY path"; git() trims the first line's leading space.
    const changed = git(copyDir, ['status', '--porcelain', '--untracked-files=all'])
        .split('\n')
        .filter(Boolean)
        .map(line => line.replace(/^[ MADRCU?!]{1,2} +/, ''));

    log(
        `Applied ${path.basename(build.patch.file)} (sha256 ${build.patch.sha256.slice(
            0,
            12
        )}) to the copy: ${changed.length} ${
            changed.length == 1 ? 'file' : 'files'
        } changed (${changed.slice(0, 4).join(', ')}${changed.length > 4 ? ', …' : ''})`
    );
}

/**
 * node_modules for the copy. An install takes minutes and a patch rarely changes what's
 * installed, so each install is kept in .personal/rooster/installs/<key> and moved into the next
 * copy with the same key: the same yarn.lock, the same dependency lists in every package.json,
 * and the same Node major version. Moving it (rather than linking it) keeps every path inside the
 * copy, so the build is byte for byte what a fresh install gives. One build uses a kept install
 * at a time. Returns { release }, which moves node_modules back to be kept.
 */
async function prepareInstall(build, copyDir, { repoRoot, log, logFile }) {
    const workspaces = workspaceDirs(copyDir);
    const key = workspaces ? installKey(copyDir, workspaces) : null;
    const store = key ? path.join(installsRoot(), key) : null;
    const unlockStore = store ? await lock(store + '.lock', log) : () => {};
    let released = false;

    try {
        const kept = store && readKeptInstall(store);
        let reused = false;

        if (kept) {
            try {
                // Not complete while it's out: a crash mid-build leaves it unused, not half used.
                fs.rmSync(path.join(store, 'install.json'), { force: true });
                moveInstall(store, copyDir, kept.nested, 'in');
                relinkWorkspaces(copyDir, workspaces);
                reused = true;
                log(
                    `Reusing the install kept for this yarn.lock and these package.json dependencies (${key.slice(
                        0,
                        12
                    )}), so no yarn install`
                );
            } catch (error) {
                log(`Couldn't reuse the kept install, so installing: ${firstLine(error)}`);
                fs.rmSync(path.join(copyDir, 'node_modules'), { recursive: true, force: true });
            }
        }
        if (!reused) {
            await runInstall(build, copyDir, { repoRoot, log, logFile });
        }
        build.install = { key, reused };
    } catch (error) {
        unlockStore();
        throw error;
    }

    return {
        release() {
            if (released) {
                return;
            }
            released = true;

            try {
                if (store) {
                    const nested = workspaces.filter(dir =>
                        fs.existsSync(path.join(copyDir, dir, 'node_modules'))
                    );

                    // Whatever the build cached in node_modules isn't part of the install.
                    fs.rmSync(path.join(copyDir, 'node_modules', '.cache'), {
                        recursive: true,
                        force: true,
                    });
                    clearStore(store);
                    moveInstall(store, copyDir, nested, 'out');
                    writeJson(path.join(store, 'install.json'), {
                        key,
                        nested,
                        sha: build.sha,
                        node: process.version,
                        keptAt: new Date().toISOString(),
                    });
                    track(evictInstalls(key, log));
                }
            } catch (error) {
                log(`Couldn't keep the install for the next build: ${firstLine(error)}`);
            } finally {
                unlockStore();
            }
        },
    };
}

/**
 * yarn install in the copy, one at a time across rooster processes: parallel yarn installs share
 * a cache.
 */
async function runInstall(build, copyDir, { repoRoot, log, logFile }) {
    const unlockInstall = await lock(path.join(cacheRoot(), 'yarn-install.lock'), log);
    const lockFile = path.join(copyDir, 'yarn.lock');
    const lockText = fs.readFileSync(lockFile, 'utf8');
    const usesPublicRegistry = PUBLIC_REGISTRY.test(lockText);
    const registry = process.env.ROOSTER_NPM_REGISTRY || readNpmrcRegistry(repoRoot);
    let installCode;

    // Lockfiles from before #3442 resolve from the public npm registry. Point the copy's lockfile
    // at the registry this checkout uses (its .npmrc, or ROOSTER_NPM_REGISTRY) for the install
    // only. The lockfile's hashes still pin every package, and yarn.lock is restored before the
    // build is checked.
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
}

function installsRoot() {
    return path.join(sharedCache() || personalRoot, 'installs');
}

/**
 * The workspace folders the root package.json names, such as packages/roosterjs-content-model-dom,
 * or null when it uses a pattern this can't expand (then nothing is kept).
 */
function workspaceDirs(copyDir) {
    const manifest = readJson(path.join(copyDir, 'package.json'));
    const patterns = Array.isArray(manifest.workspaces)
        ? manifest.workspaces
        : (manifest.workspaces && manifest.workspaces.packages) || [];
    const dirs = [];

    for (const pattern of patterns) {
        const match = /^([^*?[\]{}]+)\/\*$/.exec(pattern);

        if (!match) {
            return null;
        }

        const parent = path.join(copyDir, match[1]);

        if (fs.existsSync(parent)) {
            fs.readdirSync(parent, { withFileTypes: true })
                .filter(
                    entry =>
                        entry.isDirectory() &&
                        fs.existsSync(path.join(parent, entry.name, 'package.json'))
                )
                .forEach(entry => dirs.push(`${match[1]}/${entry.name}`));
        }
    }

    return dirs.sort();
}

/**
 * What decides an install's node_modules: yarn.lock, the dependency lists of the root and every
 * workspace package.json, and Node's major version (yarn skips optional packages by engine).
 */
function installKey(copyDir, workspaces) {
    const fields = [
        'name',
        'dependencies',
        'devDependencies',
        'optionalDependencies',
        'peerDependencies',
        'bundledDependencies',
        'bundleDependencies',
        'resolutions',
        'workspaces',
    ];
    const manifests = ['.', ...workspaces].map(dir => {
        const manifest = readJson(path.join(copyDir, dir, 'package.json'));
        const kept = {};

        fields.forEach(field => {
            if (manifest[field] !== undefined) {
                kept[field] = manifest[field];
            }
        });
        return [dir, kept];
    });

    return sha256(
        JSON.stringify({
            installVersion: INSTALL_VERSION,
            node: process.versions.node.split('.')[0],
            platform: process.platform,
            arch: process.arch,
            yarnLock: sha256(fs.readFileSync(path.join(copyDir, 'yarn.lock'))),
            manifests,
        })
    ).slice(0, 32);
}

function readKeptInstall(store) {
    try {
        const kept = readJson(path.join(store, 'install.json'));
        const complete =
            fs.existsSync(path.join(store, 'node_modules')) &&
            kept.nested.every(dir =>
                fs.existsSync(path.join(store, 'workspaces', dir, 'node_modules'))
            );

        return complete ? kept : null;
    } catch {
        return null;
    }
}

/**
 * Move node_modules, and the workspaces' own node_modules, between a kept install and a copy:
 * 'in' from the store to the copy, 'out' back.
 */
function moveInstall(store, copyDir, nested, direction) {
    const pairs = [
        [path.join(store, 'node_modules'), path.join(copyDir, 'node_modules')],
        ...nested.map(dir => [
            path.join(store, 'workspaces', dir, 'node_modules'),
            path.join(copyDir, dir, 'node_modules'),
        ]),
    ];

    pairs.forEach(([kept, inCopy]) => {
        const [from, to] = direction == 'in' ? [kept, inCopy] : [inCopy, kept];

        fs.mkdirSync(path.dirname(to), { recursive: true });
        renameWithRetry(from, to);
    });
}

function clearStore(store) {
    fs.rmSync(path.join(store, 'install.json'), { force: true });
    fs.rmSync(path.join(store, 'node_modules'), { recursive: true, force: true, maxRetries: 3 });
    fs.rmSync(path.join(store, 'workspaces'), { recursive: true, force: true, maxRetries: 3 });
}

/**
 * yarn links each workspace package into node_modules by its absolute path, which is the copy
 * the install was made in. Point those links at this copy.
 */
function relinkWorkspaces(copyDir, workspaces) {
    workspaces.forEach(dir => {
        const name = readJson(path.join(copyDir, dir, 'package.json')).name;
        const link = name && path.join(copyDir, 'node_modules', ...name.split('/'));
        let isLink = false;

        try {
            isLink = !!link && fs.lstatSync(link).isSymbolicLink();
        } catch {}

        if (isLink) {
            const target = path.join(copyDir, dir);

            fs.unlinkSync(link);
            if (process.platform == 'win32') {
                fs.symlinkSync(target, link, 'junction');
            } else {
                fs.symlinkSync(path.relative(path.dirname(link), target), link, 'dir');
            }
        }
    });
}

function renameWithRetry(from, to) {
    for (let attempt = 0; ; attempt++) {
        try {
            fs.renameSync(from, to);
            return;
        } catch (error) {
            // A virus scanner can hold a file in a fresh node_modules for a moment.
            if (attempt >= 10 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) {
                throw error;
            }
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
        }
    }
}

/**
 * Keep the most recently used installs only; each is a few hundred MB.
 */
async function evictInstalls(keepKey, log) {
    const root = installsRoot();
    const kept = fs
        .readdirSync(root, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && entry.name != keepKey)
        .map(entry => {
            const dir = path.join(root, entry.name);
            let usedAt = 0;

            try {
                usedAt = fs.statSync(path.join(dir, 'install.json')).mtimeMs;
            } catch {}
            return { dir, usedAt };
        })
        .sort((a, b) => b.usedAt - a.usedAt);

    for (const { dir } of kept.slice(MAX_KEPT_INSTALLS - 1)) {
        // Skip an install another build is using.
        try {
            fs.writeFileSync(dir + '.lock', String(process.pid), { flag: 'wx' });
        } catch {
            continue;
        }

        try {
            await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 });
            log(`Removed a kept install that hadn't been used lately: ${path.basename(dir)}`);
        } finally {
            fs.rmSync(dir + '.lock', { force: true });
        }
    }
}

// Copies and old installs being removed in the background, so a build reports ready sooner.
const pendingCleanups = new Set();

function track(promise) {
    const tracked = promise.catch(() => {}).finally(() => pendingCleanups.delete(tracked));
    pendingCleanups.add(tracked);
}

/**
 * Wait until every background removal has finished. Commands call this before they exit.
 */
async function waitForCleanups() {
    while (pendingCleanups.size) {
        await Promise.all([...pendingCleanups]);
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
 * Remove a disposable copy and its worktree registration, in the background.
 */
async function removeCopy(repoRoot, dir, isWorktree, log) {
    if (!fs.existsSync(dir)) {
        return;
    }

    const started = Date.now();

    try {
        // Node deletes long node_modules paths more reliably than git does on Windows.
        for (const entry of fs.readdirSync(dir).filter(name => name != '.git')) {
            await fs.promises.rm(path.join(dir, entry), {
                recursive: true,
                force: true,
                maxRetries: 3,
            });
        }

        if (isWorktree) {
            git(repoRoot, ['worktree', 'remove', '--force', dir]);
        }
        log(`Removed the disposable copy in ${Math.round((Date.now() - started) / 1000)}s`);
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
                patch: manifest.patchFile
                    ? { file: manifest.patchFile, sha256: manifest.patchSha256 || '' }
                    : null,
                builtAt: manifest.builtAt || null,
                bytes,
            };
        });
}

/**
 * Remove every cached build and kept install that no rooster process is using.
 */
function clearBuilds(log) {
    const kept = fs.existsSync(installsRoot())
        ? fs
              .readdirSync(installsRoot(), { withFileTypes: true })
              .filter(entry => entry.isDirectory())
              .map(entry => ({
                  key: `install ${entry.name}`,
                  dir: path.join(installsRoot(), entry.name),
              }))
        : [];

    [...listBuilds(), ...kept].forEach(item => {
        if (fs.existsSync(item.dir + '.lock')) {
            log(`Skipping ${item.key}: another rooster process is using it.`);
        } else {
            fs.rmSync(item.dir, { recursive: true, force: true, maxRetries: 3 });
            log(`Removed ${item.key}`);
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
        const options = { cwd, stdio: ['ignore', output, output], windowsHide: true };
        // With a shell, pass one command line: Node deprecates passing args with shell: true
        // (DEP0190). Every argument here is a fixed word with no spaces or quotes.
        const child = shell
            ? spawn([command, ...args].join(' '), { ...options, shell: true })
            : spawn(command, args, options);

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
    describeCache,
    hashFiles,
    listBuilds,
    clearBuilds,
    waitForCleanups,
    isProcessAlive,
};
