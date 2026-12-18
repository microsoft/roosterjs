'use strict';

const fs = require('fs');
const path = require('path');
const common = require('./common');
const { ensureBuild, describeBuild } = require('./builds');
const { Demo } = require('./demo');
const { findSamples, sampleDigests } = require('./samples');

const {
    repoRoot,
    Blocked,
    UsageError,
    firstLine,
    seconds,
    short,
    writeJson,
    oneLine,
    clip,
    showTextChange,
    undoneChanges,
} = common;
const { INFERRED_SOURCE, UNREACHABLE_SOURCES } = require('./pasteSource');
const DIFF_SCHEMA = 1;
const MAX_LISTED = 12;

/**
 * rooster diff: play every sample in the base and the candidate builds (paste each clipboard, take
 * each scenario's steps), then report every difference in the Content Model, rendered HTML,
 * computed styles, text, and what one Ctrl+Z takes back, plus the house rules on each side: a paste
 * was handled, no page errors, and one Ctrl+Z undoes the last change.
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
            'Text styles: the style each character of visible text shows, with the words lined up.',
            'Undo: when one Ctrl+Z put the editor back on both sides, the change it took back, and from the same text, the text it left.',
        ],
        warnings: [
            ...['base', 'candidate'].flatMap(side =>
                (builds[side].warnings || []).map(text => `${side}: ${text}`)
            ),
        ],
        browser: null,
        outcome: null,
        summary: null,
        samples: [],
        startedAt: new Date(started).toISOString(),
    };

    if (
        builds.base.ok &&
        builds.candidate.ok &&
        builds.base.key != builds.candidate.key &&
        report.base.bundleSha256 == report.candidate.bundleSha256
    ) {
        const text = `The base and candidate bundles are byte-identical (scripts/demo.js sha256 ${report.base.bundleSha256.slice(
            0,
            12
        )}), so ${describeBuild(builds.base)} and ${describeBuild(
            builds.candidate
        )} can't behave differently.`;
        report.warnings.push(text);
        log(`Warning: ${text}`);
    }

    if (!builds.base.ok || !builds.candidate.ok) {
        report.outcome = 'blocked';
        report.summary = `Couldn't build: ${[builds.base, builds.candidate]
            .filter(build => !build.ok)
            .map(build => `${build.requestedSha} (${build.error})`)
            .join('; ')}`;
        return finish(report, out, log, started);
    }

    // Every browser the run starts, so each one closes however the run ends: one left open keeps
    // the process from exiting.
    const demos = [];

    try {
        // Both sides finish before a failure is reported, so neither keeps running unwatched.
        const settled = await Promise.allSettled(
            ['base', 'candidate'].map(side =>
                runSide(
                    side,
                    builds[side],
                    Object.values(builds),
                    samples,
                    options,
                    out,
                    log,
                    demos
                )
            )
        );
        const failed = settled.find(result => result.status == 'rejected');

        if (failed) {
            report.outcome = 'blocked';
            report.summary = `Couldn't run: ${
                failed.reason instanceof Blocked ? failed.reason.message : firstLine(failed.reason)
            }`;
            return finish(report, out, log, started);
        }

        const [baseRuns, candidateRuns] = settled.map(result => result.value);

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

        report.outcome = blocked.length
            ? 'blocked'
            : changed.length || broken.length
            ? 'different'
            : 'same';
        const modelOnly = changed.filter(item => !item.visible && !item.differences.undo).length;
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
    } finally {
        await Promise.all(demos.map(demo => demo.close()));
    }
}

function describeSide(build, input) {
    return {
        requested: input,
        build: build.sha ? describeBuild(build) : null,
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

async function runSide(side, build, knownBuilds, samples, options, out, log, demos) {
    const results = [];
    const demo = await Demo.launch({
        build,
        knownBuilds,
        channel: options.browser,
        headed: options.headed,
    });

    demos.push(demo);

    for (const sample of samples) {
        const dir = path.join(out, 'samples', safeName(sample.name), side);
        const result = { status: 'ok', dir, houseRules: {} };
        fs.mkdirSync(dir, { recursive: true });

        try {
            await demo.open();
            result.observedBuild = demo.buildCheck.reason;

            let played = null;

            try {
                played = await demo.play(sample, { mode: 'browser' });
            } catch (error) {
                if (!(error instanceof Blocked) || error.code != 'paste-not-handled') {
                    throw error;
                }
                result.houseRules.pasteHandled = { ok: false, detail: error.message };
            }

            const paste = played && played.paste;
            const state = await demo.readState({ styles: true });
            await demo.screenshot(path.join(dir, 'editor.png'), { editorOnly: true });
            fs.writeFileSync(path.join(dir, 'editor.html'), state.html || '');
            fs.writeFileSync(path.join(dir, 'text.txt'), state.text || '');
            writeJson(path.join(dir, 'styles.json'), state.styles);
            writeJson(path.join(dir, 'text-runs.json'), state.runs);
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
            }

            if (played && played.steps) {
                writeJson(path.join(dir, 'steps.json'), played.steps);
                // What rooster could tell only after a step, such as who took a drag's drop.
                result.stepWarnings = played.steps.flatMap(step =>
                    (step.warnings || []).map(warning => warning.text)
                );
            }

            // Nothing to undo when the sample changed nothing, such as a scenario that only selects
            // text. After an undo or redo key the last change is unknown, so the undo house rule
            // can't be checked; compareSample notes that.
            if (played && demo.lastChange && demo.lastChange.before) {
                const undo = await demo.undo();
                result.houseRules.undoRestores = {
                    ok: undo.restored,
                    detail: undo.reason,
                    change: undo.change,
                    textBefore: oneLine(state.text),
                    textAfter: oneLine(undo.after.text),
                };
            } else if (played && demo.lastChange) {
                result.undoNotChecked = demo.lastChange.unknown;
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
                    ? houseRuleLine(result, sample)
                    : `couldn't run: ${result.reason}`
            }`
        );
        results.push(result);
    }

    return { demo, results, browser: demo.browserInfo };
}

function houseRuleLine(result, sample) {
    const rules = result.houseRules;
    const broken = Object.keys(rules).filter(name => !rules[name].ok);
    return broken.length
        ? `house rules broken: ${broken.join(', ')}`
        : `${sample.format == 'scenario' ? 'played' : 'pasted'}; house rules held${
              result.undoNotChecked ? ', but undo not checked' : ''
          }`;
}

function compareSample(sample, base, candidate) {
    const item = {
        name: sample.name,
        file: path.relative(repoRoot, sample.file).replace(/\\/g, '/'),
        ...sampleDigests(sample),
        status: null,
        pastes: sample.format != 'scenario' || !!sample.paste,
        pasteSource: {
            base: base.pasteSource ? base.pasteSource.source : null,
            candidate: candidate.pasteSource ? candidate.pasteSource.source : null,
        },
        houseRules: { base: base.houseRules, candidate: candidate.houseRules },
        houseRuleFailures: [],
        warnings: [],
        differences: {
            model: [],
            html: [],
            elements: [],
            styles: [],
            textRuns: [],
            text: null,
            undo: null,
        },
        summary: [],
        evidence: path.dirname(base.dir),
    };

    // Like an unexpected paste path below, the sample's own warnings become notes.
    item.warnings.push(...sample.warnings.map(warning => warning.text));

    ['base', 'candidate'].forEach(side => {
        const result = side == 'base' ? base : candidate;
        const rules = result.houseRules;

        Object.keys(rules).forEach(name => {
            if (!rules[name].ok) {
                item.houseRuleFailures.push(`${side}: ${name}: ${rules[name].detail}`);
            }
        });

        if (result.undoNotChecked) {
            item.warnings.push(`${side}: undoRestores not checked: ${result.undoNotChecked}`);
        }

        (result.stepWarnings || []).forEach(text => item.warnings.push(`${side}: ${text}`));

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
    item.differences.textRuns = diffTextRuns(
        base.state.runs,
        candidate.state.runs,
        item.differences.styles
    );

    if (base.state.text !== candidate.state.text) {
        item.differences.text = { base: base.state.text, candidate: candidate.state.text };
    }

    if (item.pasteSource.base !== item.pasteSource.candidate) {
        item.summary.push(
            `Paste path: ${item.pasteSource.base || 'unavailable'} → ${
                item.pasteSource.candidate || 'unavailable'
            }`
        );
    }

    // On one build, the undo house rule takes an undo step the editor makes on its own while text
    // is typed as the last change, so only a second build shows one coming or going.
    item.differences.undo = undoneChanges(base.houseRules, candidate.houseRules);
    if (item.differences.undo) {
        const { base: before, candidate: after } = item.differences.undo;
        // With the same change, it's the text it left that differs (see undoneChanges).
        const left =
            before.change == after.change && showTextChange(before.textAfter, after.textAfter);

        item.summary.push(
            left
                ? `Undo: one Ctrl+Z took back ${before.change}, leaving "${left.base}" → "${left.candidate}"`
                : `Undo: one Ctrl+Z took back ${before.change} → ${after.change}`
        );
    }
    if (item.differences.text) {
        const shown = showTextChange(base.state.text, candidate.state.text);

        // Text that differs only in line breaks or spaces reads the same on one line.
        if (shown) {
            item.summary.push(`Text: "${shown.base}" → "${shown.candidate}"`);
        }
    }

    // When the markup changes shape, element styles can't be matched up, so say what came or went.
    item.differences.elements = countChanges(base.state.styles, candidate.state.styles);
    if (item.differences.elements.length) {
        item.summary.push(
            `Elements: ${item.differences.elements
                .map(change => `${change.tag} ${change.base} → ${change.candidate}`)
                .join(', ')}`
        );
    }
    item.differences.textRuns
        .slice(0, MAX_LISTED)
        .forEach(change =>
            item.summary.push(
                `Text "${clip(change.text, 40)}": ${change.changes
                    .map(c => `${c.property} ${c.base} → ${c.candidate}`)
                    .join(', ')}`
            )
        );
    if (item.differences.textRuns.length > MAX_LISTED) {
        item.summary.push(
            `…and ${
                item.differences.textRuns.length - MAX_LISTED
            } more pieces of text with style changes`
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
        item.differences.elements.length > 0 ||
        item.differences.styles.length > 0 ||
        item.differences.textRuns.length > 0 ||
        item.differences.html.length > 0;

    item.visible = hasVisibleDifferences;
    item.status =
        hasVisibleDifferences || item.differences.model.length > 0 || item.differences.undo
            ? 'changed'
            : 'same';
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

// What a piece of text shows, named as css checks with effective name them.
const RUN_PROPERTIES = [
    'fontWeight',
    'fontStyle',
    'fontSize',
    'fontFamily',
    'color',
    'textDecorationLine',
    'backgroundColor',
    'verticalAlign',
];

/**
 * Style changes in the text itself: line up the words both builds show, then compare the style
 * each character shows. This sees what element styles can't, such as a <b> gone from around a
 * word, which leaves no element to compare. A change that an element's own style change already
 * lists is left out. Returns [{ text, changes: [{ property, base, candidate }] }].
 */
