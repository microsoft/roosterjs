'use strict';

// playwright-core is an optional dependency because it needs Node 20, and yarn 1 skips optional
// packages whose engines don't match. Check before loading anything that needs it.
const MIN_NODE_MAJOR = 20;
const setupProblem = getSetupProblem();

if (setupProblem) {
    console.error(setupProblem);
    process.exit(2);
}

const fs = require('fs');
const os = require('os');
const path = require('path');
const { git, prepareBuild, removeBuild } = require('./build');
const { runCase } = require('./runCase');

const HARNESS_VERSION = '0.1.0';
const repoRoot = path.resolve(__dirname, '..', '..');
const OUTCOME_CODES = { verified: 0, 'not fixed': 1, inconclusive: 2 };

const USAGE = `Usage:
  yarn rooster verify <case> --base <sha> --candidate <sha> [--out <dir>] [options]
  yarn rooster run <case> --sha <sha> [--out <dir>] [options]

Options:
  --out <dir>                    New or empty folder for the results (default: a new folder in .personal/rooster/)
  --browser msedge|chrome        Installed browser to drive (default: msedge)
  --mode browser|synthetic-event How to paste (default: browser, the only mode that proves the user path)
  --headed                       Show the browser window
  --keep-copies                  Keep the disposable copies after the run
  --inject-wrong-build           Self-test for verify: serve the candidate's build for the base run

run exits 0 (pass), 1 (fail), or 2 (blocked).
verify exits 0 (verified), 1 (not fixed), or 2 (inconclusive).`;

class UsageError extends Error {}

function parseArgs(argv) {
    const [command, caseId, ...rest] = argv;
    const options = {
        command,
        caseId,
        browser: 'msedge',
        mode: 'browser',
        headed: false,
        keepCopies: false,
        injectWrongBuild: false,
    };
    const valueFlags = { '--base': 'base', '--candidate': 'candidate', '--sha': 'sha' };
    Object.assign(valueFlags, { '--out': 'out', '--browser': 'browser', '--mode': 'mode' });
    const switches = { '--headed': 'headed', '--keep-copies': 'keepCopies' };
    switches['--inject-wrong-build'] = 'injectWrongBuild';

    for (let i = 0; i < rest.length; i++) {
        const arg = rest[i];

        if (valueFlags[arg]) {
            const value = rest[++i];
            if (!value || value.startsWith('--')) {
                throw new UsageError(`${arg} needs a value.`);
            }
            options[valueFlags[arg]] = value;
        } else if (switches[arg]) {
            options[switches[arg]] = true;
        } else {
            throw new UsageError(`Unknown argument: ${arg}`);
        }
    }

    const shas = command == 'verify' ? ['base', 'candidate'] : ['sha'];
    const caseFile = path.join(__dirname, 'cases', caseId || '', 'case.js');
    options.out = options.out || getDefaultOutDir(command, caseId);

    if (command != 'verify' && command != 'run') {
        throw new UsageError('Choose a command: verify or run.');
    } else if (!/^[a-z0-9-]+$/.test(caseId || '') || !fs.existsSync(caseFile)) {
        throw new UsageError(`Unknown case: ${caseId}. Cases live in tools/rooster/cases/.`);
    } else if (shas.some(key => !/^[0-9a-f]{7,40}$/i.test(options[key] || ''))) {
        throw new UsageError(`Give ${shas.map(key => `--${key}`).join(' and ')} as commit SHAs.`);
    } else if (
        fs.existsSync(options.out) &&
        (!fs.statSync(options.out).isDirectory() || fs.readdirSync(options.out).length)
    ) {
        throw new UsageError(
            `${options.out} isn't an empty folder. Use a fresh folder for each run.`
        );
    } else if (options.browser != 'msedge' && options.browser != 'chrome') {
        throw new UsageError('--browser must be msedge or chrome.');
    } else if (options.mode != 'browser' && options.mode != 'synthetic-event') {
        throw new UsageError('--mode must be browser or synthetic-event.');
    } else if (options.injectWrongBuild && command != 'verify') {
        throw new UsageError('--inject-wrong-build only works with verify.');
    }

    return options;
}

