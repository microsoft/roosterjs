'use strict';

const fs = require('fs');
const path = require('path');
const common = require('./common');
const { ensureBuild, describeBuild } = require('./builds');
const { Demo } = require('./demo');
const { findSamples } = require('./samples');

const { repoRoot, Blocked, UsageError, firstLine, seconds, short, writeJson } = common;
const DIFF_SCHEMA = 1;
const MAX_LISTED = 12;

// The paste path names rooster infers, for getDocumentSource names it can't tell apart: every
// Excel source installs the same processors.
const INFERRED_SOURCE = {
    excelDesktop: 'excel',
    excelOnline: 'excel',
    excelNonNativeEvent: 'excel',
};

// Sources a Ctrl+V on the demo can't reach, and why. A sample's index.json pasteSource that isn't
// met is a warning, not a broken house rule.
const UNREACHABLE_SOURCES = {
    excelNonNativeEvent:
        "a Ctrl+V paste event doesn't carry Excel's web data/shadow-workbook format; this source is for apps that read the clipboard themselves",
    googleSheets:
        "the demo's DOMPurify setup (demo/scripts/utils/trustedHTMLHandler.ts) removes <google-sheets-html-origin> before detection runs",
};

/**
 * rooster diff: paste every sample into the base and the candidate builds, then report every
 * difference in the Content Model, rendered HTML, computed styles, and text, plus the house
 * rules on each side: the paste was handled, no page errors, and one Ctrl+Z restores the editor.
 */
async function runDiff(options) {
    const started = Date.now();
    const out = options.out;
    fs.mkdirSync(out, { recursive: true });
    const log = common.createLogger(path.join(out, 'rooster.log'));
    const samplesDir = path.resolve(options.samples || path.join(__dirname, '..', 'samples'));
    const samples = findSamples(samplesDir);

    if (!samples.length) {
        throw new UsageError(`No samples in ${samplesDir}.`);
    }

    const harness = common.getHarnessInfo();
    const sides = [
        ['base', options.base, options.basePatch],
        ['candidate', options.candidate, options.candidatePatch],
    ];
    const builds = {};

    log(`rooster ${common.HARNESS_VERSION} diff: ${samples.length} samples from ${samplesDir}`);

    for (const [side, sha, patchFile] of sides) {
        builds[side] = await ensureBuild({
            repoRoot,
            sha,
            patchFile,
            keepCopy: options.keepCopies,
            logFile: path.join(out, `${side}-build.log`),
            log: message => log(`${side}: ${message}`),
        });
        log(
            builds[side].ok
                ? `${side}: ${describeBuild(builds[side])} ready in ${seconds(
                      builds[side].timings.totalMs
                  )}`
                : `${side}: couldn't build: ${builds[side].error}`
        );
    }

    const report = {
        schemaVersion: DIFF_SCHEMA,
        harness,
        base: describeSide(builds.base, options.base),
        candidate: describeSide(builds.candidate, options.candidate),
        samplesDir: path.relative(repoRoot, samplesDir).replace(/\\/g, '/'),
        mode: 'browser',
        normalization: [
            'Content Model: empty-string values are treated as unset.',
            'HTML: compared one tag per line.',
            'Styles: computed values of key properties for every element, matched by tag path.',
        ],
        browser: null,
        outcome: null,
        summary: null,
        samples: [],
        startedAt: new Date(started).toISOString(),
    };

    if (!builds.base.ok || !builds.candidate.ok) {
        report.outcome = 'blocked';
        report.summary = `Couldn't build: ${[builds.base, builds.candidate]
            .filter(build => !build.ok)
            .map(build => `${build.requestedSha} (${build.error})`)
            .join('; ')}`;
        return finish(report, out, log, started);
    }

    let runs;

    try {
        runs = await Promise.all(
            ['base', 'candidate'].map(side =>
                runSide(side, builds[side], Object.values(builds), samples, options, out, log)
            )
        );
    } catch (error) {
        report.outcome = 'blocked';
        report.summary = `Couldn't run: ${
            error instanceof Blocked ? error.message : firstLine(error)
        }`;
        return finish(report, out, log, started);
    }

    const [baseRuns, candidateRuns] = runs;

    report.browser = baseRuns.browser;
    samples.forEach((sample, index) => {
        report.samples.push(
            compareSample(sample, baseRuns.results[index], candidateRuns.results[index])
        );
    });

    const changed = report.samples.filter(item => item.status == 'changed');
    const broken = report.samples.filter(item => item.houseRuleFailures.length);
    const blocked = report.samples.filter(item => item.status == 'blocked');
    const noted = report.samples.filter(item => item.warnings.length);

    for (const item of changed) {
        item.sideBySide = await composeSideBySide(baseRuns.demo, item, report, out);
    }
    await baseRuns.demo.close();
    await candidateRuns.demo.close();

    report.outcome = blocked.length
        ? 'blocked'
        : changed.length || broken.length
        ? 'different'
        : 'same';
    const modelOnly = changed.filter(item => !item.visible).length;
    report.summary =
        `${samples.length} samples: ${changed.length} changed${
            modelOnly ? ` (${modelOnly} only in the Content Model)` : ''
        }, ${samples.length - changed.length - blocked.length} the same` +
        (blocked.length ? `, ${blocked.length} couldn't run` : '') +
        (broken.length
            ? `; house rules broken on ${broken.length}`
            : '; house rules held on every sample') +
        (noted.length ? `; notes on ${noted.length}` : '') +
        '.';

    return finish(report, out, log, started);
}