function diffTextRuns(baseRuns, candidateRuns, styleChanges) {
    if (!baseRuns || !candidateRuns) {
        return [];
    }

    const baseChars = shownChars(baseRuns);
    const candidateChars = shownChars(candidateRuns);
    const baseWords = wordsOf(baseChars);
    const candidateWords = wordsOf(candidateChars);
    const elementChanges = new Map((styleChanges || []).map(change => [change.key, change]));
    const groups = [];
    let open = null;
    let last = null;

    alignWords(
        baseWords.map(word => word.text),
        candidateWords.map(word => word.text)
    ).forEach(([i, j]) => {
        // A group of changed text only runs across words that follow each other on both sides.
        if (!last || last[0] != i - 1 || last[1] != j - 1) {
            open = null;
        }
        last = [i, j];

        // shownChars holds a character to an entry, and an emoji is one character but two UTF-16
        // units of a word's text, so count the word's characters.
        const length = Array.from(baseWords[i].text).length;

        for (let k = 0; k < length; k++) {
            const baseChar = baseChars[baseWords[i].start + k];
            const baseRun = baseRuns[baseChar.run];
            const candidateRun = candidateRuns[candidateChars[candidateWords[j].start + k].run];
            const changes = RUN_PROPERTIES.filter(
                property => baseRun.style[property] !== candidateRun.style[property]
            ).map(property => ({
                property,
                base: baseRun.style[property],
                candidate: candidateRun.style[property],
            }));

            if (!changes.length || explained(changes, baseRun, candidateRun, elementChanges)) {
                open = null;
                continue;
            }

            const signature = JSON.stringify(changes);

            if (open && open.signature == signature) {
                open.text += (k == 0 ? ' ' : '') + baseChar.ch;
            } else {
                open = { signature, text: baseChar.ch, changes };
                groups.push(open);
            }
        }
    });

    return groups.map(group => ({ text: group.text, changes: group.changes }));
}

