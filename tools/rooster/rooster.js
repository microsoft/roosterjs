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
const path = require('path');
const common = require('./lib/common');
const { ensureBuild, listBuilds, clearBuilds } = require('./lib/builds');
const { loadCase, adHocCase, runCase, EXIT_CODES, RESULT_SCHEMA } = require('./lib/runCase');

const { repoRoot, UsageError, createLogger, seconds, short, writeJson } = common;
const casesRoot = path.join(__dirname, 'cases');
const OUTCOME_CODES = { verified: 0, 'not fixed': 1, inconclusive: 2 };

const USAGE = `Usage: yarn rooster <command> [options]

Explore in a session (one build, one browser, driven step by step):
  up --sha <sha> [--patch <file>] [--session <name>]   Build (or reuse) the commit and open the demo.
                                                      Stays running until down; start it as a
                                                      background command and wait for "ready", or
                                                      add --detach in a terminal
  doctor [--session <name>]                           Check the setup and the session
  paste <sample> [--checks <file>] [--out <dir>]      Paste a sample like a user and save what happened
  observe [--checks <file>] [--out <dir>]             Save what the editor shows now
  undo [--out <dir>]                                  Press Ctrl+Z and compare with before the paste
  key <key> [<key> ...] [--checks <file>]             Press keys in order (Control, t, Enter, Control+Z),
                                                      then save what the editor shows
  click --text <text> | --title <title> | --selector <css> [--nth <n>] [--checks <file>]
                                                      Click one element on the page, then save what the
                                                      editor shows
  screenshot [<file>] [--selector <css>] [--scale <n>]
                                                      Save a screenshot, or a crop around one element
                                                      in the editor, n times sharper
  down [--session <name> | --all]                     Close the session
  checks                                              List every kind of check and its fields

Check and compare (one command, fresh browser):
  run <case> --sha <sha> [--patch <file>]             Run a case on one build
  verify <case> --base <sha> --candidate <sha>        Prove a case fails on base and passes on candidate
  run|verify --sample <file> --checks <file> ...      The same for a sample and checks with no kept case
                                                      (verify: any check fails on base, unless the
                                                      checks file names expectedBaseFailures; [] means
                                                      every check passes on both)
  diff --base <sha> --candidate <sha> [--samples <dir>]
                                                      Paste every sample into both builds and report
                                                      every difference
  selftest [--sha <sha>] [--quick]                    Re-prove every case, the wrong-build check, and a
                                                      zero-difference diff, after a smoke test of the
                                                      documented first drive (--quick: only that, about
                                                      30 seconds with a cached build)
  build --sha <sha> [--patch <file>]                  Build (or check the cached build of) a commit
  builds [--clear]                                    List (or remove) cached demo builds

Options:
  --session <name>              Session to drive (default: the only one running)
  --out <dir>                   New or empty folder for results (default: a new folder in .personal/rooster/)
  --checks <file>               JSON list of checks to run (see tools/rooster/README.md), or
                                { "about": "...", "checks": [...], "expectedBaseFailures": ["<id>"] }
  --samples <dir>               Folder of samples for diff (default: tools/rooster/samples)
  --patch, --base-patch, --candidate-patch <file>
                                Apply a patch to the build's disposable copy (to plant a bug for a
                                self-test; it's never committed)
  --browser msedge|chrome       Installed browser to drive (default: msedge)
  --mode browser|synthetic-event
                                How to paste (default: browser, the only mode that proves the user path)
  --headed                      Show the browser window
  --detach                      up: start the session in the background and return when it's ready
  --idle-minutes <n>            Close an idle session after n minutes (default: 30)
  --keep-copies                 Keep the disposable copies of the commits
  --inject-wrong-build          Self-test for verify: serve the candidate's build for the base run

Exit codes: run, paste, and observe 0 pass, 1 fail, 2 blocked. verify 0 verified, 1 not fixed,
2 inconclusive. diff 0 no differences, 1 differences or broken house rules, 2 blocked.
Session commands and doctor 0 ok, 2 not.`;

