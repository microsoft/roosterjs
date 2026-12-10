'use strict';

const { UsageError, firstLine, readJson } = require('./common');
const { NO_HOOK_NOTE } = require('./demo');

/**
 * Typed checks, used by cases and by ad hoc --checks files. Each check is an object with a kind:
 *
 * css          { selector, text?, textContains?, nth?, pseudo?, effective?,
 *              expect: { paddingTop: '0px' } } computed styles; pseudo reads a pseudo-element
 *              such as '::marker', and effective reads what the text inside shows
 * text         { selector?, text?, expect: { equals | contains | notContains | matches } }
 *              the element's (default: the editor's) text, whitespace collapsed
 * dom          { selector, text?, expect: { count | min | max | tagName | attributes } }
 * list         { selector?, expect: { items: [{ level, text, listType, marginLeft }] } }
 *              every li in document order; level counts the ol/ul around it in the editor
 * table        { nth?, expect: { rows | columns | cells } }
 * layout       { selector, text?, textContains?, nth?, tolerance?, expect: { leftGap | rightGap |
 *              topGap | width | height | centered } } where the element sits in the editor's
 *              content box, in px (default tolerance 1px; centered allows 2px)
 * model        { path | where, expect: { equals | matches | count | exists } }
 *              the Content Model; where finds nodes whose fields match, path reads one value
 * image        { selector?, nth?, expect: { count | loaded | src | alt | width | height |
 *              naturalWidth | naturalHeight | attributes } }
 * undo         { expect?: { empty: true } } one Ctrl+Z puts the editor back to how it was before
 *              the paste, or with empty: true, leaves it with no text. All undo checks share one
 *              Ctrl+Z.
 * noPageErrors { consoleErrors? } no uncaught errors (and, if asked, no console errors) since
 *              the page loaded
 * pasteSource  { expect: 'wordDesktop' } the paste path the editor took (inferred)
 *
 * Text is read as it shows, so a <br> or block boundary counts as a space, with whitespace
 * collapsed. text matches an element's whole text and textContains part of it (the joined-up
 * textContent works too). In model matches, a null value means the field must be absent. A
 * selector is always searched inside the editor.
 */
// Printed by `yarn rooster checks`, and mirrored in tools/rooster/README.md.
const FIELDS = `Every check is { "kind": ..., "id": optional name used in results }, plus:

css           selector, text | textContains, nth, pseudo ("::marker") | effective (true)
              expect: { <camelCase CSS property>: "<computed value>" }
text          selector (default: the editor), text | textContains, nth
              expect: { equals | contains: [...] | notContains: [...] | matches: "<regex>" }
dom           selector, text | textContains, nth
              expect: { count | min | max | tagName | attributes: { <name>: "<value>" | null } }
list          selector (default: the editor)
              expect: { items: [{ level, listType: "OL" | "UL", text, marginLeft }],
                        markersMatchText: ["fontSize", "fontFamily", "fontWeight", "fontStyle", "color"] }
table         nth
              expect: { rows | columns | cells: [["a", "b"], ...] }
layout        selector, text | textContains, nth, tolerance (px, default 1)
              expect: { leftGap | rightGap | topGap | width | height (px) | centered: true | false }
model         path ("blocks[0].format") | where ({ "blockType": "Table" })
              expect: { equals | matches | count | exists }
image         selector (default "img"), nth
              expect: { count | loaded | src | alt | width | height | naturalWidth | naturalHeight |
                        attributes }
undo          expect: { empty: true } (optional; default: back to how it was before the paste)
noPageErrors  consoleErrors: true (optional)
pasteSource   expect: "wordDesktop" | "wacComponents" | "excel" | "powerPointDesktop" |
                      "oneNoteDesktop" | "googleSheets" | "default"

css reads the element's own style. RoosterJS writes bold, italic, and underline as <b>, <i>, and
<u> inside a span, so the span alone can read fontWeight "400" while its text is bold. effective:
true reads what the text inside shows instead, including lines, highlights, and <sup>/<sub> from
around it; if pieces of the text differ, it reads "mixed: ...". A model check works too.

Text is read as it shows: a <br> or block boundary counts as a space, and whitespace is collapsed.
text matches an element's whole text and textContains part of it (the joined-up textContent works
too). Selectors are searched inside the editor. In model matches, null means the field must be
absent.`;

