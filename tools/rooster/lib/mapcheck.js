'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const common = require('./common');
const { BUNDLE_FILE, ensureBuild, describeBuild } = require('./builds');
const { loadCase, adHocCase, runCase, describeRequestedBuild } = require('./runCase');
const { basisLabel } = require('./checks');
const { loadSample, SAMPLE_EXTENSIONS } = require('./samples');

const { repoRoot, UsageError, firstLine, seconds, sha256, short, writeJson } = common;
const MAPCHECK_SCHEMA = 1;
const OUTCOME_CODES = { healthy: 0, changed: 1, blocked: 2 };

// Where the map is: its pages, and the folders of the scenarios, samples, and kept cases its
// checks replay. selftest points them at a fixture map.
const MAP_ROOTS = {
    features: path.join(repoRoot, '.claude', 'skills', 'verify-roosterjs', 'features'),
    scenarios: path.join(repoRoot, 'tools', 'rooster', 'scenarios'),
    samples: path.join(repoRoot, 'tools', 'rooster', 'samples'),
    cases: path.join(repoRoot, 'tools', 'rooster', 'cases'),
};

/**
 * rooster mapcheck: replay every feature map on one build, and say where the map and the editor
 * disagree. It plays every scenario or sample that has checks in its folder's _checks/, and every
 * kept case, then puts each run in one group:
 * - pass: every check passed, and none of them fails on purpose.
 * - drift: a check the map expects to pass failed.
 * - newly passing: a check that fails on purpose (failsOnPurpose in its checks file, for an open
 *   question or a known bug) passed, so its page, issue, or question needs updating.
 * - still open: a check that fails on purpose still fails.
 * - blocked: the run couldn't validly happen, which is never a pass or drift.
 * A run that doesn't match the map is played once more, on a fresh page, and a check counts as
 * drift or newly passing only when both plays agree; one that changed between them is flaky. It
 * also checks the map itself (see loadMap). Exit 0 healthy, 1 drift, newly passing, or a problem
 * in the map, 2 blocked.
 */
async function runMapcheck(options) {
    const started = Date.now();
    const map = loadMap(options.roots || MAP_ROOTS);
    const runs = options.area ? map.runs.filter(run => run.area == options.area) : map.runs;

    if (!runs.length) {
        throw new UsageError(
            `No runs in ${options.area || 'the map'}. The areas with runs are ${[
                ...new Set(map.runs.map(run => run.area)),
            ].join(', ')}.`
        );
    }

    const out = options.out;
    fs.mkdirSync(out, { recursive: true });
    const log = common.createLogger(path.join(out, 'rooster.log'));
    const harness = common.getHarnessInfo();
    const report = {
        schemaVersion: MAPCHECK_SCHEMA,
        harness,
        area: options.area || null,
        build: null,
        sha: null,
        lastHealthy:
            options.lastHealthy === undefined
                ? null
                : { sha: options.lastHealthy == 'none' ? null : options.lastHealthy },
        // The maps were proven on Windows, and a run on another OS can disagree with them.
        os: {
            name: process.platform == 'win32' ? os.version() : `${os.type()} ${os.release()}`,
            platform: process.platform,
            release: os.release(),
        },
        browser: null,
        outcome: null,
        exitCode: null,
        summary: null,
        counts: null,
        pages: options.area ? [options.area] : map.pages.map(page => page.area),
        problems: map.problems,
        runs: [],
        timings: {},
        startedAt: new Date(started).toISOString(),
    };

    log(
        `rooster ${common.HARNESS_VERSION} mapcheck: ${runs.length} runs from ${
            options.area ? `the ${options.area} area` : `${map.pages.length} pages`
        }; results in ${out}`
    );
    map.problems.forEach(item => log(`Map problem: ${item.file}: ${item.problem}`));

    const build = await ensureBuild({
        repoRoot,
        sha: options.sha,
        patchFile: options.patch,
        keepCopy: options.keepCopies,
        logFile: path.join(out, 'build.log'),
        log: message => log(`build: ${message}`),
    });

    report.build = {
        name: build.sha ? describeBuild(build) : options.sha,
        ...describeRequestedBuild(build),
        bundleSha256: build.ok ? build.files[BUNDLE_FILE].sha256 : null,
        error: build.error,
    };
    report.sha = build.sha;
    report.timings.buildMs = build.timings.totalMs;

    // Like diff, a build that failed is one reason, not a blocked run per scenario.
    if (!build.ok) {
        log(`Couldn't build ${options.sha}: ${build.error}`);
        return finish(report, out, log, started);
    }

    log(`${describeBuild(build)} ready in ${seconds(build.timings.totalMs)}`);

    for (const [index, run] of runs.entries()) {
        const dir = path.join(out, 'runs', run.area, run.name);
        const first = await play(run, build, options, dir, harness);
        const second = matchesMap(first)
            ? null
            : await play(run, build, options, path.join(dir, 'retry'), harness);
        const item = describeRun(run, settle(first, second), [first, second], options, build);

        report.browser = report.browser || first.browser || null;
        report.runs.push(item);
        log(`[${index + 1}/${runs.length}] ${run.area}/${run.name}: ${oneLine(item)}`);
    }

    return finish(report, out, log, started);
}