function describeSide(build, input) {
    return {
        requested: input,
        sha: build.sha,
        patch: build.patch
            ? {
                  file: path.relative(repoRoot, build.patch.file).replace(/\\/g, '/'),
                  sha256: build.patch.sha256,
              }
            : null,
        fromCache: build.fromCache,
        bundleSha256: build.ok ? build.files['scripts/demo.js'].sha256 : null,
    };
}

async function runSide(side, build, knownBuilds, samples, options, out, log) {
    const results = [];
    const demo = await Demo.launch({
        build,
        knownBuilds,
        channel: options.browser,
        headed: options.headed,
    });

    for (const sample of samples) {
        const dir = path.join(out, 'samples', safeName(sample.name), side);
        const result = { status: 'ok', dir, houseRules: {} };
        fs.mkdirSync(dir, { recursive: true });

        try {
            await demo.open();
            result.observedBuild = demo.buildCheck.reason;

            let paste = null;

            try {
                paste = await demo.paste(sample, { mode: 'browser' });
            } catch (error) {
                if (!(error instanceof Blocked) || error.code != 'paste-not-handled') {
                    throw error;
                }
                result.houseRules.pasteHandled = { ok: false, detail: error.message };
            }

            const state = await demo.readState({ styles: true });
            await demo.screenshot(path.join(dir, 'editor.png'), { editorOnly: true });
            fs.writeFileSync(path.join(dir, 'editor.html'), state.html || '');
            fs.writeFileSync(path.join(dir, 'text.txt'), state.text || '');
            writeJson(path.join(dir, 'styles.json'), state.styles);
            if (state.model) {
                writeJson(path.join(dir, 'content-model.json'), state.model);
            }

            result.state = state;
            result.hasHook = demo.hasHook;

            if (paste) {
                fs.writeFileSync(
                    path.join(dir, 'received-clipboard.html'),
                    paste.receivedHtml || ''
                );
                result.pasteSource = paste.pasteSource;
                result.customTypes = paste.customTypes;
                result.houseRules.pasteHandled = {
                    ok: true,
                    detail: demo.hasHook
                        ? 'The editor ran beforePaste and finished with a Paste change.'
                        : "The editor's content changed.",
                };

                const expected = sample.meta && sample.meta.pasteSource;

                if (expected && demo.hasHook) {
                    const wanted = INFERRED_SOURCE[expected] || expected;
                    result.expectedPasteSource = {
                        expected,
                        actual: paste.pasteSource.source,
                        matches: paste.pasteSource.source == wanted,
                    };
                }

                const undo = await demo.undo();
                result.houseRules.undoRestores = { ok: undo.restored, detail: undo.reason };
            }

            result.houseRules.noPageErrors = {
                ok: demo.pageErrors.length == 0,
                detail: demo.pageErrors.length
                    ? demo.pageErrors.map(error => error.message).join(' | ')
                    : 'No uncaught errors.',
            };
            result.consoleErrors = demo.consoleErrors.slice();
        } catch (error) {
            result.status = 'blocked';
            result.reason =
                error instanceof Blocked
                    ? error.message
                    : `The harness failed: ${firstLine(error)}`;
        }

        log(
            `${side}: ${sample.name}: ${
                result.status == 'ok'
                    ? houseRuleLine(result.houseRules)
                    : `couldn't run: ${result.reason}`
            }`
        );
        results.push(result);
    }

    return { demo, results, browser: demo.browserInfo };
}

function houseRuleLine(rules) {
    const broken = Object.keys(rules).filter(name => !rules[name].ok);
    return broken.length ? `house rules broken: ${broken.join(', ')}` : 'pasted; house rules held';
}

function compareSample(sample, base, candidate) {
    const item = {
        name: sample.name,
        file: path.relative(repoRoot, sample.file).replace(/\\/g, '/'),
        sha256: sample.sha256,
        status: null,
        pasteSource: {
            base: base.pasteSource ? base.pasteSource.source : null,
            candidate: candidate.pasteSource ? candidate.pasteSource.source : null,
        },
        houseRules: { base: base.houseRules, candidate: candidate.houseRules },
        houseRuleFailures: [],
        warnings: [],
        differences: { model: [], html: [], styles: [], text: null },
        summary: [],
        evidence: path.dirname(base.dir),
    };

    ['base', 'candidate'].forEach(side => {
        const result = side == 'base' ? base : candidate;
        const rules = result.houseRules;

        Object.keys(rules).forEach(name => {
            if (!rules[name].ok) {
                item.houseRuleFailures.push(`${side}: ${name}: ${rules[name].detail}`);
            }
        });

        const source = result.expectedPasteSource;

        if (source && !source.matches) {
            const why = UNREACHABLE_SOURCES[source.expected];
            item.warnings.push(
                `${side}: took the ${source.actual} path; index.json expects ${source.expected}${
                    why ? ` (expected on the demo: ${why})` : ''
                }`
            );
        }
    });

    if (base.status == 'blocked' || candidate.status == 'blocked') {
        item.status = 'blocked';
        item.summary.push(
            ...[
                ['base', base],
                ['candidate', candidate],
            ]
                .filter(([, result]) => result.status == 'blocked')
                .map(([side, result]) => `The ${side} couldn't run: ${result.reason}`)
        );
        return item;
    }

    if (base.state.model && candidate.state.model) {
        item.differences.model = diffJson(
            normalizeModel(base.state.model),
            normalizeModel(candidate.state.model),
            ''
        );
    } else {
        item.differences.modelUnavailable =
            'At least one build has no DevTools hook (before #3455).';
    }

    item.differences.html = diffLines(
        prettyHtml(base.state.html),
        prettyHtml(candidate.state.html)
    );
    item.differences.styles = diffStyles(base.state.styles, candidate.state.styles);

    if (base.state.text !== candidate.state.text) {
        item.differences.text = { base: base.state.text, candidate: candidate.state.text };
    }

    if (item.pasteSource.base !== item.pasteSource.candidate) {
        item.summary.push(`Paste path: ${item.pasteSource.base} → ${item.pasteSource.candidate}`);
    }
    if (item.differences.text) {
        item.summary.push(
            `Text: "${clip(oneLine(base.state.text))}" → "${clip(oneLine(candidate.state.text))}"`
        );
    }
    item.differences.styles
        .slice(0, MAX_LISTED)
        .forEach(change =>
            item.summary.push(
                `Style of ${change.tag}${change.text ? ` "${clip(change.text, 30)}"` : ''} (${
                    change.key
                }): ${change.changes
                    .map(
                        c =>
                            `${c.property} ${c.base ?? '(none)'} → ${c.candidate ?? '(none)'}${
                                c.followedBy ? ' (its border colors follow it)' : ''
                            }`
                    )
                    .join(', ')}`
            )
        );
    if (item.differences.styles.length > MAX_LISTED) {
        item.summary.push(
            `…and ${item.differences.styles.length - MAX_LISTED} more elements with style changes`
        );
    }
    item.differences.model
        .slice(0, MAX_LISTED)
        .forEach(change =>
            item.summary.push(
                `Model ${change.path}: ${show(change.base)} → ${show(change.candidate)}`
            )
        );
    if (item.differences.model.length > MAX_LISTED) {
        item.summary.push(`…and ${item.differences.model.length - MAX_LISTED} more model changes`);
    }
    if (item.differences.html.length) {
        item.summary.push(
            `HTML: ${item.differences.html.length} changed lines (see editor.html on each side)`
        );
    }

    const hasVisibleDifferences =
        item.pasteSource.base !== item.pasteSource.candidate ||
        !!item.differences.text ||
        item.differences.styles.length > 0 ||
        item.differences.html.length > 0;

    item.visible = hasVisibleDifferences;
    item.status = hasVisibleDifferences || item.differences.model.length > 0 ? 'changed' : 'same';
    return item;
}