async function main(argv) {
    let options;

    try {
        options = parseArgs(argv);
    } catch (error) {
        if (error instanceof UsageError) {
            console.error(`${error.message}\n\n${USAGE}`);
            return 2;
        }
        throw error;
    }

    const started = Date.now();
    const out = path.resolve(options.out);
    fs.mkdirSync(out, { recursive: true });
    const logFile = path.join(out, 'rooster.log');
    const log = message => {
        const line = `[${new Date().toISOString()}] ${message}`;
        console.log(line);
        fs.appendFileSync(logFile, line + '\n');
    };

    const caseDir = path.join(__dirname, 'cases', options.caseId);
    const caseDef = require(path.join(caseDir, 'case.js'));
    const harness = getHarnessInfo();
    const roles =
        options.command == 'verify'
            ? [
                  ['base', options.base],
                  ['candidate', options.candidate],
              ]
            : [['run', options.sha]];
    const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rooster-'));
    const builds = {};
    const results = {};
    const timings = {};
    const cleanUp = () => {
        Object.values(builds).forEach(build => removeBuild(repoRoot, build, log));
        fs.rmSync(workRoot, { recursive: true, force: true, maxRetries: 3 });
    };
    const onInterrupt = () => {
        log('Interrupted; removing disposable copies.');
        cleanUp();
        process.exit(2);
    };

    process.once('SIGINT', onInterrupt);
    log(`rooster ${HARNESS_VERSION} ${options.command} ${caseDef.id}; results in ${out}`);

    try {
        for (const [role, sha] of roles) {
            log(`${role}: preparing ${sha}`);
            builds[role] = await prepareBuild({
                repoRoot,
                sha,
                workRoot,
                logFile: path.join(out, `${role}-build.log`),
                log: message => log(`${role}: ${message}`),
            });
            timings[`${role}Build`] = builds[role].timings;
            log(
                builds[role].ok
                    ? `${role}: built in ${seconds(builds[role].timings.totalMs)}`
                    : `${role}: couldn't build: ${builds[role].error}`
            );
        }

        for (const [role] of roles) {
            const isFaulty = options.injectWrongBuild && role == 'base';
            log(`${role}: running ${caseDef.id} (${options.mode} paste, ${options.browser})`);
            const runDir = options.command == 'verify' ? path.join(out, role) : out;
            await runCase({
                role,
                caseDef,
                caseDir,
                expectedBuild: builds[role],
                servedBuild: isFaulty ? builds.candidate : builds[role],
                knownBuilds: Object.values(builds),
                injectedFault: isFaulty ? "wrong-build: served the candidate's build" : null,
                outDir: runDir,
                mode: options.mode,
                channel: options.browser,
                headed: options.headed,
                harness,
                repoRoot,
            });
            results[role] = readResult(path.join(runDir, 'result.json'));
            timings[`${role}RunMs`] = results[role].elapsedMs;
            log(`${role}: ${results[role].verdict.toUpperCase()}: ${results[role].reason}`);
        }
    } finally {
        process.removeListener('SIGINT', onInterrupt);
        const cleanupStart = Date.now();

        if (options.keepCopies) {
            log(`Kept the disposable copies in ${workRoot}`);
        } else {
            log('Removing disposable copies');
            cleanUp();
        }
        timings.cleanupMs = Date.now() - cleanupStart;
    }

    timings.totalMs = Date.now() - started;

    if (options.command == 'run') {
        log(`Done in ${seconds(timings.totalMs)}. Result: ${path.join(out, 'result.json')}`);
        return results.run.exitCode;
    }

    const comparison = compare(caseDef, results.base, results.candidate);
    const summary = {
        schemaVersion: 1,
        harness,
        case: caseDef.id,
        outcome: comparison.outcome,
        reason: comparison.reason,
        injectedFault: options.injectWrongBuild ? 'wrong-build' : null,
        base: summarize(results.base, options.base, 'base/result.json'),
        candidate: summarize(results.candidate, options.candidate, 'candidate/result.json'),
        timings,
        finishedAt: new Date().toISOString(),
    };

    fs.writeFileSync(path.join(out, 'verify.json'), JSON.stringify(summary, null, 2) + '\n');
    log(`${caseDef.id}: ${comparison.outcome.toUpperCase()}. ${comparison.reason}`);
    log(`Done in ${seconds(timings.totalMs)}. Summary: ${path.join(out, 'verify.json')}`);

    return OUTCOME_CODES[comparison.outcome];
}