const KINDS = {
    css: { reasonCode: 'style-mismatch', needsDom: true },
    text: { reasonCode: 'text-mismatch', needsDom: true },
    dom: { reasonCode: 'dom-mismatch', needsDom: true },
    list: { reasonCode: 'list-mismatch', needsDom: true },
    table: { reasonCode: 'table-mismatch', needsDom: true },
    layout: { reasonCode: 'layout-mismatch', needsDom: true },
    image: { reasonCode: 'image-mismatch', needsDom: true },
    model: { reasonCode: 'model-mismatch', needsHook: true },
    undo: { reasonCode: 'undo-mismatch' },
    noPageErrors: { reasonCode: 'page-errors' },
    pasteSource: { reasonCode: 'paste-source-mismatch', needsHook: true },
};

// What the list probe records for each marker and its item's text.
const MARKER_PROPERTIES = ['fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'color'];

// The fields a checks file can have when it isn't a plain list.
const CHECKS_FILE_FIELDS = ['about', 'checks', 'expectedBaseFailures'];

/**
 * Read a --checks file: a list of checks, or { "about": "<what they're for>", "checks": [...],
 * "expectedBaseFailures": ["<id>", ...] }. expectedBaseFailures is null when the file doesn't name
 * any; an empty list means every check must pass on both builds. Any other field is an error, so
 * a misspelled one can't quietly change what verify means.
 */
function readChecksFile(file) {
    let data;

    try {
        data = readJson(file);
    } catch (error) {
        throw new UsageError(`${file}: ${firstLine(error)}`);
    }

    if (Array.isArray(data)) {
        return { about: null, checks: normalizeChecks(data, file), expectedBaseFailures: null };
    } else if (!data || typeof data != 'object') {
        throw new UsageError(`${file} must hold a list of checks, or { "checks": [...] }.`);
    }

    const unknown = Object.keys(data).filter(key => !CHECKS_FILE_FIELDS.includes(key));

    if (unknown.length) {
        throw new UsageError(
            `${file} has ${unknown.join(
                ', '
            )}, which a checks file doesn't take. It takes ${CHECKS_FILE_FIELDS.join(', ')}.`
        );
    } else if (data.about !== undefined && typeof data.about != 'string') {
        throw new UsageError(`${file}: about must be a string.`);
    } else if (
        data.expectedBaseFailures !== undefined &&
        !(
            Array.isArray(data.expectedBaseFailures) &&
            data.expectedBaseFailures.every(id => typeof id == 'string')
        )
    ) {
        throw new UsageError(`${file}: expectedBaseFailures must be a list of check ids.`);
    }

    const checks = normalizeChecks(data.checks, file);

    (data.expectedBaseFailures || []).forEach(id => {
        if (!checks.some(check => check.id == id)) {
            throw new UsageError(`${file}: expectedBaseFailures names ${id}, which isn't a check.`);
        }
    });

    return {
        about: data.about || null,
        checks,
        expectedBaseFailures: data.expectedBaseFailures || null,
    };
}

function normalizeChecks(checks, origin) {
    if (!Array.isArray(checks)) {
        throw new UsageError(`${origin} must hold a list of checks.`);
    }

    const ids = new Set();

    return checks.map((check, index) => {
        const where = `${origin}, check ${index + 1}`;

        if (!check || !KINDS[check.kind]) {
            throw new UsageError(`${where}: kind must be one of ${Object.keys(KINDS).join(', ')}.`);
        }

        const id = check.id || `${index + 1}-${check.kind}`;
        const needsExpect = !['undo', 'noPageErrors'].includes(check.kind);

        if (ids.has(id)) {
            throw new UsageError(`${where}: id ${id} is used twice.`);
        } else if (needsExpect && check.expect === undefined) {
            throw new UsageError(`${where}: a ${check.kind} check needs expect.`);
        } else if (['css', 'dom', 'layout'].includes(check.kind) && !check.selector) {
            throw new UsageError(`${where}: a ${check.kind} check needs a selector.`);
        } else if (check.kind == 'css' && check.effective && check.pseudo) {
            throw new UsageError(
                `${where}: effective reads the element's text, so it can't be used with pseudo.`
            );
        } else if (check.kind == 'model' && !check.path == !check.where) {
            throw new UsageError(`${where}: a model check needs either path or where.`);
        } else if (
            check.kind == 'list' &&
            !Array.isArray(check.expect) &&
            !(check.expect && (check.expect.items || check.expect.markersMatchText))
        ) {
            throw new UsageError(
                `${where}: a list check needs expect.items or expect.markersMatchText.`
            );
        } else if (
            check.kind == 'list' &&
            check.expect.markersMatchText &&
            !(
                Array.isArray(check.expect.markersMatchText) &&
                check.expect.markersMatchText.length > 0 &&
                check.expect.markersMatchText.every(name => MARKER_PROPERTIES.includes(name))
            )
        ) {
            // An unknown name would compare undefined with undefined and pass.
            throw new UsageError(
                `${where}: markersMatchText takes a list of ${MARKER_PROPERTIES.join(', ')}.`
            );
        }

        ids.add(id);
        return { ...check, id };
    });
}

/**
 * Evaluate every check except undo and noPageErrors against the editor as it is now.
 * Returns one result per check, in order; undo and noPageErrors results are filled in later by
 * finishChecks.
 */
async function startChecks(demo, checks) {
    const domChecks = checks.filter(check => KINDS[check.kind].needsDom);
    const probes = domChecks.length ? await demo.probe(domChecks) : [];
    const needsModel = checks.some(check => check.kind == 'model');
    const state = needsModel && demo.hasHook ? await demo.readState({ styles: false }) : null;

    return checks.map(check => {
        const base = { id: check.id, kind: check.kind, target: describeTarget(check) };

        if (KINDS[check.kind].needsHook && !demo.hasHook) {
            return { ...base, passed: null, blocked: true, summary: NO_HOOK_NOTE };
        } else if (check.kind == 'undo' || check.kind == 'noPageErrors') {
            return { ...base, passed: null, pending: true };
        }

        const probe = KINDS[check.kind].needsDom ? probes[domChecks.indexOf(check)] : null;
        const evaluation =
            check.kind == 'model'
                ? evaluateModel(check, state.model)
                : check.kind == 'pasteSource'
                ? evaluatePasteSource(check, demo.lastPaste)
                : EVALUATORS[check.kind](check, probe);

        return { ...base, ...evaluation, rect: probe ? probe.rect || null : null };
    });
}

/**
 * Fill in the undo and noPageErrors results. Undo presses Ctrl+Z once, so it runs last, and
 * every undo check reads that one Ctrl+Z.
 */
async function finishChecks(demo, checks, results) {
    if (checks.some(check => check.kind == 'undo')) {
        const undo = await demo.undo();
        const afterText = ((undo.after && undo.after.text) || '').replace(/\s+/g, ' ').trim();

        checks.forEach((check, index) => {
            if (check.kind != 'undo') {
                return;
            }

            const wantsEmpty = !!(check.expect && check.expect.empty);
            const passed = !undo.compared ? null : wantsEmpty ? afterText == '' : undo.restored;
            const summary = !undo.compared
                ? undo.reason
                : wantsEmpty
                ? passed
                    ? 'One Ctrl+Z left the editor empty.'
                    : `After one Ctrl+Z the editor still shows "${afterText.slice(0, 80)}"`
                : undo.reason;

            results[index] = {
                ...results[index],
                pending: false,
                passed,
                blocked: !undo.compared,
                expected: wantsEmpty
                    ? 'an empty editor after one Ctrl+Z'
                    : 'the editor as it was before the paste',
                actual: passed
                    ? wantsEmpty
                        ? 'an empty editor'
                        : results[index].expected
                    : summary,
                summary,
                undo: {
                    htmlRestored: undo.htmlRestored,
                    modelRestored: undo.modelRestored,
                    textAfter: afterText.slice(0, 200),
                },
            };
            results[index].actual = passed
                ? wantsEmpty
                    ? 'an empty editor'
                    : 'the editor as it was before the paste'
                : summary;
        });
    }

    checks.forEach((check, index) => {
        if (check.kind == 'noPageErrors') {
            const errors = [
                ...demo.pageErrors.map(error => `Uncaught: ${error.message}`),
                ...(check.consoleErrors
                    ? demo.consoleErrors.map(error => `Console: ${error.text}`)
                    : []),
            ];

            results[index] = {
                ...results[index],
                pending: false,
                passed: errors.length == 0,
                expected: 'no page errors',
                actual: errors.length ? errors : 'no page errors',
                summary: errors.length
                    ? `The page reported ${errors.length} error(s): ${errors[0]}`
                    : 'The page reported no errors.',
            };
        }
    });

    return results;
}

const EVALUATORS = {
    css(check, probe) {
        if (!probe.found) {
            return missing(check);
        } else if (probe.noText) {
            return {
                passed: false,
                expected: check.expect,
                actual: null,
                summary: `${describeTarget(check)} is empty, so there's no text formatting to read`,
            };
        }

        const passed = Object.keys(check.expect).every(
            key => probe.style[key] === check.expect[key]
        );
        const expected = describeStyle(check.expect);
        const actual = describeStyle(probe.style);

        return {
            passed,
            expected: check.expect,
            actual: probe.style,
            summary: `${describeTarget(check)} ${expected.label} is ${actual.value}${
                passed ? '' : `; expected ${expected.value}`
            }`,
        };
    },

    text(check, probe) {
        if (!probe.found) {
            return missing(check);
        }

        const text = probe.text;
        const problems = [];
        const expect = typeof check.expect == 'string' ? { equals: check.expect } : check.expect;

        if (expect.equals !== undefined && text !== expect.equals) {
            problems.push(`is "${clip(text)}", expected "${clip(expect.equals)}"`);
        }
        toList(expect.contains).forEach(part => {
            if (!text.includes(part)) {
                problems.push(`doesn't contain "${part}"`);
            }
        });
        toList(expect.notContains).forEach(part => {
            if (text.includes(part)) {
                problems.push(`contains "${part}"`);
            }
        });
        if (expect.matches && !new RegExp(expect.matches).test(text)) {
            problems.push(`doesn't match /${expect.matches}/`);
        }

        return {
            passed: problems.length == 0,
            expected: expect,
            actual: text,
            summary: `${describeTarget(check)} text ${
                problems.length ? problems.join(', ') : `is "${clip(text)}"`
            }`,
        };
    },

    dom(check, probe) {
        const expect = check.expect;
        const problems = [];

        if (expect.count !== undefined && probe.count !== expect.count) {
            problems.push(`${probe.count} found, expected ${expect.count}`);
        }
        if (expect.min !== undefined && probe.count < expect.min) {
            problems.push(`${probe.count} found, expected at least ${expect.min}`);
        }
        if (expect.max !== undefined && probe.count > expect.max) {
            problems.push(`${probe.count} found, expected at most ${expect.max}`);
        }
        if (expect.tagName && (probe.tagName || '') !== expect.tagName.toUpperCase()) {
            problems.push(`it's ${probe.tagName || 'missing'}, expected ${expect.tagName}`);
        }
        Object.keys(expect.attributes || {}).forEach(name => {
            const wanted = expect.attributes[name];
            const actual = probe.attributes[name];

            if (wanted === null ? actual !== undefined : actual !== wanted) {
                problems.push(
                    wanted === null
                        ? `has ${name}="${actual}", expected no ${name}`
                        : `${name} is ${
                              actual === undefined ? 'missing' : `"${actual}"`
                          }, expected "${wanted}"`
                );
            }
        });

        return {
            passed: problems.length == 0,
            expected: expect,
            actual: { count: probe.count, tagName: probe.tagName, attributes: probe.attributes },
            summary: `${describeTarget(check)}: ${
                problems.length ? problems.join('; ') : `${probe.count} found, as expected`
            }`,
        };
    },

    list(check, probe) {
        if (!probe.found) {
            return missing(check);
        }

        const expect = Array.isArray(check.expect) ? { items: check.expect } : check.expect;
        const expectedItems = expect.items;
        const items = probe.items;
        const problems = [];

        if (expectedItems && items.length != expectedItems.length) {
            problems.push(`${items.length} list items, expected ${expectedItems.length}`);
        }
        (expectedItems || []).forEach((wanted, index) => {
            const item = items[index];

            if (!item) {
                return;
            }
            Object.keys(wanted).forEach(key => {
                // Text also accepts the joined-up textContent form that checks used to read.
                const matches =
                    item[key] === wanted[key] || (key == 'text' && item.rawText === wanted[key]);

                if (!matches) {
                    problems.push(
                        `item ${index + 1} ${key} is ${item[key]}, expected ${wanted[key]}`
                    );
                }
            });
        });

        // A relational check: each bullet or number looks like its own item's text.
        if (expect.markersMatchText) {
            if (!items.length) {
                problems.push('there are no list items');
            }
            items.forEach((item, index) => {
                expect.markersMatchText.forEach(property => {
                    const marker = item.marker[property];
                    const text = item.textStyle ? item.textStyle[property] : undefined;

                    if (marker !== text) {
                        problems.push(
                            `item ${index + 1} ("${clip(
                                item.text,
                                20
                            )}") marker ${property} is ${marker}, its text ${text}`
                        );
                    }
                });
            });
        }

        return {
            passed: problems.length == 0,
            expected: expect,
            actual: items,
            summary: `List items (${items
                .map(item => `${item.level}:${clip(item.text, 20)}`)
                .join(', ')})${problems.length ? `: ${problems.join('; ')}` : ', as expected'}`,
        };
    },

    table(check, probe) {
        if (!probe.found) {
            return missing(check);
        }

        const expect = check.expect;
        const problems = [];

        if (expect.rows !== undefined && probe.rows !== expect.rows) {
            problems.push(`${probe.rows} rows, expected ${expect.rows}`);
        }
        if (expect.columns !== undefined && probe.columns !== expect.columns) {
            problems.push(`${probe.columns} columns, expected ${expect.columns}`);
        }
        if (expect.cells && !cellsMatch(probe, expect.cells)) {
            problems.push(
                `cells are ${JSON.stringify(probe.cells)}, expected ${JSON.stringify(expect.cells)}`
            );
        }

        return {
            passed: problems.length == 0,
            expected: expect,
            actual: { rows: probe.rows, columns: probe.columns, cells: probe.cells },
            summary: `${describeTarget(check)}: ${
                problems.length
                    ? problems.join('; ')
                    : `${probe.rows}x${probe.columns}, as expected`
            }`,
        };
    },

    layout(check, probe) {
        if (!probe.found) {
            return missing(check);
        }

        const expect = check.expect;
        const tolerance = check.tolerance !== undefined ? check.tolerance : 1;
        const slack = Math.max(2, tolerance);
        const centered = Math.abs(probe.leftGap - probe.rightGap) <= slack && probe.leftGap > slack;
        const problems = [];

        ['leftGap', 'rightGap', 'topGap', 'width', 'height'].forEach(key => {
            if (expect[key] !== undefined && Math.abs(probe[key] - expect[key]) > tolerance) {
                problems.push(`${key} is ${probe[key]}px, expected ${expect[key]}px`);
            }
        });
        if (expect.centered !== undefined && centered !== expect.centered) {
            problems.push(
                `it's ${centered ? '' : 'not '}centered (gaps ${probe.leftGap}px left, ${
                    probe.rightGap
                }px right)`
            );
        }

        const actual = {
            leftGap: probe.leftGap,
            rightGap: probe.rightGap,
            topGap: probe.topGap,
            width: probe.width,
            height: probe.height,
            centered,
        };

        return {
            passed: problems.length == 0,
            expected: expect,
            actual,
            summary: `${describeTarget(check)} sits ${probe.leftGap}px from the left and ${
                probe.rightGap
            }px from the right${problems.length ? `: ${problems.join('; ')}` : ', as expected'}`,
        };
    },

    image(check, probe) {
        const expect = check.expect;
        const problems = [];

        if (expect.count !== undefined && probe.count !== expect.count) {
            problems.push(`${probe.count} images, expected ${expect.count}`);
        }
        if (!probe.found) {
            return expect.count === 0
                ? {
                      passed: true,
                      expected: expect,
                      actual: { count: 0 },
                      summary: 'No images, as expected',
                  }
                : { ...missing(check), summary: `${describeTarget(check)} never appeared` };
        }

        ['loaded', 'alt', 'width', 'height', 'naturalWidth', 'naturalHeight'].forEach(key => {
            if (expect[key] !== undefined && probe[key] !== expect[key]) {
                problems.push(`${key} is ${probe[key]}, expected ${expect[key]}`);
            }
        });
        if (expect.src !== undefined && !matchesText(probe.src, expect.src)) {
            problems.push(`src is "${clip(probe.src)}", expected ${JSON.stringify(expect.src)}`);
        }
        Object.keys(expect.attributes || {}).forEach(name => {
            const wanted = expect.attributes[name];
            const actual = probe.attributes[name];

            if (wanted === null ? actual !== undefined : actual !== wanted) {
                problems.push(
                    `${name} is ${actual === undefined ? 'missing' : `"${actual}"`}, expected ${
                        wanted === null ? 'none' : `"${wanted}"`
                    }`
                );
            }
        });

        const actual = { ...probe };
        delete actual.rect;

        return {
            passed: problems.length == 0,
            expected: expect,
            actual: { ...actual, src: clip(probe.src, 120) },
            summary: `${describeTarget(check)}: ${
                problems.length
                    ? problems.join('; ')
                    : `${probe.width} x ${probe.height}, ${
                          probe.loaded ? 'loaded' : 'not loaded'
                      }, as expected`
            }`,
        };
    },
};

function evaluateModel(check, model) {
    const expect = check.expect;
    let nodes;
    let label;

    if (check.where) {
        nodes = findNodes(model, check.where);
        label = `Model nodes like ${JSON.stringify(check.where)}`;
    } else {
        const value = readPath(model, check.path);
        nodes = value === undefined ? [] : [value];
        label = `Model ${check.path}`;
    }

    const problems = [];
    const first = nodes[0];

    if (expect.count !== undefined && nodes.length !== expect.count) {
        problems.push(`${nodes.length} found, expected ${expect.count}`);
    }
    if (expect.exists !== undefined && nodes.length > 0 !== expect.exists) {
        problems.push(expect.exists ? 'not found' : 'found, expected none');
    }
    if (expect.equals !== undefined && JSON.stringify(first) !== JSON.stringify(expect.equals)) {
        problems.push(
            `is ${clip(JSON.stringify(first))}, expected ${clip(JSON.stringify(expect.equals))}`
        );
    }
    if (expect.matches !== undefined) {
        const mismatch =
            first === undefined ? 'not found' : findMismatch(first, expect.matches, '');

        if (mismatch) {
            problems.push(mismatch);
        }
    }

    return {
        passed: problems.length == 0,
        expected: expect,
        actual: check.where ? { count: nodes.length, first: first } : first,
        summary: `${label}: ${problems.length ? problems.join('; ') : 'as expected'}`,
    };
}

function evaluatePasteSource(check, paste) {
    const source = paste && paste.pasteSource ? paste.pasteSource.source : null;

    return {
        passed: source === check.expect,
        expected: check.expect,
        actual: source,
        summary: `The paste took the ${source || 'unknown'} path${
            source === check.expect ? '' : `; expected ${check.expect}`
        } (${paste && paste.pasteSource ? paste.pasteSource.evidence : 'no paste seen'})`,
    };
}

/**
 * Every object in the model whose fields match where (pre-order).
 */
function findNodes(model, where) {
    const found = [];
    const visit = value => {
        if (Array.isArray(value)) {
            value.forEach(visit);
        } else if (value && typeof value == 'object') {
            if (!findMismatch(value, where, '')) {
                found.push(value);
            }
            Object.keys(value).forEach(key => visit(value[key]));
        }
    };

    visit(model);
    return found;
}

/**
 * Describe the first way actual doesn't match expected, or return null when it matches. Objects
 * match when every expected field matches; arrays must have the same length; null means absent.
 */
function findMismatch(actual, expected, at) {
    const where = at || 'value';

    if (expected === null) {
        return actual === null || actual === undefined
            ? null
            : `${where} is ${clip(JSON.stringify(actual))}, expected none`;
    } else if (Array.isArray(expected)) {
        if (!Array.isArray(actual) || actual.length != expected.length) {
            return `${where} has ${Array.isArray(actual) ? actual.length : 'no'} items, expected ${
                expected.length
            }`;
        }
        for (let i = 0; i < expected.length; i++) {
            const problem = findMismatch(actual[i], expected[i], `${where}[${i}]`);
            if (problem) {
                return problem;
            }
        }
        return null;
    } else if (expected && typeof expected == 'object') {
        if (!actual || typeof actual != 'object') {
            return `${where} is ${clip(JSON.stringify(actual))}, expected an object`;
        }
        for (const key of Object.keys(expected)) {
            const problem = findMismatch(actual[key], expected[key], at ? `${at}.${key}` : key);
            if (problem) {
                return problem;
            }
        }
        return null;
    }

    return actual === expected
        ? null
        : `${where} is ${clip(JSON.stringify(actual))}, expected ${clip(JSON.stringify(expected))}`;
}

function readPath(root, pathText) {
    const parts = pathText.match(/[^.[\]]+/g) || [];

    return parts.reduce(
        (value, part) => (value === undefined || value === null ? undefined : value[part]),
        root
    );
}

function matchesText(actual, expected) {
    if (typeof expected == 'string') {
        return actual === expected;
    }

    return (
        (expected.equals === undefined || actual === expected.equals) &&
        (expected.startsWith === undefined || actual.startsWith(expected.startsWith)) &&
        (expected.contains === undefined || actual.includes(expected.contains))
    );
}

function missing(check) {
    return {
        passed: false,
        missing: true,
        expected: check.expect,
        actual: null,
        summary: `${describeTarget(check)} never appeared`,
    };
}

/**
 * Each expected cell matches the cell's text as shown or its joined-up textContent.
 */
function cellsMatch(probe, cells) {
    return (
        Array.isArray(cells) &&
        cells.length == probe.cells.length &&
        cells.every(
            (row, r) =>
                Array.isArray(row) &&
                row.length == probe.cells[r].length &&
                row.every((text, c) => text === probe.cells[r][c] || text === probe.rawCells[r][c])
        )
    );
}

function describeTarget(check) {
    const textPart =
        check.text !== undefined
            ? ` "${check.text}"`
            : check.textContains !== undefined
            ? ` containing "${check.textContains}"`
            : '';

    switch (check.kind) {
        case 'css':
            return `${check.selector}${textPart}${check.pseudo || ''}${
                check.effective ? "'s text" : ''
            }`;
        case 'dom':
        case 'layout':
            return `${check.selector}${textPart}`;
        case 'text':
            return check.selector ? `${check.selector}${textPart}` : 'Editor';
        case 'list':
            return check.selector ? `Lists in ${check.selector}` : 'Lists';
        case 'table':
            return `Table ${(check.nth || 0) + 1}`;
        case 'image':
            return `${check.selector || 'img'} ${(check.nth || 0) + 1}`;
        case 'model':
            return check.path || `where ${JSON.stringify(check.where)}`;
        default:
            return check.kind;
    }
}

/**
 * Summarize computed style values, writing four sides as a CSS shorthand when they're all there.
 */
function describeStyle(style) {
    const keys = Object.keys(style);
    const sides = ['Top', 'Right', 'Bottom', 'Left'];
    const shorthand = ['padding', 'margin'].find(name =>
        sides.every(side => keys.includes(name + side))
    );

    if (shorthand && keys.length == 4) {
        const [top, right, bottom, left] = sides.map(side => style[shorthand + side]);
        const value =
            left != right
                ? `${top} ${right} ${bottom} ${left}`
                : bottom != top
                ? `${top} ${right} ${bottom}`
                : right != top
                ? `${top} ${right}`
                : top;

        return { label: shorthand, value };
    }

    return {
        label: keys.join(', '),
        value: keys.map(key => style[key]).join(', '),
    };
}

function verdictOf(results) {
    const blocked = results.filter(result => result.blocked);
    const failed = results.filter(result => result.passed === false);

    const sentence = text => text.replace(/[.\s]+$/, '');

    if (blocked.length) {
        return {
            verdict: 'blocked',
            reasonCode: 'check-unavailable',
            reason: `${blocked.map(result => result.id).join(', ')} couldn't run: ${
                blocked[0].summary
            }`,
        };
    } else if (failed.length) {
        return {
            verdict: 'fail',
            reasonCode: failed[0].missing ? 'target-missing' : KINDS[failed[0].kind].reasonCode,
            reason: failed.map(result => sentence(result.summary)).join('. ') + '.',
        };
    }

    return {
        verdict: 'pass',
        reasonCode: 'pass',
        reason: results.map(result => sentence(result.summary)).join('; ') + '.',
    };
}

function toList(value) {
    return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

function clip(text, length = 60) {
    const value = String(text);
    return value.length > length ? value.slice(0, length - 1) + '…' : value;
}

module.exports = {
    FIELDS,
    KINDS,
    normalizeChecks,
    readChecksFile,
    startChecks,
    finishChecks,
    verdictOf,
    findMismatch,
    describeStyle,
};
