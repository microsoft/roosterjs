'use strict';

const fs = require('fs');
const path = require('path');
const common = require('./common');

const { repoRoot, createLogger, seconds, writeJson } = common;
const casesRoot = path.join(__dirname, '..', 'cases');
// A build that takes more undo steps while text is typed, with the same final HTML: the auto-format
// plugin makes a change of its own on every typed space, and on every typed lamed. It applies to
// this commit.
const PLANTED_SHA = '265593d691a848c58d623ab530c2751177ac0378';
const PLANTED_FILE = 'packages/roosterjs-content-model-plugins/lib/autoFormat/AutoFormatPlugin.ts';
const PLANTED_UNDO_STEPS = `diff --git a/${PLANTED_FILE} b/${PLANTED_FILE}
--- a/${PLANTED_FILE}
+++ b/${PLANTED_FILE}
@@ -306,9 +306,14 @@ export class AutoFormatPlugin implements EditorPlugin {
         ) {
             switch (rawEvent.data) {
                 case ' ':
+                    // Planted for the rooster self-test: undo steps of its own at a space and a lamed.
+                    editor.formatContentModel(() => true, { apiName: 'plantedUndoStep' });
                     this.handleKeyboardEvents(editor, this.features);
                     break;
                 default:
+                    if (rawEvent.data == '\\u05DC') {
+                        editor.formatContentModel(() => true, { apiName: 'plantedUndoStep' });
+                    }
                     this.handleAutoDirection(editor, rawEvent.data, selection.range);
                     break;
             }
`;
// One Ctrl+Z takes back a different change at the space, and the same change, but less of the
// typing, at the lamed.
const PLANTED_SAMPLES = {
    'type-two-words.json': {
        about:
            'rooster self-test: type two words; the planted build takes an undo step at the space',
        steps: [{ click: { selector: '#RoosterJsContentDiv' } }, { type: 'Hello world' }],
    },
    'hebrew-on-a-new-line.json': {
        about:
            'rooster self-test: type a long line, then Hebrew on a new line; the planted build takes an undo step at the lamed',
        steps: [
            { click: { selector: '#RoosterJsContentDiv' } },
            {
                type:
                    'This first line is long enough that a sixty character clip would end inside it',
            },
            { key: 'Enter' },
            { type: 'שלום' },
        ],
    },
};

/**
 * rooster selftest: prove the tool still sees what it claims to see.
 * 0. The documented first drive works end to end, through the command line (lib/smoke.js). With
 *    --quick, that's all it runs.
 * 1. Every case with a proof is verified: its check fails on the known-bad build for the named
 *    reason and passes on the known-good one.
 * 2. Serving the wrong build is caught (the first case with --inject-wrong-build is inconclusive,
 *    with the base blocked as wrong-build).
 * 3. Two copies of the same build show no differences across every sample, with house rules held.
 * 4. mapcheck follows its retry rules, pairs checks files and reads failsOnPurpose as it says,
 *    and on a fixture map puts a run in each group but blocked and finds five kinds of problem
 *    in the map itself.
 * 5. A build planted with more undo steps shows up in diff (see undoStepDifference).
 */