/**
 * The Content Model with empty-string values removed: an empty format value means "not set", so
 * a build that writes "" for a new format property isn't different from one that leaves it out.
 */
function normalizeModel(value) {
    if (Array.isArray(value)) {
        return value.map(normalizeModel);
    } else if (value && typeof value == 'object') {
        const copy = {};
        Object.keys(value).forEach(key => {
            if (value[key] !== '' && value[key] !== undefined) {
                copy[key] = normalizeModel(value[key]);
            }
        });
        return copy;
    }

    return value;
}

/**
 * Leaf-by-leaf differences between two JSON values.
 */
function diffJson(base, candidate, at, out = []) {
    if (base === candidate) {
        return out;
    }

    const isObject = value => value && typeof value == 'object' && !Array.isArray(value);

    if (Array.isArray(base) && Array.isArray(candidate)) {
        if (base.length != candidate.length) {
            out.push({ path: `${at}.length`, base: base.length, candidate: candidate.length });
        }
        for (let i = 0; i < Math.max(base.length, candidate.length); i++) {
            diffJson(base[i], candidate[i], `${at}[${i}]`, out);
        }
    } else if (isObject(base) && isObject(candidate)) {
        new Set([...Object.keys(base), ...Object.keys(candidate)]).forEach(key =>
            diffJson(base[key], candidate[key], at ? `${at}.${key}` : key, out)
        );
    } else {
        out.push({ path: at, base, candidate });
    }

    return out;
}