const COMMANDS = {
    up: {
        values: ['sha', 'patch', 'session', 'browser', 'idle-minutes'],
        switches: ['headed', 'detach'],
    },
    doctor: { values: ['session'] },
    paste: { positional: 'sample', values: ['session', 'mode', 'out', 'checks'] },
    observe: { values: ['session', 'out', 'checks'] },
    undo: { values: ['session', 'out'] },
    key: { positional: 'keys', variadic: true, values: ['session', 'out', 'checks'] },
    click: { values: ['session', 'out', 'checks', 'text', 'title', 'selector', 'nth'] },
    screenshot: {
        positional: 'file',
        optionalPositional: true,
        values: ['session', 'selector', 'scale'],
    },
    down: { values: ['session'], switches: ['all'] },
    checks: {},
    run: {
        positional: 'case',
        optionalPositional: true,
        values: ['sha', 'patch', 'out', 'browser', 'mode', 'sample', 'checks'],
        switches: ['headed', 'keep-copies'],
    },
    verify: {
        positional: 'case',
        optionalPositional: true,
        values: [
            'base',
            'candidate',
            'base-patch',
            'candidate-patch',
            'out',
            'browser',
            'mode',
            'sample',
            'checks',
        ],
        switches: ['headed', 'keep-copies', 'inject-wrong-build'],
    },
    diff: {
        values: ['base', 'candidate', 'base-patch', 'candidate-patch', 'samples', 'out', 'browser'],
        switches: ['headed', 'keep-copies'],
    },
    selftest: { values: ['out', 'browser', 'sha'], switches: ['headed', 'quick'] },
    build: { values: ['sha', 'patch'], switches: ['keep-copies'] },
    builds: { switches: ['clear'] },
    __daemon: { positional: 'sessionFile' },
};