/**
 * The map: its pages, and its runs, one per checks file (a scenario or sample in a folder under
 * scenarios/ or samples/ with checks in its _checks/, see pairOf) and one per kept case. Also
 * what's wrong with the map itself, as problems: a page that isn't in the index, a file a page
 * names that doesn't exist (see checkPage), a scenario folder with no page, a checks file with no
 * sample to check, a scenario no checks file checks, a file that doesn't load, and a
 * failsOnPurpose link that doesn't lead anywhere.
 * Returns { pages: [{ area, file, text }], runs, problems: [{ file, problem }] }.
 */
function loadMap(roots) {
    const problems = [];
    const pages = readPages(roots.features, problems);
    const runs = [
        ...folderRuns(roots.scenarios, roots, pages, problems, { needsPage: true }),
        ...folderRuns(roots.samples, roots, pages, problems, { needsPage: false }),
        ...caseRuns(roots.cases, pages, problems),
    ].sort((a, b) => a.area.localeCompare(b.area) || a.name.localeCompare(b.name));

    pages.forEach(page => checkPage(page, roots, problems));
    runs.forEach(run =>
        Object.entries(run.failsOnPurpose).forEach(([id, link]) => {
            const broken = brokenLink(link);

            if (broken) {
                problems.push(problem(run.checks, `failsOnPurpose links ${id} to ${broken}`));
            }
        })
    );

    return { pages, runs, problems };
}

/**
 * Every page is features/<area>.md, and the index, features/README.md, links each one.
 */