// The text both builds show, one character at a time, each with the run it came from. Text in
// different blocks is kept apart by a space.
function shownChars(runs) {
    const chars = [];
    const space = () => {
        if (chars.length && chars[chars.length - 1].ch != ' ') {
            chars.push({ ch: ' ', run: null });
        }
    };
    let block = null;

    runs.forEach((run, index) => {
        if (block !== null && run.block !== block) {
            space();
        }
        block = run.block;
        for (const ch of run.text) {
            if (ch == ' ') {
                space();
            } else {
                chars.push({ ch, run: index });
            }
        }
    });

    return chars;
}

function wordsOf(chars) {
    const words = [];
    let word = null;

    chars.forEach((char, index) => {
        if (char.ch == ' ') {
            word = null;
        } else if (word) {
            word.text += char.ch;
        } else {
            word = { text: char.ch, start: index };
            words.push(word);
        }
    });

    return words;
}

/**
 * Pairs [i, j] of the words both lists share, in order (a longest common subsequence).
 */
function alignWords(a, b) {
    const n = a.length;
    const m = b.length;

    if (n == m && a.every((word, i) => word === b[i])) {
        return a.map((_, i) => [i, i]);
    } else if (n * m > 4000000) {
        // Too long to line up exactly: pair equal words at the same position.
        return a.map((word, i) => [i, i]).filter(([i]) => i < m && a[i] === b[i]);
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

    const pairs = [];
    let i = 0;
    let j = 0;

    while (i < n && j < m) {
        if (a[i] === b[j]) {
            pairs.push([i++, j++]);
        } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
            i++;
        } else {
            j++;
        }
    }

    return pairs;
}