function parseArgs(argv) {
    const [command, ...rest] = argv;
    const spec = COMMANDS[command];

    if (!spec) {
        throw new UsageError(command ? `Unknown command: ${command}` : 'Choose a command.');
    }

    const options = { command, browser: 'msedge', mode: 'browser' };
    const camel = name => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());

    for (let i = 0; i < rest.length; i++) {
        const arg = rest[i];

        if (arg.startsWith('--')) {
            const name = arg.slice(2);

            if ((spec.switches || []).includes(name)) {
                options[camel(name)] = true;
            } else if ((spec.values || []).includes(name)) {
                const value = rest[++i];

                if (value === undefined || value.startsWith('--')) {
                    throw new UsageError(`${arg} needs a value.`);
                }
                options[camel(name)] = value;
            } else {
                throw new UsageError(`${command} doesn't take ${arg}.`);
            }
        } else if (spec.variadic) {
            // PowerShell can pass "Control,t" as one argument, so commas separate too.
            options[spec.positional] = (options[spec.positional] || []).concat(
                arg.split(',').filter(Boolean)
            );
        } else if (spec.positional && options[spec.positional] === undefined) {
            options[spec.positional] = arg;
        } else {
            throw new UsageError(`Unexpected argument: ${arg}`);
        }
    }

    if (spec.positional && !spec.optionalPositional && !options[spec.positional]) {
        throw new UsageError(
            spec.variadic
                ? `${command} needs at least one ${spec.positional.replace(/s$/, '')}.`
                : `${command} needs a ${spec.positional}.`
        );
    }
    if (command == 'click') {
        const targets = ['text', 'title', 'selector'].filter(key => options[key] !== undefined);

        if (targets.length != 1) {
            throw new UsageError('click needs exactly one of --text, --title, or --selector.');
        }
        if (options.nth !== undefined) {
            options.nth = Number(options.nth);

            if (!Number.isInteger(options.nth) || options.nth < 0) {
                throw new UsageError('--nth is a whole number from 0.');
            }
        }
    }
    if (!['msedge', 'chrome'].includes(options.browser)) {
        throw new UsageError('--browser must be msedge or chrome.');
    }
    if (!['browser', 'synthetic-event'].includes(options.mode)) {
        throw new UsageError('--mode must be browser or synthetic-event.');
    }

    const required = {
        up: ['sha'],
        run: ['sha'],
        build: ['sha'],
        verify: ['base', 'candidate'],
        diff: ['base', 'candidate'],
    }[command];

    (required || []).forEach(key => {
        if (!/^[0-9a-f]{7,40}$/i.test(options[key] || '')) {
            throw new UsageError(`Give --${key} as a commit SHA.`);
        }
    });
    ['patch', 'basePatch', 'candidatePatch', 'checks', 'sample'].forEach(key => {
        if (options[key] && !fs.existsSync(options[key])) {
            throw new UsageError(`${options[key]} doesn't exist.`);
        }
    });

    if (['run', 'verify'].includes(command)) {
        if (!options.case == !options.sample) {
            throw new UsageError(
                `${command} needs a case, or --sample <file> and --checks <file>, but not both.`
            );
        } else if (!options.sample != !options.checks) {
            throw new UsageError(
                '--sample and --checks go together: the sample to paste and the checks to run.'
            );
        }
    }

    if (options.sample && ['run', 'verify'].includes(command)) {
        // An ad hoc case lives next to its sample, so runCase finds the sample the same way.
        // paste's sample is a session input, not a case.
        options.sample = path.resolve(options.sample);
        options.caseDir = path.dirname(options.sample);
        options.adHocCase = adHocCase(options.sample, options.checks);
    }

    if (options.case) {
        options.caseDir = path.join(casesRoot, options.case);

        if (
            !/^[a-z0-9-]+$/.test(options.case) ||
            !fs.existsSync(path.join(options.caseDir, 'case.js'))
        ) {
            throw new UsageError(
                `Unknown case: ${options.case}. Cases live in tools/rooster/cases/.`
            );
        }
    }

    if (['run', 'verify', 'diff', 'selftest'].includes(command)) {
        const name =
            options.case ||
            (options.sample && path.basename(options.sample, path.extname(options.sample)));
        options.out = path.resolve(options.out || common.defaultOutDir(command, name));
        common.assertFreshDir(options.out);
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

    try {
        switch (options.command) {
            case 'run':
            case 'verify':
                return await runOrVerify(options);
            case 'diff':
                return await require('./lib/diff').runDiff(options);
            case 'selftest':
                return await require('./lib/selftest').runSelftest(options, { runOrVerify });
            case 'build':
                return await buildOne(options);
            case 'checks':
                console.log(require('./lib/checks').FIELDS);
                return 0;
            case 'builds':
                return listOrClearBuilds(options);
            default:
                return await require('./lib/session').runSessionCommand(options);
        }
    } catch (error) {
        if (error instanceof UsageError) {
            console.error(error.message);
            return 2;
        }
        throw error;
    }
}

/**
 * run: one case on one build. verify: the case on the base and the candidate, then compare.
 */