async function runSelftest(options, { runOrVerify }) {
    const started = Date.now();
    const out = options.out;
    fs.mkdirSync(out, { recursive: true });
    const log = createLogger(path.join(out, 'rooster.log'));
    const items = [];
    const cases = fs
        .readdirSync(casesRoot)
        .filter(name => fs.existsSync(path.join(casesRoot, name, 'case.js')))
        .map(name => ({ name, caseDef: require(path.join(casesRoot, name, 'case.js')) }))
        .filter(item => item.caseDef.proof);
    const smokeSha = options.sha || (options.quick ? branchPoint() : headSha());

    log(
        options.quick
            ? `rooster selftest --quick: the first drive on ${smokeSha.slice(0, 7)}`
            : `rooster selftest: the first drive, ${cases.length} cases, a wrong-build check, a zero-difference diff, mapcheck on a fixture map, and a planted undo-steps diff`
    );

    const smokeOut = path.join(out, 'first-drive');
    const smoke = await require('./smoke').runSmoke({
        sha: smokeSha,
        out: smokeOut,
        log,
        browser: options.browser,
    });

    items.push({
        name: `first drive (${smokeSha.slice(
            0,
            7
        )}): build, then behind a firewall: up, doctor, paste, observe, checks, screenshot, key, click, undo, play, down, run, verify, diff`,
        expected: 'every step exits as expected and saves what it should',
        actual: smoke.ok ? 'every step did' : smoke.failed,
        ok: smoke.ok,
        detail: smoke.failed,
        out: path.relative(repoRoot, smokeOut),
    });

    for (const { name, caseDef } of options.quick ? [] : cases) {
        const caseOut = path.join(out, 'cases', name);
        const proof = caseDef.proof;
        const code = await runOrVerify({
            command: 'verify',
            caseDir: path.join(casesRoot, name),
            base: proof.base,
            candidate: proof.candidate,
            basePatch: proof.basePatch ? path.join(casesRoot, name, proof.basePatch) : undefined,
            candidatePatch: proof.candidatePatch
                ? path.join(casesRoot, name, proof.candidatePatch)
                : undefined,
            out: caseOut,
            mode: 'browser',
            browser: options.browser,
            headed: options.headed,
        });
        const summary = readJsonOrNull(path.join(caseOut, 'verify.json'));

        items.push({
            name: `case ${name}`,
            calibrates: caseDef.calibrates || null,
            expected: 'verified',
            actual: summary ? summary.outcome : 'missing verify.json',
            ok: code === 0 && !!summary && summary.outcome == 'verified',
            detail: summary ? summary.reason : null,
            out: path.relative(repoRoot, caseOut),
        });
    }

    if (cases.length && !options.quick) {
        // The wrong build has to differ from the right one, so prefer a case with two commits.
        const { name, caseDef } =
            cases.find(
                item =>
                    item.caseDef.proof.base != item.caseDef.proof.candidate &&
                    !item.caseDef.proof.basePatch &&
                    !item.caseDef.proof.candidatePatch
            ) || cases[0];
        const proof = caseDef.proof;
        const faultOut = path.join(out, 'wrong-build');
        await runOrVerify({
            command: 'verify',
            caseDir: path.join(casesRoot, name),
            base: proof.base,
            candidate: proof.candidate,
            basePatch: proof.basePatch ? path.join(casesRoot, name, proof.basePatch) : undefined,
            candidatePatch: proof.candidatePatch
                ? path.join(casesRoot, name, proof.candidatePatch)
                : undefined,
            injectWrongBuild: true,
            out: faultOut,
            mode: 'browser',
            browser: options.browser,
            headed: options.headed,
        });
        const summary = readJsonOrNull(path.join(faultOut, 'verify.json'));
        const caught =
            !!summary &&
            summary.outcome == 'inconclusive' &&
            summary.base.reasonCode == 'wrong-build';

        items.push({
            name: `wrong build caught (${name})`,
            expected: 'inconclusive, base blocked as wrong-build',
            actual: summary
                ? `${summary.outcome}, base ${summary.base.reasonCode}`
                : 'missing verify.json',
            ok: caught,
            detail: summary ? summary.base.reason : null,
            out: path.relative(repoRoot, faultOut),
        });
    }

    if (!options.quick) {
        const sha = options.sha || headSha();
        const diffOut = path.join(out, 'zero-difference');
        const diffCode = await require('./diff').runDiff({
            base: sha,
            candidate: sha,
            out: diffOut,
            browser: options.browser,
            headed: options.headed,
        });
        const diff = readJsonOrNull(path.join(diffOut, 'diff.json'));

        items.push({
            name: `zero-difference diff (${sha.slice(0, 7)} vs itself)`,
            expected: 'same',
            actual: diff ? diff.outcome : 'missing diff.json',
            ok: diffCode === 0 && !!diff && diff.outcome == 'same',
            detail: diff ? diff.summary : null,
            out: path.relative(repoRoot, diffOut),
        });

        items.push(mapcheckRetryRules());
        items.push(mapcheckMapRules(path.join(out, 'mapcheck', 'rules')));
        items.push(await mapcheckFixture(sha, path.join(out, 'mapcheck'), options));
        items.push(await undoStepDifference(out, options));
    }

    const ok = items.every(item => item.ok);
    writeJson(path.join(out, 'selftest.json'), {
        schemaVersion: 1,
        harness: common.getHarnessInfo(),
        ok,
        items,
        elapsedMs: Date.now() - started,
        finishedAt: new Date().toISOString(),
    });

    items.forEach(item =>
        log(
            `${item.ok ? '✓' : '✗'} ${item.name}: ${item.actual}${
                item.ok ? '' : ` (expected ${item.expected})`
            }`
        )
    );
    log(
        `${ok ? 'PASS' : 'FAIL'}: selftest in ${seconds(
            Date.now() - started
        )}. Summary: ${path.join(out, 'selftest.json')}`
    );

    return ok ? 0 : 1;
}

