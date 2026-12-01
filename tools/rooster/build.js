'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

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

/**
 * Make a disposable copy of a commit (git worktree), install it with its own yarn.lock, and build
 * its demo. Returns a build record with digests of every file the demo server will serve.
 */
async function prepareBuild({ repoRoot, sha, workRoot, logFile, log }) {
    const build = { requestedSha: sha, sha: null, ok: false, error: null, files: {}, timings: {} };
    const started = Date.now();
    let stepStart = started;
    const step = (name, message) => {
        log(message);
        build.timings[name] = 0;
        stepStart = Date.now();
        return () => (build.timings[name] = Date.now() - stepStart);
    };

    try {
        build.sha = git(repoRoot, ['rev-parse', '--verify', '--quiet', `${sha}^{commit}`]);
        build.dir = path.join(workRoot, build.sha.slice(0, 12));

        let done = step('copyMs', `Copying ${build.sha.slice(0, 7)} to ${build.dir}`);
        git(repoRoot, ['worktree', 'add', '--detach', build.dir, build.sha]);
        build.isWorktree = true;
        build.copyHead = git(build.dir, ['rev-parse', 'HEAD']);
        if (build.copyHead != build.sha) {
            throw new Error(`the copy is at ${build.copyHead}, not ${build.sha}`);
        }
        done();

        done = step('installMs', 'Installing with its yarn.lock');
        const [command, args, shell] = yarnCommand(INSTALL_ARGS);
        const installCode = await runLogged(command, args, build.dir, logFile, shell);
        if (installCode !== 0) {
            throw new Error(`yarn install failed (exit ${installCode}); see ${logFile}`);
        }
        done();

        done = step('buildMs', 'Building the demo');
        const buildArgs = ['--max-old-space-size=4096', '-e', BUILD_SCRIPT];
        const buildCode = await runLogged(process.execPath, buildArgs, build.dir, logFile, false);
        if (buildCode !== 0) {
            throw new Error(`the demo build failed (exit ${buildCode}); see ${logFile}`);
        }
        done();

        const changed = git(build.dir, ['status', '--porcelain', '--untracked-files=no']);
        if (changed) {
            throw new Error(`install or build changed tracked files: ${changed.split('\n')[0]}`);
        }

        build.files = hashFiles(build.dir);
        if (!build.files['index.html'] || !build.files['scripts/demo.js']) {
            throw new Error('the build did not produce index.html and scripts/demo.js');
        }
        build.ok = true;
    } catch (error) {
        build.error = error.message;
    }

    build.timings.totalMs = Date.now() - started;
    return build;
}

/**
 * Remove a disposable copy and its worktree registration. Synchronous, so it can run on Ctrl+C.
 */
function removeBuild(repoRoot, build, log) {
    if (!build || !build.dir || !fs.existsSync(build.dir)) {
        return;
    }

    try {
        // Node deletes long node_modules paths more reliably than git does on Windows.
        fs.readdirSync(build.dir)
            .filter(entry => entry != '.git')
            .forEach(entry =>
                fs.rmSync(path.join(build.dir, entry), {
                    recursive: true,
                    force: true,
                    maxRetries: 3,
                })
            );

        if (build.isWorktree) {
            git(repoRoot, ['worktree', 'remove', '--force', build.dir]);
        }
    } catch (error) {
        log(`Couldn't fully remove ${build.dir}: ${error.message}`);
    }
}

function hashFiles(dir) {
    const files = {};
    const add = relativePath => {
        const data = fs.readFileSync(path.join(dir, relativePath));
        files[relativePath] = {
            sha256: crypto.createHash('sha256').update(data).digest('hex'),
            bytes: data.length,
        };
    };
    const walk = relativeDir =>
        fs.readdirSync(path.join(dir, relativeDir), { withFileTypes: true }).forEach(entry => {
            const relativePath = `${relativeDir}/${entry.name}`;
            entry.isDirectory() ? walk(relativePath) : add(relativePath);
        });

    add('index.html');
    if (fs.existsSync(path.join(dir, 'scripts'))) {
        walk('scripts');
    }

    return files;
}

function git(cwd, args) {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });

    if (result.status !== 0) {
        throw new Error(`git ${args.join(' ')} failed: ${(result.stderr || '').trim()}`);
    }

    return result.stdout.trim();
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

module.exports = { prepareBuild, removeBuild, hashFiles, git };