function diffStyles(base, candidate) {
    const byKey = list => new Map((list || []).map(item => [item.key, item]));
    const baseMap = byKey(base);
    const candidateMap = byKey(candidate);
    const changes = [];

    baseMap.forEach((item, key) => {
        const other = candidateMap.get(key);

        if (!other || other.tag != item.tag) {
            return;
        }

        const properties = new Set([...Object.keys(item.style), ...Object.keys(other.style)]);
        let changed = [...properties]
            .filter(property => item.style[property] !== other.style[property])
            .map(property => ({
                property,
                base: item.style[property],
                candidate: other.style[property],
            }));
        const colorChange = changed.find(change => change.property == 'color');

        if (colorChange) {
            // A border color that isn't set follows color, so it isn't a separate difference.
            const following = BORDER_COLORS.filter(
                property =>
                    item.style[property] === item.style.color &&
                    other.style[property] === other.style.color &&
                    changed.some(change => change.property == property)
            );

            if (following.length) {
                changed = changed.filter(change => !following.includes(change.property));
                colorChange.followedBy = following;
            }
        }

        if (changed.length) {
            changes.push({ key, tag: item.tag, text: item.text, changes: changed });
        }
    });

    return changes;
}

const BORDER_COLORS = [
    'border-top-color',
    'border-right-color',
    'border-bottom-color',
    'border-left-color',
];

/**
 * One tag per line, so a line diff of two editors' HTML is readable.
 */
function prettyHtml(html) {
    return (html || '')
        .replace(/>\s*</g, '>\n<')
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);
}

/**
 * Changed lines between two lists of lines (an LCS diff), as { type: '-' | '+', text }.
 */
function diffLines(a, b) {
    const n = a.length;
    const m = b.length;

    if (n * m > 4000000) {
        const changes = [];
        for (let i = 0; i < Math.max(n, m); i++) {
            if (a[i] !== b[i]) {
                if (a[i] !== undefined) changes.push({ type: '-', text: a[i] });
                if (b[i] !== undefined) changes.push({ type: '+', text: b[i] });
            }
        }
        return changes;
    }

    const width = m + 1;
    const table = new Uint32Array((n + 1) * width);

    for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
            table[i * width + j] =
                a[i] === b[j]
                    ? table[(i + 1) * width + j + 1] + 1
                    : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
        }
    }

    const changes = [];
    let i = 0;
    let j = 0;

    while (i < n && j < m) {
        if (a[i] === b[j]) {
            i++;
            j++;
        } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
            changes.push({ type: '-', text: a[i++] });
        } else {
            changes.push({ type: '+', text: b[j++] });
        }
    }
    while (i < n) changes.push({ type: '-', text: a[i++] });
    while (j < m) changes.push({ type: '+', text: b[j++] });

    return changes;
}