function readJsonOrNull(file) {
    try {
        return common.readJson(file);
    } catch {
        return null;
    }
}

/**
 * mapcheck's retry rules, on plays made up for each way a retry can go: a check counts as drift
 * or newly passing only when both plays agree, a check that changed between them is flaky, a
 * blocked play never makes drift, and drift goes before newly passing. Each pair is compared by
 * the run's group and the checks, with their basis, in each of its lists.
 */
function mapcheckRetryRules() {
    const { settle } = require('./mapcheck');
    const tracked = '.claude/skills/verify-roosterjs/features/README.md';
    const check = (id, passed) => ({
        id,
        basis: id == 'q' ? 'assumption' : 'map',
        passed,
        summary: `${id} ${passed ? 'passed' : 'failed'}`,
        // q is the check that fails on purpose.
        failsOnPurpose: id == 'q' ? tracked : null,
    });
    const played = (...checks) => ({ blocked: false, checks });
    const blocked = { blocked: true, reason: "The demo editor didn't load." };
    const plays = [
        [
            'fails twice',
            played(check('a', false)),
            played(check('a', false)),
            'drift; drift a[map]; flaky 0',
        ],
        [
            'fails, then passes',
            played(check('a', false)),
            played(check('a', true)),
            'pass; flaky 1',
        ],
        ['is blocked, then passes', blocked, played(check('a', true)), 'pass; flaky 1'],
        ['fails, then is blocked', played(check('a', false)), blocked, 'blocked; flaky 0'],
        ['is blocked, then fails', blocked, played(check('a', false)), 'blocked; flaky 0'],
        [
            'fails one check, then another',
            played(check('a', false), check('b', true)),
            played(check('a', true), check('b', false)),
            'pass; flaky 2',
        ],
        [
            'passes a check that fails on purpose twice',
            played(check('q', true)),
            played(check('q', true)),
            'newly passing; newly passing q[assumption]; flaky 0',
        ],
        [
            'passes a check that fails on purpose once',
            played(check('q', true)),
            played(check('q', false)),
            'still open; still open q[assumption]; flaky 1',
        ],
        [
            'fails a check, then passes it and one that fails on purpose',
            played(check('a', false), check('q', false)),
            played(check('a', true), check('q', true)),
            'still open; still open q[assumption]; flaky 2',
        ],
        [
            'fails a check and passes one that fails on purpose twice',
            played(check('a', false), check('q', true)),
            played(check('a', false), check('q', true)),
            'drift; drift a[map]; newly passing q[assumption]; flaky 0',
        ],
    ];
    const describe = settled =>
        [
            settled.status,
            ...[
                ['drift', settled.drift],
                ['newly passing', settled.newlyPassing],
                ['still open', settled.stillOpen],
            ]
                .filter(([, checks]) => checks.length)
                .map(([group, checks]) => `${group} ${checks.map(c => `${c.id}[${c.basis}]`)}`),
            `flaky ${settled.flaky.length}`,
        ].join('; ');
    const wrong = plays
        .map(([name, first, second, expected]) => {
            const actual = describe(settle(first, second));

            return actual == expected
                ? null
                : `a run that ${name}: ${actual}, expected ${expected}`;
        })
        .filter(Boolean);

    return {
        name: `mapcheck's retry rules (${plays.length} made-up pairs of plays)`,
        expected: 'drift or newly passing only when both plays agree, never from a blocked play',
        actual: wrong.length ? wrong.join(' | ') : 'every pair settled as expected',
        ok: !wrong.length,
        detail: null,
        out: null,
    };
}