function readPages(dir, problems) {
    const indexFile = path.join(dir, 'README.md');
    const index = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : '';
    const linked = [...index.matchAll(/\]\(([\w-]+)\.md(?:#[^)]*)?\)/g)].map(match => match[1]);
    const pages = fs
        .readdirSync(dir)
        .filter(name => name.endsWith('.md') && name != 'README.md')
        .sort()
        .map(name => ({
            area: name.slice(0, -3),
            file: path.join(dir, name),
            text: fs.readFileSync(path.join(dir, name), 'utf8'),
        }));

    pages
        .filter(page => !linked.includes(page.area))
        .forEach(page =>
            problems.push(problem(page.file, `isn't in the index, ${rel(indexFile)}`))
        );
    [...new Set(linked)]
        .filter(area => !pages.some(page => page.area == area))
        .forEach(area =>
            problems.push(problem(indexFile, `links ${area}.md, which doesn't exist`))
        );

    return pages;
}

/**
 * The runs of each folder under root, such as scenarios/tables: one per checks file in its
 * _checks/, with the sample it checks. Folders whose names start with _ or . are skipped.
 */
function folderRuns(root, roots, pages, problems, { needsPage }) {
    const runs = [];

    listFolders(root).forEach(area => {
        const dir = path.join(root, area);
        const checksDir = path.join(dir, '_checks');
        const samples = fs
            .readdirSync(dir, { withFileTypes: true })
            .filter(
                entry =>
                    entry.isFile() &&
                    SAMPLE_EXTENSIONS.includes(path.extname(entry.name).toLowerCase())
            )
            .map(entry => entry.name);
        const checksFiles = fs.existsSync(checksDir)
            ? fs.readdirSync(checksDir).filter(name => name.endsWith('.json'))
            : [];
        const page = pages.find(item => item.area == area);
        const checked = new Set();

        if (needsPage && !page) {
            problems.push(
                problem(dir, `has no page, ${rel(path.join(roots.features, area + '.md'))}`)
            );
        }

        checksFiles.forEach(name => {
            const checks = path.join(checksDir, name);
            const sampleName = pairOf(name.slice(0, -5), samples);

            if (!sampleName) {
                problems.push(
                    problem(
                        checks,
                        `checks nothing: ${rel(dir)} has no sample named ${name.slice(
                            0,
                            -5
                        )}, or named for the start of it (shade-cell-black for shade-cell-black-text-color)`
                    )
                );
                return;
            }

            const sample = path.join(dir, sampleName);
            checked.add(sampleName);

            try {
                loadSample(sample, repoRoot);
                const caseDef = adHocCase(sample, checks);

                runs.push({
                    area,
                    name: name.slice(0, -5),
                    sample,
                    checks,
                    caseId: null,
                    caseDef,
                    caseDir: dir,
                    failsOnPurpose: caseDef.failsOnPurpose,
                    page: page ? page.file : null,
                });
            } catch (error) {
                problems.push(problem(checks, `can't run: ${firstLine(error)}`));
            }
        });

        if (needsPage) {
            samples
                .filter(name => !name.startsWith('_') && !checked.has(name))
                .forEach(name =>
                    problems.push(
                        problem(
                            path.join(dir, name),
                            "has no checks file in _checks/, so the map can't check it"
                        )
                    )
                );
        }
    });

    return runs;
}

/**
 * The sample a checks file checks, by name: <name>.json (or .html), or _<name>.json, a sample diff
 * skips; or else the sample whose name starts the checks file's name, followed by a hyphen, the
 * longest one: _checks/shade-cell-black-text-color.json adds checks to shade-cell-black.json.
 */
function pairOf(name, samples) {
    const byName = new Map(samples.map(file => [file.replace(/\.[^.]+$/, ''), file]));
    const prefixes = [...byName.keys()]
        .filter(base => !base.startsWith('_') && name.startsWith(base + '-'))
        .sort((a, b) => b.length - a.length);

    return byName.get(name) || byName.get('_' + name) || byName.get(prefixes[0]) || null;
}

/**
 * One run per kept case, in the area of the page that names it.
 */
function caseRuns(root, pages, problems) {
    return listFolders(root)
        .filter(name => fs.existsSync(path.join(root, name, 'case.js')))
        .map(name => {
            const caseDir = path.join(root, name);

            try {
                const caseDef = loadCase(caseDir);
                const page = pages.find(item => item.text.includes('`' + caseDef.id + '`'));

                loadSample(path.join(caseDir, caseDef.sample), repoRoot);
                return {
                    area: page ? page.area : 'cases',
                    name,
                    sample: path.join(caseDir, caseDef.sample),
                    checks: path.join(caseDir, 'case.js'),
                    caseId: name,
                    caseDef,
                    caseDir,
                    failsOnPurpose: {},
                    page: page ? page.file : null,
                };
            } catch (error) {
                problems.push(
                    problem(path.join(caseDir, 'case.js'), `can't run: ${firstLine(error)}`)
                );
                return null;
            }
        })
        .filter(Boolean);
}

/**
 * The files a page names must exist: any path under tools/rooster/, a _checks/<name>.json or a
 * `_<name>.<ext>` helper file (in any area's folder), and each scenario in the list after
 * "Scenarios ([`tools/rooster/scenarios/<area>/`](...))".
 */
function checkPage(page, roots, problems) {
    const lines = page.text.split(/\r?\n/);
    const folders = [roots.scenarios, roots.samples].flatMap(root =>
        listFolders(root).map(area => path.join(root, area))
    );
    const findHelper = name => folders.some(dir => fs.existsSync(path.join(dir, name)));
    const missing = new Set();

    for (const match of page.text.matchAll(/\btools\/rooster\/[\w./-]*/g)) {
        const named = match[0].replace(/\.+$/, '');

        if (!fs.existsSync(resolveRoosterPath(named, roots))) {
            missing.add(named);
        }
    }
    for (const match of page.text.matchAll(/(?<![\w./-])(_checks\/[\w.-]+\.json)/g)) {
        if (!findHelper(match[1])) {
            missing.add(match[1]);
        }
    }
    for (const match of page.text.matchAll(/`(_[\w.-]+\.(?:json|html?|txt|patch))`/g)) {
        if (!findHelper(match[1])) {
            missing.add(match[1]);
        }
    }

    lines.forEach((line, index) => {
        const intro = /^(?:Scenarios|Samples) \(\[`tools\/rooster\/(scenarios|samples)\/([\w-]+)\/`\]/.exec(
            line
        );

        if (!intro) {
            return;
        }

        const dir = path.join(roots[intro[1]], intro[2]);
        let next = index + 1;

        while (next < lines.length && !lines[next].trim()) {
            next++;
        }
        for (; next < lines.length && /^-\s/.test(lines[next]); next++) {
            const name = (/^-\s+`([\w.-]+)`/.exec(lines[next]) || [])[1];

            if (name && !SAMPLE_EXTENSIONS.some(ext => fs.existsSync(path.join(dir, name + ext)))) {
                missing.add(`${rel(dir)}/${name}.json`);
            }
        }
    });

    missing.forEach(named =>
        problems.push(problem(page.file, `names ${named}, which doesn't exist`))
    );
}

// A tools/rooster/ path a page names, in the map's own folders (selftest's fixture map has its
// own), or else in this checkout.
function resolveRoosterPath(named, roots) {
    const [, folder, rest] = /^tools\/rooster\/(scenarios|samples|cases)(\/.*)?$/.exec(named) || [];

    return folder ? path.join(roots[folder], rest || '') : path.join(repoRoot, named);
}

/**
 * Why a failsOnPurpose link leads nowhere, or null: it's a URL, or a file in this checkout, with
 * an optional #anchor that one of its headings must give.
 */
function brokenLink(link) {
    if (/^https:\/\/\S+$/.test(link)) {
        return null;
    }

    const [file, anchor] = link.split('#');
    const fullPath = path.join(repoRoot, file);

    if (!file || !fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
        return `${link}, which isn't a URL or a file in this checkout`;
    }

    const anchors = fs
        .readFileSync(fullPath, 'utf8')
        .split(/\r?\n/)
        .filter(line => /^#{1,6} /.test(line))
        .map(line => slug(line.replace(/^#+ /, '')));

    return anchor === undefined || anchors.includes(anchor)
        ? null
        : `${link}, but ${file} has no heading for #${anchor}`;
}

// The anchor GitHub gives a heading.
function slug(heading) {
    return heading
        .trim()
        .toLowerCase()
        .replace(/[^\w\- ]/g, '')
        .replace(/ /g, '-');
}

/**
 * Play a run once on the build, like run --sample with --checks (or run <case>), and read what it
 * says: { blocked, reason, checks: [{ id, basis, passed, summary, failsOnPurpose }], dir }.
 */
async function play(run, build, options, dir, harness) {
    let result;

    try {
        result = await runCase({
            role: 'run',
            caseDef: run.caseDef,
            caseDir: run.caseDir,
            build,
            servedBuild: build,
            knownBuilds: [build],
            outDir: dir,
            mode: 'browser',
            channel: options.browser,
            headed: options.headed,
            harness,
        });
    } catch (error) {
        return { blocked: true, reason: `The harness failed: ${firstLine(error)}`, dir: rel(dir) };
    }

    const played = {
        dir: rel(dir),
        elapsedMs: result.elapsedMs,
        browser: result.browser,
    };

    // Missing or malformed output is never a pass.
    if (
        result.verdict == 'blocked' ||
        !['pass', 'fail'].includes(result.verdict) ||
        result.checks.some(check => typeof check.passed != 'boolean')
    ) {
        return {
            ...played,
            blocked: true,
            reason: result.verdict == 'blocked' ? result.reason : 'The run gave no verdict.',
        };
    }

    return {
        ...played,
        blocked: false,
        checks: result.checks.map(check => ({
            id: check.id,
            basis: check.basis || null,
            passed: check.passed,
            summary: check.summary,
            failsOnPurpose: run.failsOnPurpose[check.id] || null,
        })),
    };
}

// A check that passed though it fails on purpose, or failed though it doesn't.
function deviates(check) {
    return check.passed == !!check.failsOnPurpose;
}

function matchesMap(played) {
    return !played.blocked && !played.checks.some(deviates);
}

/**
 * What a run's plays say: the first play, and when it didn't match the map, a retry on a fresh
 * page. A check counts as drift or newly passing only when both plays agree; one that changed
 * between them is flaky, and keeps the group the map expects. A blocked play never makes drift: a
 * blocked retry, or a retry that is the only play that ran, leaves the run blocked.
 * Returns { status, reason, drift, newlyPassing, stillOpen, flaky }.
 */
function settle(first, second) {
    if (!second || matchesMap(second)) {
        const last = second || first;
        const flaky = !second
            ? []
            : first.blocked
            ? [{ id: null, note: `The first play couldn't run: ${first.reason}` }]
            : first.checks.filter(deviates).map(check => flakyCheck(check, 'the first play'));

        return last.blocked
            ? { ...groups([], () => false), status: 'blocked', reason: last.reason, flaky }
            : { ...groups(last.checks, () => false), flaky };
    } else if (second.blocked || first.blocked) {
        return {
            ...groups([], () => false),
            status: 'blocked',
            reason: second.blocked
                ? `The retry couldn't run: ${second.reason}${
                      first.blocked
                          ? ` The first play couldn't run either: ${first.reason}`
                          : ` The first play ${describeDeviations(first)}.`
                  }`
                : `The first play couldn't run (${
                      first.reason
                  }), so the retry is the only play, and it ${describeDeviations(
                      second
                  )}. One play can't confirm it.`,
            flaky: [],
        };
    }

    const before = new Set(first.checks.filter(deviates).map(check => check.id));
    const after = new Set(second.checks.filter(deviates).map(check => check.id));

    return {
        ...groups(second.checks, check => before.has(check.id)),
        flaky: [
            ...first.checks
                .filter(check => deviates(check) && !after.has(check.id))
                .map(check => flakyCheck(check, 'the first play')),
            ...second.checks
                .filter(check => deviates(check) && !before.has(check.id))
                .map(check => flakyCheck(check, 'the retry')),
        ],
    };
}

/**
 * Sort one play's checks into groups. A check that deviates from the map counts only if confirmed
 * (both plays agree); otherwise it stays where the map expects it.
 */
function groups(checks, confirmed) {
    const shown = check => ({
        id: check.id,
        basis: check.basis,
        passed: check.passed,
        summary: check.summary,
        failsOnPurpose: check.failsOnPurpose,
    });
    const drift = checks.filter(
        check => !check.failsOnPurpose && !check.passed && confirmed(check)
    );
    const newlyPassing = checks.filter(
        check => check.failsOnPurpose && check.passed && confirmed(check)
    );
    const stillOpen = checks.filter(check => check.failsOnPurpose && !newlyPassing.includes(check));

    return {
        status: drift.length
            ? 'drift'
            : newlyPassing.length
            ? 'newly passing'
            : stillOpen.length
            ? 'still open'
            : 'pass',
        reason: null,
        drift: drift.map(shown),
        newlyPassing: newlyPassing.map(shown),
        stillOpen: stillOpen.map(shown),
    };
}

function flakyCheck(check, when) {
    return {
        id: check.id,
        note: `${check.passed ? 'passed' : 'failed'} on ${when} only: ${sentence(check.summary)}`,
    };
}

function describeDeviations(played) {
    return played.checks
        .filter(deviates)
        .map(check => `${check.passed ? 'passes' : 'fails'} ${check.id}`)
        .join(', ');
}

/**
 * A run as the report shows it, with the command that plays it again on the same build.
 */
function describeRun(run, settled, plays, options, build) {
    const patch = options.patch ? ` --patch ${rel(path.resolve(options.patch))}` : '';
    const sha = build.sha || options.sha;

    return {
        area: run.area,
        name: run.name,
        sample: rel(run.sample),
        checks: rel(run.checks),
        case: run.caseId,
        page: run.page ? rel(run.page) : null,
        ...settled,
        plays: plays.filter(Boolean).map(played => ({
            dir: played.dir || null,
            blocked: played.blocked,
            reason: played.blocked ? played.reason : null,
            elapsedMs: played.elapsedMs || null,
        })),
        command: run.caseId
            ? `yarn rooster run ${run.caseId} --sha ${sha}${patch}`
            : `yarn rooster run --sample ${rel(run.sample)} --checks ${rel(
                  run.checks
              )} --sha ${sha}${patch}`,
    };
}

function oneLine(item) {
    const named = checks =>
        checks.map(check => `${check.id} [${basisLabel(check)}]: ${sentence(check.summary)}`);
    const parts =
        item.status == 'blocked'
            ? [item.reason]
            : item.status == 'drift'
            ? named(item.drift)
            : item.status == 'newly passing'
            ? named(item.newlyPassing)
            : item.status == 'still open'
            ? [item.stillOpen.map(check => check.id).join(', ')]
            : [];

    return `${item.status.toUpperCase()}${parts.length ? `: ${parts.join('; ')}` : ''}${
        item.flaky.length ? ` (flaky: ${item.flaky.map(flaky => flaky.note).join('; ')})` : ''
    }`;
}

function finish(report, out, log, started) {
    const count = status => report.runs.filter(item => item.status == status).length;
    const counts = {
        runs: report.runs.length,
        pass: count('pass'),
        drift: count('drift'),
        newlyPassing: count('newly passing'),
        stillOpen: count('still open'),
        blocked: count('blocked'),
        flaky: report.runs.filter(item => item.flaky.length).length,
        problems: report.problems.length,
    };

    counts.changes = counts.drift + counts.newlyPassing + counts.problems;
    report.counts = counts;
    report.outcome =
        report.build.error || counts.blocked ? 'blocked' : counts.changes ? 'changed' : 'healthy';
    report.exitCode = OUTCOME_CODES[report.outcome];
    report.summary = summarize(report);
    report.findings = findingsOf(report.runs);
    report.findingsDigest = findingsDigest(report);
    report.finishedAt = new Date().toISOString();
    report.timings.totalMs = Date.now() - started;

    writeJson(path.join(out, 'mapcheck.json'), report);
    fs.writeFileSync(path.join(out, 'mapcheck.md'), toMarkdown(report));
    log(`${report.outcome.toUpperCase()}: ${report.summary}`);
    log(`Done in ${seconds(report.timings.totalMs)}. Report: ${path.join(out, 'mapcheck.md')}`);

    return report.exitCode;
}

/**
 * Every finding to act on, one per check that drifted or newly passes and one per blocked run,
 * with everything needed to start on it: where it is, what failed, and the command that plays it
 * again on the same build.
 */
function findingsOf(runs) {
    return runs.flatMap(item => {
        const finding = (group, check) => ({
            group,
            area: item.area,
            scenario: item.sample,
            checks: item.checks,
            case: item.case,
            check: check ? check.id : null,
            basis: check ? check.basis : null,
            summary: check ? check.summary : item.reason,
            page: item.page,
            trackedIn: check ? check.failsOnPurpose : null,
            command: item.command,
        });

        return item.status == 'blocked'
            ? [finding('blocked', null)]
            : [
                  ...item.drift.map(check => finding('drift', check)),
                  ...item.newlyPassing.map(check => finding('newly passing', check)),
              ];
    });
}

function summarize(report) {
    const { counts } = report;
    const scope = report.area ? `the ${report.area} area` : `${report.pages.length} pages`;
    const changes = counts.changes == 1 ? '1 change' : `${counts.changes} changes`;
    const problems =
        counts.problems == 0
            ? 'No problems in the map itself.'
            : `${counts.problems} problem${counts.problems == 1 ? '' : 's'} in the map itself.`;

    if (report.build.error) {
        return `Couldn't build ${report.build.name}, so nothing played: ${sentence(
            report.build.error
        )}. ${problems}`;
    }

    const lead = counts.blocked
        ? `${counts.blocked} of ${counts.runs} runs couldn't run, so this check is incomplete${
              counts.changes ? `, and it found ${changes}` : ''
          }.`
        : counts.changes
        ? `The map and the editor disagree: ${changes}.`
        : 'Every map matches the editor.';

    return `${lead} ${counts.runs} runs from ${scope}: ${counts.pass} pass, ${
        counts.drift
    } drift, ${counts.newlyPassing} newly passing, ${counts.stillOpen} still open, and ${
        counts.blocked
    } blocked${counts.flaky ? `; ${counts.flaky} flaky` : ''}. ${problems}`;
}

// What the report found that needs a person, as one digest: the nightly workflow comments on its
// issue when it changes, so a fixed finding and a new one on the same night still notify. Blocked
// runs aren't in it, so one blocked night doesn't notify on its own.
function findingsDigest(report) {
    return sha256(
        JSON.stringify([
            ...report.findings
                .filter(item => item.group != 'blocked')
                .map(item => [item.group, item.checks, item.check]),
            ...report.problems.map(item => ['problem', item.file, item.problem]),
        ])
    ).slice(0, 16);
}

function toMarkdown(report) {
    const link = linker(report.harness.commit);
    const base = repositoryUrl();
    const areas = [...new Set([...report.pages, ...report.runs.map(item => item.area)])].sort();
    const row = (name, runs) =>
        `| ${name} | ${runs.length} | ${['pass', 'drift', 'newly passing', 'still open', 'blocked']
            .map(status => runs.filter(item => item.status == status).length)
            .join(' | ')} |`;
    const healthy = report.lastHealthy;
    const lines = [
        `# Map check: ${report.build.name}`,
        '',
        `**${report.outcome.toUpperCase()}.** ${report.summary}`,
        '',
        `Checked commit: \`${report.sha || report.build.name}\`${
            report.build.patch ? `, with ${report.build.patch.file}` : ''
        }.${
            !healthy
                ? ''
                : healthy.sha
                ? ` Last healthy commit: \`${healthy.sha}\`${
                      base && report.sha
                          ? ` ([what changed since](${base}/compare/${healthy.sha}...${report.sha}))`
                          : ''
                  }.`
                : ' Last healthy commit: none on record.'
        }`,
        '',
        '| Area | Runs | Pass | Drift | Newly passing | Still open | Blocked |',
        '| --- | --: | --: | --: | --: | --: | --: |',
        ...areas.map(area =>
            row(
                area,
                report.runs.filter(item => item.area == area)
            )
        ),
        row('**All**', report.runs),
        '',
        `Each run plays a scenario, sample, or kept case with its checks on \`${
            report.build.name
        }\`, like \`yarn rooster run\`, in ${
            report.browser ? `${report.browser.name} ${report.browser.version}` : 'the browser'
        } on ${report.os.name}, with harness tree \`${short(report.harness.tree)}\`${
            report.harness.uncommittedChanges ? ' (with uncommitted changes)' : ''
        }, in ${seconds(
            report.timings.totalMs
        )}. A run that didn't match the map was played once more on a fresh page, and a check counts as drift or newly passing only when both plays agree.`,
        '',
    ];
    const section = (title, intro, items, render, { folded } = {}) => {
        if (items.length) {
            lines.push(
                `## ${title} (${items.length})`,
                '',
                intro,
                '',
                ...(folded ? [`<details><summary>All ${items.length}</summary>`, ''] : []),
                ...items.map(render),
                '',
                ...(folded ? ['</details>', ''] : [])
            );
        }
    };

    if (report.outcome != 'healthy') {
        lines.push(
            '## What to do',
            '',
            `This report comes from \`yarn rooster mapcheck\`, which plays each ${link(
                '.claude/skills/verify-roosterjs/features/README.md',
                'feature map'
            )}'s scenarios and kept checks on one build, in a real browser. To work from it, install with \`yarn install --frozen-lockfile --ignore-scripts\`, follow ${link(
                '.claude/skills/verify-roosterjs/SKILL.md#keeping-the-map-true',
                'Keeping the map true'
            )}, and play each finding again with the command under it. The fix goes in the map or in \`tools/rooster/\`: if the editor regressed, report it to a maintainer instead of changing product code or weakening a check. The map is back in line when \`yarn rooster mapcheck\` is healthy.`,
            '',
            `These plays ran on ${report.os.name}. The maps were proven on Windows, and Linux has no Calibri, the demo's default font, so on Linux a check can come out differently for reasons that have nothing to do with the editor: a different result there isn't a fix or a regression by itself.`,
            ''
        );
    }

    const runLine = (item, details) =>
        [
            `-   **${item.area}** ${link(item.checks, item.case || path.basename(item.checks))}${
                item.case ? '' : ` on ${link(item.sample, path.basename(item.sample))}`
            }${item.page ? ` (${link(item.page, path.basename(item.page))})` : ''}`,
            ...details.map(text => `    -   ${text}`),
            `    -   \`${item.command}\``,
        ].join('\n');
    const checkLine = (check, verb) =>
        `\`${check.id}\` [${basisLabel(check)}] ${verb}: ${sentence(check.summary)}.${
            check.failsOnPurpose ? ` Tracked in ${link(check.failsOnPurpose)}.` : ''
        }`;
    const checkLines = item => [
        ...item.drift.map(check => checkLine(check, 'fails')),
        ...item.newlyPassing.map(check => checkLine(check, 'passes now')),
        ...item.stillOpen.map(check =>
            checkLine(
                check,
                check.passed ? 'passed on one play only, so it stays open' : 'still fails'
            )
        ),
    ];
    const runs = status => report.runs.filter(item => item.status == status);

    section(
        'Drift',
        'The map expects these checks to pass, and they failed on two plays in a row. The editor changed or the map did: update the page and its checks for an intended change, or report a regression.',
        runs('drift'),
        item => runLine(item, checkLines(item))
    );
    section(
        'Newly passing',
        "These checks fail on purpose, for an open question or a known bug, and passed on two plays in a row. Update the page, close the issue or answer the question, and take the check out of its checks file's failsOnPurpose.",
        runs('newly passing'),
        item => runLine(item, checkLines(item))
    );
    section(
        'Problems in the map',
        'The map disagrees with itself. Fix the page or the file.',
        report.problems,
        item => `-   ${link(item.file)}: ${item.problem}`
    );
    section(
        'Blocked',
        "These couldn't run, so they say nothing about the map. Each play's folder in the results has its result.json.",
        runs('blocked'),
        item => runLine(item, [sentence(item.reason) + '.'])
    );
    section(
        'Flaky',
        'These disagreed with the map on one play only, so they count as the map expects.',
        report.runs.filter(item => item.flaky.length),
        item =>
            runLine(
                item,
                item.flaky.map(flaky => `${flaky.id ? `\`${flaky.id}\` ` : ''}${flaky.note}`)
            )
    );
    section(
        'Still open',
        'These checks fail on purpose, for an open question or a known bug, and still do.',
        runs('still open'),
        item => runLine(item, checkLines(item)),
        { folded: true }
    );

    return lines.join('\n');
}

/**
 * Links into the repository at the harness commit, on GitHub when the checkout comes from there
 * (as in GitHub Actions), or else plain paths. A URL stays as it is.
 */
function linker(commit) {
    const base = repositoryUrl();

    return (target, label) => {
        if (/^https:\/\//.test(target)) {
            return `[${label || target}](${target})`;
        }

        const [file, anchor] = target.split('#');
        const text = label || target;

        return base
            ? `[${text}](${base}/blob/${commit}/${file}${anchor ? '#' + anchor : ''})`
            : `\`${text}\``;
    };
}

function repositoryUrl() {
    if (process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY) {
        return `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`;
    }

    try {
        const remote = common.git(repoRoot, ['remote', 'get-url', 'origin']);
        const match = /github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(remote);

        return match ? `https://github.com/${match[1]}` : null;
    } catch {
        return null;
    }
}

function listFolders(root) {
    return fs.existsSync(root)
        ? fs
              .readdirSync(root, { withFileTypes: true })
              .filter(
                  entry =>
                      entry.isDirectory() &&
                      !entry.name.startsWith('_') &&
                      !entry.name.startsWith('.')
              )
              .map(entry => entry.name)
              .sort()
        : [];
}

// A problem in the map, with paths from the repo root, as the report shows them.
function problem(file, text) {
    return { file: rel(file), problem: text.split(repoRoot + path.sep).join('') };
}

function rel(file) {
    return path.relative(repoRoot, file).replace(/\\/g, '/');
}

function sentence(text) {
    return String(text || '').replace(/[.\s]+$/, '');
}

module.exports = { runMapcheck, loadMap, settle };
