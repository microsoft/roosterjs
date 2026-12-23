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
const {
    BUNDLE_FILE,
    ensureBuild,
    describeBuild,
    cdnRoot,
    listBuilds,
    clearBuilds,
    waitForCleanups,
} = require('./lib/builds');
const { loadCase, adHocCase, runCase, EXIT_CODES, RESULT_SCHEMA } = require('./lib/runCase');
const { saveWhatTheDemoLoads } = require('./lib/demo');
const { summarizeCopies, describeFiles } = require('./lib/cdn');
const { loadSample } = require('./lib/samples');
const { basisLabel } = require('./lib/checks');
const { CLICK_SWITCHES, normalizeTarget } = require('./lib/steps');

const {
    repoRoot,
    UsageError,
    createLogger,
    seconds,
    short,
    writeJson,
    showTextChange,
    undoneChanges,
} = common;
const casesRoot = path.join(__dirname, 'cases');
const OUTCOME_CODES = { verified: 0, 'not fixed': 1, 'needs judgment': 2, inconclusive: 2 };

const USAGE = `Usage: yarn rooster <command> [options]

Explore in a session (one build, one browser, driven step by step):
  up --sha <sha> [--patch <file>] [--session <name>]   Build (or reuse) the commit and open the demo.
                                                      Stays running until down; start it as a
                                                      background command and wait for "ready", or
                                                      add --detach in a terminal
  doctor [--session <name>]                           Check the setup and the session
  paste <sample> [--checks <file>] [--out <dir>]      Paste a sample like a user and save what happened
  play <sample> [--checks <file>] [--out <dir>]       Play a sample: a clipboard is pasted, a scenario's
                                                      steps are taken like a user, then save what
                                                      happened
  observe [--checks <file>] [--out <dir>]             Save what the editor shows now
  undo [--out <dir>]                                  Press Ctrl+Z and compare with before the last
                                                      change (the paste, or a later step, click, or
                                                      key press that changed the editor without
                                                      pasting); it fails if the editor isn't back
  key <key> [<key> ...] [--checks <file>]             Press keys in order (Control, t, Enter, Control+Z),
                                                      then save what the editor shows
  click --text <text> | --title <title> | --label <label> | --selector <css> [--nth <n>]
        | --cell <row>,<cell> [--table <n>] [--at <x>,<y>] [--double | --triple | --right]
        [--with <keys>] [--hold <ms>] [--checks <file>]
                                                      Click one element on the page (--label: its
                                                      aria-label, like a ribbon button; --cell: a cell
                                                      of a table in the editor; --at: a point in px
                                                      from its top-left corner, negative from its
                                                      right or bottom edge; --with: keys to hold, like
                                                      Shift or ControlOrMeta; --hold: how long to hold
                                                      the button down), then save what the editor
                                                      shows
  hover <target, as for click> [--at <x>,<y>] [--checks <file>]
                                                      Move the mouse over one element and leave it
                                                      there, then save what the editor shows
  select <target, as for click> --option <text> [--checks <file>]
                                                      Choose the option that shows that text in a
                                                      <select>, then save what the editor shows
  file <file> [--checks <file>]                       Pick the file in the file picker the command
                                                      before opened, then save what the editor shows
  clipboard <sample> [--checks <file>]                Put a clipboard sample on the clipboard without
                                                      pasting it, for a later key ControlOrMeta+v
  screenshot [<file>] [--selector <css> [--padding <px>] [--page]] [--scale <n>]
                                                      Save a screenshot, or one element in the editor
                                                      (--page: anywhere on the page, like a dialog)
                                                      cropped to its box (plus padding), n times
                                                      sharper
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
                                                      Play every sample in both builds (paste each
                                                      clipboard, take each scenario's steps) and
                                                      report every difference
  mapcheck [--sha <sha>] [--patch <file>] [--area <name>] [--last-healthy <sha>|none]
                                                      Replay every feature map's scenarios and kept
                                                      checks on one build (default: origin/master), and
                                                      say where the map and the editor disagree
  selftest [--sha <sha>] [--quick]                    Re-prove every case, the wrong-build check, a
                                                      zero-difference diff, and a diff of planted undo
                                                      steps, after a smoke test of the documented first
                                                      drive (--quick: only that, about 3 minutes with a
                                                      cached build)
  build --sha <sha> [--patch <file>]                  Build (or check the cached build of) a commit, and
                                                      save what its page loads from the internet, so
                                                      later runs don't need it
  builds [--clear]                                    List (or remove) cached demo builds

Options:
  --session <name>              Session to drive (default: the only one running)
  --out <dir>                   New or empty folder for results (default: a new folder in .personal/rooster/)
  --checks <file>               JSON list of checks to run (see tools/rooster/README.md), or
                                { "about": "...", "checks": [...], "expectedBaseFailures": ["<id>"],
                                "failsOnPurpose": { "<id>": "<page section or issue>" } }; each
                                check can say its "basis": "report", "map", or "assumption"
  --samples <dir>               Folder of samples for diff (default: tools/rooster/samples)
  --area <name>                 mapcheck: replay only one area's runs, such as tables
  --last-healthy <sha>|none     mapcheck: the last commit on record where every map was healthy,
                                for the report (none: there isn't one); the nightly workflow gives it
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

Exit codes: run, paste, play, observe, undo, key, click, hover, select, file, and clipboard 0 pass,
1 fail, 2 blocked. verify 0 verified, 1 not fixed, 2 needs judgment (the candidate fails only
checks whose basis is assumption) or inconclusive. diff 0 no differences, 1 differences or broken
house rules, 2 blocked. mapcheck 0 healthy, 1 drift, newly passing, or a problem in the map, 2
blocked. up, screenshot, down, and doctor 0 ok, 2 not.`;