async function runOrVerify(options) {
    const started = Date.now();
    const out = options.out;
    fs.mkdirSync(out, { recursive: true });
    const log = options.log || createLogger(path.join(out, 'rooster.log'));
    const caseDef = options.adHocCase || loadCase(options.caseDir);
    const harness = common.getHarnessInfo();
    const roles =
        options.command == 'verify'
            ? [
                  ['base', options.base, options.basePatch],
                  ['candidate', options.candidate, options.candidatePatch],
              ]
            : [['run', options.sha, options.patch]];
    const builds = {};
    const results = {};
    const timings = {};

    log(`rooster ${common.HARNESS_VERSION} ${options.command} ${caseDef.id}; results in ${out}`);

    for (const [role, sha, patchFile] of roles) {
        log(`${role}: preparing ${sha}${patchFile ? ` + ${path.basename(patchFile)}` : ''}`);
        builds[role] = await ensureBuild({
            repoRoot,
            sha,
            patchFile,
            keepCopy: options.keepCopies,
            logFile: path.join(out, `${role}-build.log`),
            log: message => log(`${role}: ${message}`),
        });
        timings[`${role}Build`] = builds[role].timings;
        log(
            builds[role].ok
                ? `${role}: ready in ${seconds(builds[role].timings.totalMs)}`
                : `${role}: couldn't build: ${builds[role].error}`
        );
    }

    for (const [role] of roles) {
        const isFaulty = options.injectWrongBuild && role == 'base';
        const runDir = options.command == 'verify' ? path.join(out, role) : out;

        log(`${role}: running ${caseDef.id} (${options.mode} paste, ${options.browser})`);
        await runCase({
            role,
            caseDef,
            caseDir: options.caseDir,
            build: builds[role],
            servedBuild: isFaulty ? builds.candidate : builds[role],
            knownBuilds: Object.values(builds),
            injectedFault: isFaulty ? "wrong-build: served the candidate's build" : null,
            outDir: runDir,
            mode: options.mode,
            channel: options.browser,
            headed: options.headed,
            harness,
        });
        results[role] = readResult(path.join(runDir, 'result.json'));
        timings[`${role}RunMs`] = results[role].elapsedMs;
        log(`${role}: ${results[role].verdict.toUpperCase()}: ${results[role].reason}`);
    }

    timings.totalMs = Date.now() - started;

    if (options.command == 'run') {
        log(`Done in ${seconds(timings.totalMs)}. Result: ${path.join(out, 'result.json')}`);
        return results.run.exitCode;
    }

    const comparison = compareRuns(caseDef, results.base, results.candidate);
    const summary = {
        schemaVersion: RESULT_SCHEMA,
        harness,
        case: caseDef.id,
        calibrates: caseDef.calibrates || null,
        adHoc: caseDef.adHoc || null,
        outcome: comparison.outcome,
        reason: comparison.reason,
        injectedFault: options.injectWrongBuild ? 'wrong-build' : null,
        base: summarize(results.base, options.base, 'base/result.json'),
        candidate: summarize(results.candidate, options.candidate, 'candidate/result.json'),
        timings,
        finishedAt: new Date().toISOString(),
    };

    writeJson(path.join(out, 'verify.json'), summary);
    log(`${caseDef.id}: ${comparison.outcome.toUpperCase()}. ${comparison.reason}`);
    log(`Done in ${seconds(timings.totalMs)}. Summary: ${path.join(out, 'verify.json')}`);

    return OUTCOME_CODES[comparison.outcome];
}

/**
 * verified: the base fails exactly the case's expectedBaseFailures (for an ad hoc case without
 * them, at least one check) and the candidate passes. With an empty expectedBaseFailures, the case
 * is a control: verified when both builds pass.
 * not fixed: the candidate fails. inconclusive: anything else, including any blocked run.
 */