/**
 * How mapcheck reads a map, on a made-up one, with no browser: the sample each checks file
 * checks (the longest name that starts its name followed by a hyphen, or the one with _ before
 * it), and the problems in checks files: one that pairs with nothing, a failsOnPurpose that names
 * no check, a misspelled field, and a failsOnPurpose link to a section the page doesn't have.
 */
function mapcheckMapRules(out) {
    const { loadMap } = require('./mapcheck');
    const area = path.join(out, 'scenarios', 'area');
    const features = path.join(out, 'features');
    const page = path.join(features, 'area.md');
    const section = `${path.relative(repoRoot, page).replace(/\\/g, '/')}#gotchas`;
    const checks = [{ id: 'c', kind: 'noPageErrors' }];
    const expectedPairs = [
        'x-bad-link: x.html',
        'x-linked: x.html',
        'x-y-z: x-y.html',
        'z: _z.html',
    ];
    const expectedProblems = [
        /^x-bad-id\.json: can't run: .*failsOnPurpose names d, which isn't a check/,
        /^x-typo\.json: can't run: .*has failOnPurpose, which a checks file doesn't take/,
        /^x-bad-link\.json: failsOnPurpose links c to .*has no heading for #nowhere/,
        /^xz\.json: checks nothing/,
    ];

    fs.mkdirSync(path.join(area, '_checks'), { recursive: true });
    fs.mkdirSync(features, { recursive: true });
    fs.writeFileSync(path.join(features, 'README.md'), '-   [area](area.md)\n');
    fs.writeFileSync(page, '# Area\n\n## Gotchas\n');
    ['x', 'x-y', '_z'].forEach(name =>
        fs.writeFileSync(path.join(area, `${name}.html`), `<p>${name}</p>`)
    );
    writeJson(path.join(area, '_checks', 'x-y-z.json'), checks);
    writeJson(path.join(area, '_checks', 'z.json'), checks);
    writeJson(path.join(area, '_checks', 'x-linked.json'), {
        checks,
        failsOnPurpose: { c: section },
    });
    writeJson(path.join(area, '_checks', 'x-bad-link.json'), {
        checks,
        failsOnPurpose: { c: section.replace('#gotchas', '#nowhere') },
    });
    writeJson(path.join(area, '_checks', 'x-bad-id.json'), {
        checks,
        failsOnPurpose: { d: section },
    });
    writeJson(path.join(area, '_checks', 'x-typo.json'), { checks, failOnPurpose: { c: section } });
    // A name that starts with a sample's but has no hyphen after it doesn't pair with it.
    writeJson(path.join(area, '_checks', 'xz.json'), checks);

    const map = loadMap({
        features,
        scenarios: path.join(out, 'scenarios'),
        samples: path.join(out, 'samples'),
        cases: path.join(out, 'cases'),
    });
    const pairs = map.runs.map(run => `${run.name}: ${path.basename(run.sample)}`).sort();
    const problems = map.problems.map(item => `${path.basename(item.file)}: ${item.problem}`);
    const ok =
        pairs.join(', ') == expectedPairs.join(', ') &&
        problems.length == expectedProblems.length &&
        expectedProblems.every(pattern => problems.some(text => pattern.test(text)));

    return {
        name: 'mapcheck reads a made-up map (pairing, failsOnPurpose, and its links)',
        expected: `${expectedPairs.join(', ')}; and ${expectedProblems.length} problems`,
        actual: `${pairs.join(', ')}; and ${problems.length} problems`,
        ok,
        detail: problems.join(' | ') || null,
        out: path.relative(repoRoot, out),
    };
}