/**
 * verified: the base fails for the case's named reason and the candidate passes.
 * not fixed: the candidate fails. inconclusive: anything else, including any blocked run.
 */
function compare(caseDef, base, candidate) {
    const blocked = [
        ['base', base],
        ['candidate', candidate],
    ].filter(([, result]) => result.verdict == 'blocked');

    if (blocked.length) {
        return {
            outcome: 'inconclusive',
            reason: blocked
                .map(([role, result]) => `The ${role} couldn't run: ${result.reason}`)
                .join(' '),
        };
    } else if (base.mode != candidate.mode || base.fixture.sha256 != candidate.fixture.sha256) {
        return {
            outcome: 'inconclusive',
            reason: 'The two runs used different paste modes or fixtures.',
        };
    } else if (candidate.verdict == 'fail') {
        return { outcome: 'not fixed', reason: `The candidate fails: ${candidate.reason}` };
    } else if (base.verdict == 'pass') {
        return {
            outcome: 'inconclusive',
            reason: 'The base passes too, so this check cannot tell the two builds apart.',
        };
    } else if (base.reasonCode != caseDef.expectedBaseFailure) {
        return {
            outcome: 'inconclusive',
            reason: `The base failed for a different reason (${base.reasonCode}): ${base.reason}`,
        };
    }

    return {
        outcome: 'verified',
        reason: `The base fails as expected (${base.reason}) and the candidate passes.`,
    };
}

/**
 * Read a run's result back from disk. Missing or malformed output is never a pass.
 */
function readResult(file) {
    try {
        const result = JSON.parse(fs.readFileSync(file, 'utf8'));
        const isValid =
            result.schemaVersion === 1 &&
            ['pass', 'fail', 'blocked'].includes(result.verdict) &&
            typeof result.reason == 'string' &&
            result.exitCode === { pass: 0, fail: 1, blocked: 2 }[result.verdict];

        if (isValid) {
            return result;
        }
        throw new Error('it has no valid verdict');
    } catch (error) {
        return {
            verdict: 'blocked',
            reasonCode: 'missing-result',
            reason: `${file} is missing or malformed: ${error.message}`,
            exitCode: 2,
            fixture: {},
        };
    }
}

function summarize(result, input, file) {
    return {
        requested: input,
        sha: result.requestedBuild ? result.requestedBuild.sha : null,
        verdict: result.verdict,
        reasonCode: result.reasonCode,
        reason: result.reason,
        checks: result.checks || [],
        mode: result.mode || null,
        browser: result.browser || null,
        bundleSha256: result.observedBuild ? result.observedBuild.bundleSha256 : null,
        result: file,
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
        playwrightCore: JSON.parse(fs.readFileSync(playwrightPackage, 'utf8')).version,
        node: process.version,
    };
}

function seconds(ms) {
    return `${Math.round(ms / 1000)}s`;
}

// Results are local working files, so they go in .personal/, the repo's gitignored folder for them.
function getDefaultOutDir(command, caseId) {
    const now = new Date();
    const pad = value => String(value).padStart(2, '0');
    const date = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;

    return path.join(repoRoot, '.personal', 'rooster', `${date}-${time}-${command}-${caseId}`);
}

function getSetupProblem() {
    const nodeVersion = process.versions.node;

    if (Number(nodeVersion.split('.')[0]) < MIN_NODE_MAJOR) {
        return `rooster needs Node ${MIN_NODE_MAJOR} or later, but this is Node ${nodeVersion}. Switch to Node ${MIN_NODE_MAJOR}+, run yarn, and try again.`;
    }

    try {
        require.resolve('playwright-core');
    } catch (error) {
        if (error.code != 'MODULE_NOT_FOUND') {
            throw error;
        }

        return `rooster needs playwright-core, which isn't installed. It's an optional dependency that yarn skips on Node versions before ${MIN_NODE_MAJOR}. Run yarn with Node ${MIN_NODE_MAJOR} or later, then try again.`;
    }

    return null;
}

main(process.argv.slice(2)).then(
    code => process.exit(code),
    error => {
        console.error(error);
        process.exit(2);
    }
);