async function composeSideBySide(demo, item, report, out) {
    const dir = path.join(out, 'samples', safeName(item.name));
    const image = side => fs.readFileSync(path.join(dir, side, 'editor.png')).toString('base64');
    const label = side =>
        `${side} ${short(report[side].sha)}${report[side].patch ? ' + patch' : ''}`;
    const page = await demo.context.newPage();
    const html = `<!doctype html><html><body style="margin:0;padding:12px;font:14px 'Segoe UI',sans-serif;background:#fff">
<div style="margin-bottom:8px;font-weight:600">${escapeHtml(item.name)}</div>
<table style="border-collapse:collapse"><tr>
<td style="vertical-align:top;padding-right:16px"><div style="margin-bottom:4px">${label(
        'base'
    )}</div>
<img style="border:1px solid #d0d7de" src="data:image/png;base64,${image('base')}"></td>
<td style="vertical-align:top"><div style="margin-bottom:4px">${label('candidate')}</div>
<img style="border:1px solid #d0d7de" src="data:image/png;base64,${image('candidate')}"></td>
</tr></table>
<pre style="white-space:pre-wrap;font:12px Consolas,monospace;max-width:1400px">${escapeHtml(
        item.summary.slice(0, 8).join('\n')
    )}</pre></body></html>`;

    try {
        await page.setContent(html);
        await page.screenshot({ path: path.join(dir, 'side-by-side.png'), fullPage: true });
    } finally {
        await page.close();
    }

    return path.relative(out, path.join(dir, 'side-by-side.png')).replace(/\\/g, '/');
}

function finish(report, out, log, started) {
    report.finishedAt = new Date().toISOString();
    report.elapsedMs = Date.now() - started;
    report.exitCode = report.outcome == 'same' ? 0 : report.outcome == 'different' ? 1 : 2;

    // Keep diff.json readable: the per-sample evidence folders hold the full HTML and models.
    writeJson(path.join(out, 'diff.json'), report);
    fs.writeFileSync(path.join(out, 'diff.md'), toMarkdown(report));

    report.samples
        .filter(
            item => item.status != 'same' || item.houseRuleFailures.length || item.warnings.length
        )
        .forEach(item => {
            log(`${item.name}: ${item.status.toUpperCase()}`);
            item.summary.forEach(line => log(`  ${line}`));
            item.houseRuleFailures.forEach(line => log(`  House rule broken, ${line}`));
            item.warnings.forEach(line => log(`  Note, ${line}`));
        });
    log(`${report.outcome.toUpperCase()}: ${report.summary}`);
    log(`Done in ${seconds(report.elapsedMs)}. Report: ${path.join(out, 'diff.md')}`);

    return report.exitCode;
}

function toMarkdown(report) {
    const side = name =>
        `${short(report[name].sha)}${report[name].patch ? ` + ${report[name].patch.file}` : ''}`;
    const lines = [
        `# rooster diff: ${side('base')} → ${side('candidate')}`,
        '',
        `${report.outcome.toUpperCase()}: ${report.summary}`,
        '',
        `Samples from \`${report.samplesDir}\`, pasted with Ctrl+V in ${
            report.browser ? `${report.browser.name} ${report.browser.version}` : 'the browser'
        }. Harness ${short(report.harness.commit)}${
            report.harness.uncommittedChanges ? ' (with uncommitted changes)' : ''
        }.`,
        '',
        '| Sample | Result | Paste path (base → candidate) | House rules |',
        '| --- | --- | --- | --- |',
        ...report.samples.map(
            item =>
                `| ${item.name} | ${item.status} | ${item.pasteSource.base} → ${
                    item.pasteSource.candidate
                } | ${
                    item.houseRuleFailures.length
                        ? item.houseRuleFailures.length + ' broken'
                        : 'held'
                } |`
        ),
        '',
    ];

    report.samples
        .filter(
            item => item.status != 'same' || item.houseRuleFailures.length || item.warnings.length
        )
        .forEach(item => {
            lines.push(`## ${item.name}`, '');
            item.summary.forEach(line => lines.push(`- ${line}`));
            item.houseRuleFailures.forEach(line => lines.push(`- House rule broken, ${line}`));
            item.warnings.forEach(line => lines.push(`- Note, ${line}`));
            if (item.sideBySide) {
                lines.push('', `![${item.name}](${item.sideBySide})`);
            }
            lines.push('');
        });

    return lines.join('\n');
}

function safeName(name) {
    return name.replace(/[\\/]/g, '__').replace(/[^A-Za-z0-9._-]/g, '_');
}

function show(value) {
    return value === undefined ? '(none)' : clip(JSON.stringify(value), 80);
}

function oneLine(text) {
    return (text || '').replace(/\s+/g, ' ').trim();
}

function clip(text, length = 60) {
    const value = String(text);
    return value.length > length ? value.slice(0, length - 1) + '…' : value;
}

function escapeHtml(text) {
    return String(text).replace(
        /[&<>"]/g,
        char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char])
    );
}

module.exports = { runDiff, diffJson, diffLines, diffStyles, prettyHtml };