/**
 * mapcheck on a fixture map: a pasted list with a checks file for each group but blocked (pass,
 * still open, newly passing, and drift), and five kinds of problem in the map itself: a page
 * that isn't in the index, a scenario folder with no page, a checks file with nothing to check,
 * and a page that names a scenario and a checks file that don't exist.
 */
async function mapcheckFixture(sha, out, options) {
    const map = path.join(out, 'map');
    const area = path.join(map, 'scenarios', 'fixture');
    const features = path.join(map, 'features');
    const page = path.join(features, 'fixture.md');
    const tracked = `${path.relative(repoRoot, page).replace(/\\/g, '/')}#gotchas`;
    const hasList = {
        id: 'has-list',
        kind: 'dom',
        basis: 'map',
        selector: 'li',
        expect: { min: 1 },
    };
    const hasH6 = { id: 'has-h6', kind: 'dom', basis: 'map', selector: 'h6', expect: { min: 1 } };
    const expected = {
        list: 'pass',
        'list-drift': 'drift, played twice',
        'list-fixed': 'newly passing, played twice',
        'list-open': 'still open',
    };
    const expectedProblems = [
        /^features\/unlisted\.md: isn't in the index/,
        /^scenarios\/orphan: has no page/,
        /^scenarios\/fixture\/_checks\/stray\.json: checks nothing/,
        /^features\/fixture\.md: names .*scenarios\/fixture\/gone\.json, which doesn't exist/,
        /^features\/fixture\.md: names _checks\/missing\.json, which doesn't exist/,
    ];

    fs.mkdirSync(path.join(area, '_checks'), { recursive: true });
    fs.mkdirSync(path.join(map, 'scenarios', 'orphan'), { recursive: true });
    fs.mkdirSync(features, { recursive: true });
    fs.writeFileSync(path.join(area, 'list.html'), '<ul><li>One</li><li>Two</li></ul>');
    writeJson(path.join(area, '_checks', 'list.json'), [hasList]);
    writeJson(path.join(area, '_checks', 'list-drift.json'), [hasList, hasH6]);
    writeJson(path.join(area, '_checks', 'list-fixed.json'), {
        checks: [hasList],
        failsOnPurpose: { 'has-list': tracked },
    });
    writeJson(path.join(area, '_checks', 'list-open.json'), {
        checks: [hasList, hasH6],
        failsOnPurpose: { 'has-h6': tracked },
    });
    writeJson(path.join(area, '_checks', 'stray.json'), [hasList]);
    fs.writeFileSync(
        path.join(features, 'README.md'),
        '# Fixture map\n\n-   [fixture](fixture.md)\n'
    );
    fs.writeFileSync(path.join(features, 'unlisted.md'), '# Unlisted\n');
    fs.writeFileSync(
        page,
        [
            '# Fixture',
            '',
            'Scenarios ([`tools/rooster/scenarios/fixture/`](.)):',
            '',
            '-   `list`: pastes a list.',
            '-   `gone`: a scenario that was taken out.',
            '',
            '## Gotchas',
            '',
            '`_checks/list-open.json` and `_checks/missing.json` fail on purpose.',
            '',
        ].join('\n')
    );

    const code = await require('./mapcheck').runMapcheck({
        sha,
        out: path.join(out, 'result'),
        browser: options.browser,
        headed: options.headed,
        roots: {
            features,
            scenarios: path.join(map, 'scenarios'),
            samples: path.join(map, 'samples'),
            cases: path.join(map, 'cases'),
        },
    });
    const report = readJsonOrNull(path.join(out, 'result', 'mapcheck.json'));
    const runs = report ? report.runs : [];
    const problems = report
        ? report.problems.map(
              item =>
                  `${path.relative(map, path.join(repoRoot, item.file)).replace(/\\/g, '/')}: ${
                      item.problem
                  }`
          )
        : [];
    const actual = runs.map(
        run => `${run.name}: ${run.status}${run.plays.length == 2 ? ', played twice' : ''}`
    );
    const wrongRuns = Object.keys(expected).filter(
        name => !actual.includes(`${name}: ${expected[name]}`)
    );
    const missedProblems = expectedProblems.filter(
        pattern => !problems.some(text => pattern.test(text))
    );

    return {
        name: `mapcheck on a fixture map (${sha.slice(0, 7)})`,
        expected: `exit 1; ${Object.keys(expected)
            .map(name => `${name}: ${expected[name]}`)
            .join('; ')}; and ${expectedProblems.length} problems in the map`,
        actual: report
            ? `exit ${code}; ${actual.join('; ')}; and ${problems.length} problems in the map`
            : 'missing mapcheck.json',
        ok:
            code === 1 &&
            runs.length == Object.keys(expected).length &&
            !wrongRuns.length &&
            problems.length == expectedProblems.length &&
            !missedProblems.length,
        detail: problems.join(' | ') || null,
        out: path.relative(repoRoot, out),
    };
}