// Already listed: the text sits in the same element on both sides, and that element's own style
// (or one around it, for lines and highlights) changed the same way.
function explained(changes, baseRun, candidateRun, elementChanges) {
    if (baseRun.key != candidateRun.key) {
        return false;
    }

    const parts = baseRun.key.split('/');
    const keys = parts.map((_, n) => parts.slice(0, parts.length - n).join('/'));

    return changes.every(change => {
        const property = change.property.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());

        return keys.some(key =>
            ((elementChanges.get(key) || {}).changes || []).some(
                listed =>
                    listed.property == property &&
                    listed.base == change.base &&
                    listed.candidate == change.candidate
            )
        );
    });
}

/**
 * How many elements of each tag each build has, where the counts differ.
 */
function countChanges(baseStyles, candidateStyles) {
    const count = styles =>
        (styles || []).reduce((counts, item) => {
            counts[item.tag] = (counts[item.tag] || 0) + 1;
            return counts;
        }, {});
    const base = count(baseStyles);
    const candidate = count(candidateStyles);

    return [...new Set([...Object.keys(base), ...Object.keys(candidate)])]
        .sort()
        .filter(tag => (base[tag] || 0) != (candidate[tag] || 0))
        .map(tag => ({ tag, base: base[tag] || 0, candidate: candidate[tag] || 0 }));
}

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
    const label = side => `${side} ${describeBuild(report[side])}`;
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
    const side = name => describeBuild(report[name]);
    const pastePath = item =>
        !item.pastes
            ? 'no paste (steps only)'
            : item.pasteSource.base === null && item.pasteSource.candidate === null
            ? 'unavailable (no DevTools hook)'
            : `${item.pasteSource.base || 'unavailable'} → ${
                  item.pasteSource.candidate || 'unavailable'
              }`;
    const lines = [
        `# rooster diff: ${side('base')} → ${side('candidate')}`,
        '',
        `${report.outcome.toUpperCase()}: ${report.summary}`,
        '',
        ...(report.warnings || []).map(text => `Warning: ${text}\n`),
        `Samples from \`${
            report.samplesDir
        }\`: clipboards pasted with Ctrl+V, and scenarios' steps taken like a user, in ${
            report.browser ? `${report.browser.name} ${report.browser.version}` : 'the browser'
        }. Harness: tools/rooster tree \`${short(report.harness.tree)}\`${
            report.harness.uncommittedChanges ? ' (with uncommitted changes)' : ''
        }.`,
        '',
        '| Sample | Result | Paste path (base → candidate) | House rules |',
        '| --- | --- | --- | --- |',
        ...report.samples.map(
            item =>
                `| ${item.name} | ${item.status} | ${pastePath(item)} | ${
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

function escapeHtml(text) {
    return String(text).replace(
        /[&<>"]/g,
        char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char])
    );
}

module.exports = { runDiff, diffJson, diffLines, diffStyles, diffTextRuns, prettyHtml };
