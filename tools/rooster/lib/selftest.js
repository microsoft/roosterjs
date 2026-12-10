'use strict';

const fs = require('fs');
const path = require('path');
const common = require('./common');

const { repoRoot, createLogger, seconds, writeJson } = common;
const casesRoot = path.join(__dirname, '..', 'cases');

/**
 * rooster selftest: prove the tool still sees what it claims to see.
 * 1. Every case with a proof is verified: its check fails on the known-bad build for the named
 *    reason and passes on the known-good one.
 * 2. Serving the wrong build is caught (the first case with --inject-wrong-build is inconclusive,
 *    with the base blocked as wrong-build).
 * 3. Two copies of the same build show no differences across every sample, with house rules held.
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

    log(`rooster selftest: ${cases.length} cases, a wrong-build check, and a zero-difference diff`);

    for (const { name, caseDef } of cases) {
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

    if (cases.length) {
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

    const sha = options.sha || common.git(repoRoot, ['rev-parse', 'HEAD']);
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

module.exports = { runSelftest };