/**
 * 5. A build planted with more undo steps while text is typed shows up in diff, though its final
 *    HTML is the same and its undo house rule holds: one Ctrl+Z takes back a different change, or
 *    the same change but leaves different text (see undoneChanges in common.js), and the line a
 *    person reads shows where the text differs, past a long first line.
 */
async function undoStepDifference(out, options) {
    const plantedOut = path.join(out, 'undo-step-difference');
    const samples = path.join(plantedOut, 'samples');
    const patch = path.join(plantedOut, 'planted.patch');

    fs.mkdirSync(samples, { recursive: true });
    Object.entries(PLANTED_SAMPLES).forEach(([name, sample]) =>
        writeJson(path.join(samples, name), sample)
    );
    fs.writeFileSync(patch, PLANTED_UNDO_STEPS);

    const code = await require('./diff').runDiff({
        base: PLANTED_SHA,
        candidate: PLANTED_SHA,
        candidatePatch: patch,
        samples,
        out: path.join(plantedOut, 'diff'),
        browser: options.browser,
        headed: options.headed,
    });
    const diff = readJsonOrNull(path.join(plantedOut, 'diff', 'diff.json'));
    const undone = diff ? diff.samples.map(sample => sample.differences.undo) : [];
    const byChange = undone.some(item => item && item.base.change != item.candidate.change);
    const byText =
        undone.some(item => item && item.base.change == item.candidate.change) &&
        diff.samples.some(sample =>
            sample.summary.some(line => /leaving "[^"]*ש" → "[^"]*של"/.test(line))
        );

    return {
        name: `undo-step difference (${PLANTED_SHA.slice(0, 7)} vs itself with planted undo steps)`,
        expected:
            'different in what one Ctrl+Z took back on both samples, by change and by the text it left (shown where it differs), with house rules held',
        actual: diff ? diff.summary : 'missing diff.json',
        ok:
            code === 1 &&
            undone.length == Object.keys(PLANTED_SAMPLES).length &&
            undone.every(Boolean) &&
            byChange &&
            byText &&
            diff.samples.every(sample => !sample.houseRuleFailures.length),
        detail: diff ? diff.samples.map(sample => sample.summary.join('; ')).join(' | ') : null,
        out: path.relative(repoRoot, plantedOut),
    };
}

function headSha() {
    return common.git(repoRoot, ['rev-parse', 'HEAD']);
}

/**
 * Where this branch left origin/master: its build is the one most likely to be cached already, so
 * --quick doesn't wait for a build of a new commit. HEAD when there's no origin/master.
 */
function branchPoint() {
    try {
        return common.git(repoRoot, ['merge-base', 'HEAD', 'origin/master']);
    } catch {
        return headSha();
    }
}

module.exports = { runSelftest };