function compareRuns(caseDef, base, candidate) {
    const blocked = [
        ['base', base],
        ['candidate', candidate],
    ].filter(([, result]) => result.verdict == 'blocked');
    const expected = caseDef.expectedBaseFailures;
    const isControl = Array.isArray(expected) && expected.length == 0;

    if (blocked.length) {
        return {
            outcome: 'inconclusive',
            reason: blocked
                .map(([role, result]) => `The ${role} couldn't run: ${result.reason}`)
                .join(' '),
        };
    } else if (base.mode != candidate.mode || base.sample.sha256 != candidate.sample.sha256) {
        return {
            outcome: 'inconclusive',
            reason: 'The two runs used different paste modes or samples.',
        };
    } else if (candidate.verdict == 'fail') {
        return { outcome: 'not fixed', reason: `The candidate fails: ${candidate.reason}` };
    } else if (isControl) {
        return base.verdict == 'pass'
            ? {
                  outcome: 'verified',
                  reason:
                      'Both builds pass, as this control expects (its expectedBaseFailures is empty).',
              }
            : {
                  outcome: 'inconclusive',
                  reason: `This control expects both builds to pass, but the base fails: ${base.reason}`,
              };
    } else if (base.verdict == 'pass') {
        return {
            outcome: 'inconclusive',
            reason:
                'The base passes too, so this check cannot tell the two builds apart. If it should pass on both, make it a control with "expectedBaseFailures": [].',
        };
    }

    const failing = base.checks.filter(check => check.passed === false).map(check => check.id);

    if (!expected && caseDef.adHoc) {
        return {
            outcome: 'verified',
            reason: `The base fails ${failing.join(', ')} (${
                base.reason
            }) and the candidate passes. No expectedBaseFailures were named, so any failing check counted.`,
        };
    } else if (failing.sort().join() != [...(expected || [])].sort().join()) {
        return {
            outcome: 'inconclusive',
            reason: `The base failed ${failing.join(', ')}, but the case expects ${(
                expected || []
            ).join(', ')} to fail: ${base.reason}`,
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
            result.schemaVersion === RESULT_SCHEMA &&
            ['pass', 'fail', 'blocked'].includes(result.verdict) &&
            typeof result.reason == 'string' &&
            Array.isArray(result.checks) &&
            result.exitCode === EXIT_CODES[result.verdict];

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
            checks: [],
            sample: {},
        };
    }
}

function summarize(result, input, file) {
    return {
        requested: input,
        sha: result.requestedBuild ? result.requestedBuild.sha : null,
        patch: result.requestedBuild ? result.requestedBuild.patch : null,
        verdict: result.verdict,
        reasonCode: result.reasonCode,
        reason: result.reason,
        checks: (result.checks || []).map(check => ({
            id: check.id,
            kind: check.kind,
            passed: check.passed,
            summary: check.summary,
        })),
        mode: result.mode || null,
        browser: result.browser || null,
        bundleSha256: result.observedBuild ? result.observedBuild.bundleSha256 : null,
        result: file,
    };
}

/**
 * Build (or check the cached build of) one commit, so later commands start right away.
 */
async function buildOne(options) {
    const log = createLogger(null);
    const build = await ensureBuild({
        repoRoot,
        sha: options.sha,
        patchFile: options.patch,
        keepCopy: options.keepCopies,
        logFile: path.join(
            common.personalRoot,
            'builds',
            `${common.timestamp()}-${options.sha}.log`
        ),
        log,
    });

    log(build.ok ? `Ready: ${build.dir}` : `Couldn't build ${options.sha}: ${build.error}`);
    return build.ok ? 0 : 2;
}

function listOrClearBuilds(options) {
    const log = createLogger(null);

    if (options.clear) {
        clearBuilds(log);
        return 0;
    }

    const builds = listBuilds();

    if (!builds.length) {
        console.log('No cached builds.');
    }
    builds.forEach(build =>
        console.log(
            `${short(build.sha) || build.key}${
                build.patchFile ? ` + ${path.basename(build.patchFile)}` : ''
            }  ${(build.bytes / 1024 / 1024).toFixed(1)} MB  built ${build.builtAt || 'unknown'}  ${
                build.dir
            }`
        )
    );
    return 0;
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

        const nodeModules = require('path').join(__dirname, '..', '..', 'node_modules');

        return require('fs').existsSync(nodeModules)
            ? "rooster needs playwright-core, which isn't installed. It's an optional dependency, so an install that failed partway can skip it. Run yarn install --frozen-lockfile --ignore-scripts, then try again."
            : 'node_modules is missing, so nothing is installed in this checkout yet. Run yarn install --frozen-lockfile --ignore-scripts (or plain yarn), then try again.';
    }

    return null;
}

module.exports = { compareRuns, readResult, runOrVerify };

if (require.main === module) {
    main(process.argv.slice(2)).then(
        code => process.exit(code),
        error => {
            console.error(error);
            process.exit(2);
        }
    );
}
