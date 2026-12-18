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
 * 4. A build planted with more undo steps shows up in diff (see undoStepDifference).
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
            : `rooster selftest: the first drive, ${cases.length} cases, a wrong-build check, a zero-difference diff, and a planted undo-steps diff`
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
        )}): up, doctor, paste, observe, checks, screenshot, key, click, undo, play, down, run, verify, diff`,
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
 * 4. A build planted with more undo steps while text is typed shows up in diff, though its final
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