// The ways to name one element, as session command options (see TARGET_KINDS in steps.js).
const TARGET_OPTIONS = ['text', 'title', 'label', 'selector', 'nth', 'cell', 'table'];

const COMMANDS = {
    up: {
        values: ['sha', 'patch', 'session', 'browser', 'idle-minutes'],
        switches: ['headed', 'detach'],
    },
    doctor: { values: ['session'] },
    paste: { positional: 'sample', values: ['session', 'mode', 'out', 'checks'] },
    play: { positional: 'sample', values: ['session', 'mode', 'out', 'checks'] },
    observe: { values: ['session', 'out', 'checks'] },
    undo: { values: ['session', 'out'] },
    key: { positional: 'keys', variadic: true, values: ['session', 'out', 'checks'] },
    click: {
        values: ['session', 'out', 'checks', ...TARGET_OPTIONS, 'at', 'with', 'hold'],
        switches: Object.keys(CLICK_SWITCHES),
    },
    hover: { values: ['session', 'out', 'checks', ...TARGET_OPTIONS, 'at'] },
    select: { values: ['session', 'out', 'checks', ...TARGET_OPTIONS, 'option'] },
    file: { positional: 'file', values: ['session', 'out', 'checks'] },
    clipboard: { positional: 'sample', values: ['session', 'out', 'checks'] },
    screenshot: {
        positional: 'file',
        optionalPositional: true,
        values: ['session', 'selector', 'scale', 'padding'],
        switches: ['page'],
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
    mapcheck: {
        values: ['sha', 'patch', 'area', 'last-healthy', 'out', 'browser'],
        switches: ['headed', 'keep-copies'],
    },
    selftest: { values: ['out', 'browser', 'sha'], switches: ['headed', 'quick'] },
    build: { values: ['sha', 'patch', 'browser'], switches: ['keep-copies'] },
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
    if (['click', 'hover', 'select'].includes(command)) {
        const targets = ['text', 'title', 'label', 'selector', 'cell'].filter(
            key => options[key] !== undefined
        );
        const wholeNumber = name => {
            if (!/^\d+$/.test(options[name])) {
                throw new UsageError(`--${name} is a whole number from 0.`);
            }
            return Number(options[name]);
        };
        const clicks = Object.keys(CLICK_SWITCHES).filter(name => options[name]);

        if (targets.length != 1) {
            throw new UsageError(
                `${command} needs exactly one of --text, --title, --label, --selector, or --cell.`
            );
        } else if (options.cell !== undefined && !/^\d+,\d+$/.test(options.cell)) {
            throw new UsageError(
                "--cell is <row>,<cell>: the row's index in the table and the cell's index in that row, from 0."
            );
        } else if (
            options.cell !== undefined ? options.nth !== undefined : options.table !== undefined
        ) {
            throw new UsageError(
                '--nth goes with --text, --title, --label, or --selector; --table with --cell.'
            );
        } else if (options.at !== undefined && !/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(options.at)) {
            throw new UsageError(
                "--at is <x>,<y>: a point in px from the element's top-left corner, where a negative number counts from its right or bottom edge."
            );
        } else if (clicks.length > 1) {
            throw new UsageError(`Choose one of ${clicks.map(name => `--${name}`).join(', ')}.`);
        } else if (command == 'select' && options.option === undefined) {
            throw new UsageError("select needs --option <text>: the option's text.");
        }

        options.target = normalizeTarget(
            {
                [targets[0]]:
                    targets[0] == 'cell'
                        ? options.cell.split(',').map(Number)
                        : options[targets[0]],
                ...(options.nth !== undefined ? { nth: wholeNumber('nth') } : {}),
                ...(options.table !== undefined ? { table: wholeNumber('table') } : {}),
                ...(options.at !== undefined ? { at: options.at.split(',').map(Number) } : {}),
                ...(options.with !== undefined ? { with: options.with } : {}),
                ...(options.hold !== undefined ? { hold: Number(options.hold) } : {}),
            },
            command,
            {
                point: command != 'select',
                click: command == 'click' ? CLICK_SWITCHES[clicks[0]] || 'click' : null,
            }
        );
        options.click = CLICK_SWITCHES[clicks[0]];
    }
    if (command == 'file' && !(fs.existsSync(options.file) && fs.statSync(options.file).isFile())) {
        throw new UsageError(`${options.file} isn't a file.`);
    }
    if (!['msedge', 'chrome'].includes(options.browser)) {
        throw new UsageError('--browser must be msedge or chrome.');
    }
    if (!['browser', 'synthetic-event'].includes(options.mode)) {
        throw new UsageError('--mode must be browser or synthetic-event.');
    }
    if (command == 'mapcheck' && options.sha === undefined) {
        options.sha = masterHead();
    }
    if (
        options.lastHealthy !== undefined &&
        !/^([0-9a-f]{7,40}|none)$/i.test(options.lastHealthy)
    ) {
        throw new UsageError('Give --last-healthy as a commit SHA, or none.');
    }

    const required = {
        up: ['sha'],
        run: ['sha'],
        build: ['sha'],
        mapcheck: ['sha'],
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
        // A malformed sample or scenario fails now, not after a build.
        loadSample(options.sample, repoRoot);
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

    if (['run', 'verify', 'diff', 'selftest', 'mapcheck'].includes(command)) {
        const name =
            options.case ||
            options.area ||
            (options.sample && path.basename(options.sample, path.extname(options.sample)));
        options.out = path.resolve(options.out || common.defaultOutDir(command, name));
        common.assertFreshDir(options.out);
    }

    return options;
}

/**
 * mapcheck's build when --sha doesn't name one: the head of origin/master, as this clone last
 * fetched it.
 */
function masterHead() {
    try {
        return common.git(repoRoot, ['rev-parse', '--verify', '--quiet', 'origin/master^{commit}']);
    } catch {
        throw new UsageError(
            'mapcheck checks origin/master unless --sha names a commit, and this clone has no origin/master. Fetch it (git fetch origin master), or give --sha.'
        );
    }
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
            case 'mapcheck':
                return await require('./lib/mapcheck').runMapcheck(options);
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
    } finally {
        // Disposable copies are removed after their builds report ready; let that finish.
        await waitForCleanups();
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
    const warnings = [];

    log(
        `rooster ${common.HARNESS_VERSION} ${options.command} ${caseDef.id}; harness tree ${short(
            harness.tree
        )}; results in ${out}`
    );
    // A Word copy's warning or note doesn't stop the run; it says what to check.
    loadSample(path.join(options.caseDir, caseDef.sample), repoRoot).warnings.forEach(warning => {
        warnings.push(warning.text);
        log(`${warning.level == 'warning' ? 'Warning' : 'Note'}: ${warning.text}`);
    });

    try {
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
                    ? `${role}: ${describeBuild(builds[role])} ready in ${seconds(
                          builds[role].timings.totalMs
                      )}`
                    : `${role}: couldn't build: ${builds[role].error}`
            );
            warnings.push(...(builds[role].warnings || []).map(text => `${role}: ${text}`));
        }

        if (options.command == 'verify' && builds.base.ok && builds.candidate.ok) {
            const sameBundle = sameBundleWarning(builds.base, builds.candidate);

            if (sameBundle) {
                warnings.push(sameBundle);
                log(`Warning: ${sameBundle}`);
            }
        }

        for (const [role] of roles) {
            const isFaulty = options.injectWrongBuild && role == 'base';
            const runDir = options.command == 'verify' ? path.join(out, role) : out;

            log(`${role}: running ${caseDef.id} (${options.mode} mode, ${options.browser})`);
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
            logRun(log, role, results[role], role == 'base' ? caseDef.expectedBaseFailures : null);
            // What rooster could tell only after a step, such as who took a drag's drop.
            ((results[role].observed && results[role].observed.steps) || []).forEach(step =>
                (step.warnings || []).forEach(warning => {
                    warnings.push(`${role}: ${warning.text}`);
                    log(`${role}: Warning: ${warning.text}`);
                })
            );
        }
    } finally {
        // A new build reports ready before its disposable copy is gone; finish removing it.
        await waitForCleanups();
    }

    timings.totalMs = Date.now() - started;

    if (options.command == 'run') {
        log(`Done in ${seconds(timings.totalMs)}. Result: ${path.join(out, 'result.json')}`);
        return results.run.exitCode;
    }

    const comparison = compareRuns(caseDef, results.base, results.candidate);
    const baseBroken = brokenHouseRules(results.base);
    const uncovered = brokenHouseRules(results.candidate).filter(
        name =>
            !baseBroken.includes(name) &&
            !caseDef.checks.some(check => check.kind == RULE_CHECK_KINDS[name])
    );

    if (uncovered.length) {
        const text = `The candidate breaks a house rule the base keeps, and no check covers it: ${uncovered
            .map(name => HOUSE_RULE_NAMES[name])
            .join(
                ', '
            )}. It doesn't change the outcome; add an undo or noPageErrors check to make it count.`;
        warnings.push(text);
        log(`Warning: ${text}`);
    }

    // On one build, an undo step the editor makes on its own while text is typed passes the undo
    // check, so only the other build shows one coming or going.
    const undone = undoneChanges(results.base.houseRules, results.candidate.houseRules);

    if (undone) {
        const left =
            undone.base.change == undone.candidate.change &&
            showTextChange(undone.base.textAfter, undone.candidate.textAfter);
        const text = left
            ? `One Ctrl+Z took back ${undone.base.change} on both builds, but it left "${left.base}" on the base and "${left.candidate}" on the candidate, so one Ctrl+Z went back to different text on each build. It doesn't change the outcome.`
            : `One Ctrl+Z took back ${undone.base.change} on the base, but ${undone.candidate.change} on the candidate, so the builds take undo steps differently. It doesn't change the outcome.`;
        warnings.push(text);
        log(`Warning: ${text}`);
    }

    const summary = {
        schemaVersion: RESULT_SCHEMA,
        harness,
        case: caseDef.id,
        calibrates: caseDef.calibrates || null,
        adHoc: caseDef.adHoc || null,
        outcome: comparison.outcome,
        exitCode: OUTCOME_CODES[comparison.outcome],
        reason: comparison.reason,
        needsJudgment: comparison.assumptions || [],
        warnings,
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
 * One side's result: its verdict, then for a failing run every check's value, the failing ones
 * with their basis (and, on the base, whether the case expects them to fail), and the house rules.
 */
function logRun(log, role, result, expectedFailures) {
    const failed = result.checks.filter(check => check.passed === false);

    if (result.verdict == 'blocked') {
        log(`${role}: BLOCKED: ${result.reason}`);
    } else if (result.verdict == 'pass') {
        log(`${role}: PASS: all ${result.checks.length} checks passed.`);
    } else {
        const expected = role == 'base' ? expectedFailures : null;

        log(`${role}: FAIL: ${failed.length} of ${result.checks.length} checks failed.`);
        result.checks.forEach(check =>
            log(
                check.passed
                    ? `${role}:   ✓ ${check.id}: ${check.summary}`
                    : `${role}:   ${check.blocked ? '?' : '✗'} ${check.id} [${basisLabel(check)}]${
                          expected && expected.includes(check.id) ? ' (expected)' : ''
                      }: ${check.summary}`
            )
        );
    }

    log(`${role}: house rules: ${describeHouseRules(result.houseRules)}`);
}

const HOUSE_RULE_NAMES = {
    pasteHandled: 'the paste was handled',
    noPageErrors: 'no page errors',
    undoRestores: 'one Ctrl+Z puts the editor back',
};

// The kind of check that makes a house rule count toward the outcome.
const RULE_CHECK_KINDS = { noPageErrors: 'noPageErrors', undoRestores: 'undo' };

function describeHouseRules(rules) {
    if (!rules) {
        return "not checked (the run didn't get that far)";
    }

    return Object.keys(HOUSE_RULE_NAMES)
        .filter(name => rules[name])
        .map(name =>
            rules[name].ok === true
                ? `✓ ${HOUSE_RULE_NAMES[name]}`
                : `${rules[name].ok === false ? '✗' : '?'} ${HOUSE_RULE_NAMES[name]} (${
                      rules[name].detail
                  })`
        )
        .join('; ');
}

function brokenHouseRules(result) {
    const rules = (result && result.houseRules) || {};
    return Object.keys(rules).filter(name => rules[name].ok === false);
}

/**
 * Two builds with byte-identical bundles can't behave differently, so say so: a patch that leaves
 * the bundle as it was changes nothing the demo runs.
 */
function sameBundleWarning(base, candidate) {
    const digest = build => (build.files[BUNDLE_FILE] || {}).sha256;

    return digest(base) && digest(base) == digest(candidate)
        ? `The base and candidate bundles are byte-identical (${BUNDLE_FILE} sha256 ${digest(
              base
          ).slice(0, 12)}), so ${describeBuild(base)} and ${describeBuild(
              candidate
          )} can't behave differently.`
        : null;
}

/**
 * verified: the base fails exactly the case's expectedBaseFailures (for an ad hoc case without
 * them, at least one check) and the candidate passes. With an empty expectedBaseFailures, the case
 * is a control: verified when both builds pass.
 * not fixed: the candidate fails a check whose basis isn't assumption.
 * needs judgment: it would be verified, but the candidate fails checks whose basis is assumption.
 * Nobody asked for those, so they can't reject a fix on their own.
 * inconclusive: anything else, including any blocked run, and two pages that loaded the same build
 * byte for byte, unless the case is a control: a candidate that can't differ from the base tests
 * no fix.
 */
function compareRuns(caseDef, base, candidate) {
    const blocked = [
        ['base', base],
        ['candidate', candidate],
    ].filter(([, result]) => result.verdict == 'blocked');
    const expected = caseDef.expectedBaseFailures;
    const isControl = Array.isArray(expected) && expected.length == 0;
    const candidateFailures = (candidate.checks || []).filter(check => check.passed === false);
    const assumptions = candidateFailures.filter(check => check.basis == 'assumption');
    const rejecting = candidateFailures.filter(check => check.basis != 'assumption');
    const named = checks => checks.map(check => `${check.id} [${basisLabel(check)}]`).join(', ');
    const said = checks => checks.map(check => sentence(check.summary)).join('. ') + '.';
    const sameBuild = sameLoadedBuild(base, candidate);

    if (blocked.length) {
        return {
            outcome: 'inconclusive',
            reason: blocked
                .map(([role, result]) => `The ${role} couldn't run: ${result.reason}`)
                .join(' '),
        };
    } else if (
        base.mode != candidate.mode ||
        base.sample.clipboardSha256 != candidate.sample.clipboardSha256 ||
        // A scenario's steps are in its file, not its clipboard, and the files it picks are apart.
        base.sample.fileSha256 != candidate.sample.fileSha256 ||
        base.sample.pickedSha256 != candidate.sample.pickedSha256
    ) {
        return {
            outcome: 'inconclusive',
            reason: 'The two runs used different paste modes or samples.',
        };
    } else if (sameBuild && !isControl) {
        return {
            outcome: 'inconclusive',
            reason: `The base and candidate pages loaded the same build byte for byte (${BUNDLE_FILE} sha256 ${sameBuild.slice(
                0,
                12
            )}), so the candidate can't behave differently, and this run tests no fix. ${
                candidateFailures.length
                    ? `The candidate's run fails ${named(candidateFailures)}.`
                    : "The candidate's run passes every check."
            } To check one build, use run; to require that both builds pass, make the checks a control with "expectedBaseFailures": [].`,
        };
    } else if (rejecting.length) {
        return {
            outcome: 'not fixed',
            reason: `The candidate fails ${named(rejecting)}: ${said(rejecting)}${
                assumptions.length
                    ? ` It also fails ${named(assumptions)}, which couldn't reject it on its own.`
                    : ''
            }`,
        };
    }

    const baseResult = compareBase(caseDef, base, expected, isControl);

    if (baseResult.outcome != 'verified') {
        return assumptions.length
            ? {
                  ...baseResult,
                  reason: `${baseResult.reason} The candidate also fails ${named(assumptions)}.`,
              }
            : baseResult;
    } else if (!assumptions.length) {
        return { outcome: 'verified', reason: `${baseResult.note}, and the candidate passes.` };
    }

    const one = assumptions.length == 1;

    return {
        outcome: 'needs judgment',
        reason: `${baseResult.note}. The candidate passes every check except ${named(
            assumptions
        )}: ${said(assumptions)} Nobody asked for ${
            one ? 'that check' : 'those checks'
        } (basis assumption), so ${one ? 'it' : 'they'} can't reject the fix on ${
            one ? 'its' : 'their'
        } own. Decide whether users need it, or ask a maintainer; once a maintainer confirms it and the map has the expectation, it's a map check.`,
        assumptions: assumptions.map(check => check.id),
    };
}

/**
 * For a candidate with no failure that counts: does the base fail the way the case says? Returns
 * { outcome: 'verified', note } or { outcome: 'inconclusive', reason }.
 */
function compareBase(caseDef, base, expected, isControl) {
    if (isControl) {
        return base.verdict == 'pass'
            ? {
                  outcome: 'verified',
                  note:
                      'The base passes, as this control expects (its expectedBaseFailures is empty)',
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

    const failing = base.checks.filter(check => check.passed === false);
    const failingIds = failing.map(check => check.id);

    if (!expected && caseDef.adHoc) {
        return {
            outcome: 'verified',
            note: `The base fails ${failingIds.join(
                ', '
            )} (no expectedBaseFailures were named, so any failing check counted)`,
        };
    }

    // Name only the difference: expected failures that passed, and failures nobody expected.
    const missed = (expected || []).filter(id => !failingIds.includes(id));
    const unexpected = failing.filter(check => !(expected || []).includes(check.id));

    if (missed.length || unexpected.length) {
        return {
            outcome: 'inconclusive',
            reason: `The base doesn't fail the way the case expects: ${[
                missed.length
                    ? `it passes ${missed.join(', ')}, which the case expects to fail`
                    : '',
                unexpected.length
                    ? `it fails ${unexpected
                          .map(check => `${check.id} (${sentence(check.summary)})`)
                          .join('; ')}, which the case doesn't expect`
                    : '',
            ]
                .filter(Boolean)
                .join('; and ')}.`,
        };
    }

    return { outcome: 'verified', note: `The base fails as expected (${failingIds.join(', ')})` };
}

/**
 * The bundle's sha256 when the base and candidate pages loaded the same files byte for byte
 * (index.html and every script), or null. It reads what each page loaded, not the build manifests,
 * so it's the code that actually ran.
 */
function sameLoadedBuild(base, candidate) {
    const loaded = result =>
        ((result.observedBuild && result.observedBuild.files) || []).filter(
            file => file.status == 200 && file.sha256
        );
    const baseFiles = loaded(base);
    const candidateFiles = loaded(candidate);
    const bundle = baseFiles.find(file => file.path == BUNDLE_FILE);
    const same =
        !!bundle &&
        baseFiles.length == candidateFiles.length &&
        baseFiles.every(file =>
            candidateFiles.some(other => other.path == file.path && other.sha256 == file.sha256)
        );

    return same ? bundle.sha256 : null;
}

function sentence(text) {
    return String(text || '').replace(/[.\s]+$/, '');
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
        build: result.requestedBuild ? describeBuild(result.requestedBuild) : null,
        sha: result.requestedBuild ? result.requestedBuild.sha : null,
        patch: result.requestedBuild ? result.requestedBuild.patch : null,
        verdict: result.verdict,
        reasonCode: result.reasonCode,
        reason: result.reason,
        checks: (result.checks || []).map(check => ({
            id: check.id,
            kind: check.kind,
            basis: check.basis || null,
            passed: check.passed,
            summary: check.summary,
        })),
        houseRules: result.houseRules || null,
        mode: result.mode || null,
        browser: result.browser || null,
        bundleSha256: result.observedBuild ? result.observedBuild.bundleSha256 : null,
        result: file,
    };
}

/**
 * Build (or check the cached build of) one commit, so later commands start right away, and save
 * everything its demo page can load from the internet, so they need none of it.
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

    if (!build.ok) {
        log(`Couldn't build ${options.sha}: ${build.error}`);
        return 2;
    }

    log(`Ready: ${describeBuild(build)} in ${build.dir}`);

    // Copilot's setup steps run this outside its firewall, which blocks the hosts the demo loads
    // React, Fluent UI, and its fonts from, so these copies serve every later run there.
    let code = 0;

    try {
        const copies = await saveWhatTheDemoLoads({ build, channel: options.browser });
        const files = summarizeCopies(copies);
        const notSaved = [...files.missing, ...files.unsaveable];

        log(
            `Saved what its page loads from the internet: ${copies.saved.length} new, ${
                copies.total
            } in all, in ${cdnRoot()}. Every run serves these instead of fetching them.`
        );
        if (notSaved.length) {
            log(
                `Couldn't save ${
                    notSaved.length == 1 ? 'a file' : `${notSaved.length} files`
                } its page loads, so a run that can't reach the internet can't load ${
                    notSaved.length == 1 ? 'it' : 'them'
                }: ${describeFiles(notSaved)}`
            );
            code = 2;
        }
    } catch (error) {
        log(
            `Couldn't save what its page loads from the internet: ${
                error instanceof common.Blocked ? error.message : common.firstLine(error)
            }`
        );
        code = 2;
    }

    await waitForCleanups();
    return code;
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
            `${build.sha ? describeBuild(build) : build.key}  ${(build.bytes / 1024 / 1024).toFixed(
                1
            )} MB  built ${build.builtAt || 'unknown'}  ${build.dir}`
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
    // Set the exit code and let the process end on its own: on Node 24 for Windows, process.exit()
    // right after network I/O can trip a libuv assertion and crash instead of exiting.
    main(process.argv.slice(2)).then(
        code => (process.exitCode = code),
        error => {
            console.error(error);
            process.exitCode = 2;
        }
    );
}
