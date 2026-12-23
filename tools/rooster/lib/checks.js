'use strict';

const { UsageError, firstLine, readJson, sha256 } = require('./common');
const { NO_HOOK_NOTE } = require('./demo');

/**
 * Typed checks, used by cases and by ad hoc --checks files. Each check is an object with a kind
 * and an optional basis (report, map, or assumption: where its expectation comes from):
 *
 * css          { selector?, text?, textContains?, nth?, pseudo?, effective?, piece?,
 *              expect: { paddingTop: '0px' } } computed styles; pseudo reads a pseudo-element
 *              such as '::marker', effective reads what the text inside shows, and piece reads
 *              only part of that text. Without a selector, it's '*' with text or textContains,
 *              or else the editor itself; pseudo needs a selector
 * text         { selector?, text?, expect: { equals | contains | notContains } }
 *              the element's (default: the editor's) text, whitespace collapsed; a form
 *              control's value, or a select's chosen option
 * dom          { selector, text?, expect: { count | min | max | tagName | attributes } }
 * list         { selector?, expect: { items: [{ level, text, listType, markerText, marginLeft }],
 *              markersMatchText?, markersInside?, textOnMarkerLine? } }
 *              every li in document order; level counts the ol/ul around it in the editor
 * table        { nth?, expect: { rows | columns | cells } }
 * layout       { selector, text?, textContains?, nth?, tolerance?, within?, expect: { leftGap |
 *              rightGap | topGap | width | height | centered } } where the element sits in the
 *              editor's content box (or inside the nearest within ancestor's border), in px
 *              (default tolerance 1px; centered allows 2px)
 * model        { path | where, expect: { equals | matches | count | exists } }
 *              the Content Model; where finds nodes whose fields match, path reads one value
 * image        { selector?, nth?, expect: { count | loaded | src | alt | width | height |
 *              naturalWidth | naturalHeight | attributes } }
 * focus        { expect: { inEditor?, matches? } } where the focus is: in the editor or not, and
 *              whether the focused element matches a CSS selector
 * received     { nth?, expect: { types?, text?, html? } } what a paste event received: the last
 *              one, or nth from 0, from the last paste on, or since the demo loaded
 * opened       { nth?, expect: { count?, url? } } the tabs and windows the page's script opened
 *              with window.open since it loaded, such as the editor's link on Ctrl+click: how
 *              many, and the address of the last one, or nth from 0. A link the browser opens by
 *              itself, such as one with target="_blank", doesn't count
 * undo         { expect?: { empty: true } } one Ctrl+Z puts the editor back to how it was before
 *              the last change (the paste, or a later action that changed the editor), or with
 *              empty: true, leaves it with no text. All undo checks share one Ctrl+Z.
 * noPageErrors { consoleErrors? } no uncaught errors (and, if asked, no console errors) since
 *              the page loaded
 * pasteSource  { from?, expect: 'wordDesktop' } the paste path the editor took (inferred), or
 *              RoosterJS's detection rules on what the editor got or on the clipboard
 *
 * Expected numbers and px values can be ranges ({ min, max }), and any expected value can be a
 * list of acceptable values. Text is read as it shows, so a <br> or block boundary counts as a
 * space, with whitespace collapsed. text matches an element's whole text and textContains part of
 * it (the joined-up textContent works too). In model matches, a null value means the field must
 * be absent. A selector is searched inside the editor; css, text, dom, and layout can search the
 * whole page with page: true, and open shadow roots too with shadow: true.
 */
// Printed by `yarn rooster checks`, and mirrored in tools/rooster/README.md.
const FIELDS = `Every check is { "kind": ..., "id": optional name used in results, "basis": where
its expectation comes from }, plus:

css           selector (default: "*" with text or textContains, else the editor itself), text |
              textContains, nth, pseudo ("::marker"; needs a selector) | effective (true),
              piece ("<part of the element's text>"; reads only that part, effective implied),
              page (true), shadow (true)
              expect: { <camelCase CSS property>: "<computed value>" }
text          selector (default: the editor), text | textContains, nth, page, shadow
              expect: { equals | contains: [...] | notContains: [...] }
dom           selector, text | textContains, nth, page, shadow
              expect: { count | min | max | tagName | attributes: { <name>: "<value>" | null } }
list          selector (default: the editor)
              expect: { items: [{ level, listType: "OL" | "UL", text, markerText, marginLeft,
                                  textOnMarkerLine }],
                        markersMatchText: ["fontSize", "fontFamily", "fontWeight", "fontStyle", "color"],
                        markersInside: "<ancestor, such as td>",
                        textOnMarkerLine: true }
table         nth
              expect: { rows | columns | cells: [["a", "b"], ...] }
layout        selector, text | textContains, nth, tolerance (px, default 1), within ("<ancestor>"),
              page, shadow
              expect: { leftGap | rightGap | topGap | width | height (px) | centered: true | false }
model         path ("blocks[0].format") | where ({ "blockType": "Table" })
              expect: { equals | matches | count | exists }
image         selector (default "img"), nth
              expect: { count | loaded | src | alt | width | height | naturalWidth | naturalHeight |
                        attributes }
focus         expect: { inEditor: true | false, matches: "<css>" } (either or both)
received      nth (which paste event, from 0; default: the last)
              expect: { types: { equals | contains | notContains: ["text/html", ...] },
                        text | html: "<equals>" | { equals | contains: [...] | notContains: [...] } }
opened        nth (which tab or window the page's script opened, from 0; default: the last)
              expect: { count: <how many since the page loaded>,
                        url: "<equals>" | { equals | contains: [...] | notContains: [...] } }
undo          expect: { empty: true } (optional; default: back to how it was before the last change,
              the paste or a later action that changed the editor)
noPageErrors  consoleErrors: true (optional)
pasteSource   from: "path" (default) | "editor" | "clipboard"
              expect: "wordDesktop" | "wacComponents" | "excel" | "powerPointDesktop" |
                      "oneNoteDesktop" | "googleSheets" | "default" (from editor or clipboard:
                      "excelDesktop" | "excelOnline" | "excelNonNativeEvent" instead of "excel")

basis: "report" (the bug report asks for it), "map" (the feature map expects it, including the
house rules: undo and noPageErrors checks are "map" unless they say otherwise), or "assumption"
(nobody asked for it yet). verify prints each failure with its basis, and when every check the
candidate fails is an assumption, it says needs judgment instead of not fixed.

Values: any expected number or px value can be a range, { "min": 1 } or { "min": "13px", "max":
"16px" }, and any expected value can be a list of acceptable values, such as
"fontFamily": ["Calibri", "Aptos"]. A layout tolerance applies to exact numbers only.

css reads the element's own style. RoosterJS writes bold, italic, and underline as <b>, <i>, and
<u> inside a span, so the span alone can read fontWeight "400" while its text is bold. effective:
true reads what the text inside shows instead, including lines, highlights, and <sup>/<sub> from
around it; if pieces of the text differ, it reads "mixed: ...". piece reads just one part. With
no selector, css reads the first element whose text matches text or textContains, as "*" would:
the outermost one, so with textContains it can be a whole list, and piece reads just the part you
mean. With neither, it reads the editor itself. pseudo needs a selector, such as "li" for a list
item's "::marker": the outermost element with an item's text can be its whole list.

list markerText is each item's bullet or number as it shows, trimmed, such as "1.", "2.1", or "•"
("" when the item shows none), read from the browser's accessibility tree; it's null when the
browser doesn't take the li for a list item, such as with role="none". markersMatchText compares
each marker with the element holding its item's first text. When that's the li itself, the li
styles the text and its marker alike, so that item can't fail; the result names those items.

layout within measures from the nearest matching ancestor's inner border edge (inside its border,
padding included). list markersInside measures each marker's ink from a screenshot against that
same edge, since a ::marker has no box. textOnMarkerLine: an item's text starts less than one
font size below the item's top, like the Word Online e2e test.

pasteSource from "editor" applies rooster's copy of RoosterJS's detection rules to what the
editor got; from "clipboard", to the clipboard as received, which needs no DevTools hook but only
says which path a build with those rules would take.

page: true on css, text, dom, or layout searches the whole page instead of the editor, such as a
popup, the ribbon, or the side pane; it needs a selector, and a layout without within then
measures from the window's edges. Read on the page, text leaves out the private-use characters
icon fonts draw with, such as Fluent UI's in the ribbon and menus. shadow: true searches open
shadow roots too, such as the image editor's handles, and needs a selector too. text reads a
form control's value, or a select's chosen option. focus reads the focused element, inside shadow
roots too. received reads what a paste event received, from the last paste on, or since the demo
loaded when there's none, so a Ctrl+V in a step counts: its types, its text (whitespace
collapsed), and its HTML as it came. A "(Ctrl)" paste option pastes again what the editor kept
from its last paste, without a paste event, so received still reads the paste before it. opened
reads the tabs and windows the page's script asked window.open for since it loaded, such as the
editor's link on Ctrl+click, with the address it asked for, even when the tab can't load it. A
link the browser opens by itself, such as one with target="_blank", doesn't count.

Text is read as it shows: a <br> or block boundary counts as a space, and whitespace is collapsed.
text matches an element's whole text and textContains part of it (the joined-up textContent works
too). Selectors are searched inside the editor, unless page says otherwise, and they're plain CSS:
a step's target can use Playwright's selectors, such as button:text-is("Convert"), but a check's
can't. In model matches, null means the field must be absent.`;

const KINDS = {
    css: { reasonCode: 'style-mismatch', needsDom: true },
    text: { reasonCode: 'text-mismatch', needsDom: true },
    dom: { reasonCode: 'dom-mismatch', needsDom: true },
    list: { reasonCode: 'list-mismatch', needsDom: true },
    table: { reasonCode: 'table-mismatch', needsDom: true },
    layout: { reasonCode: 'layout-mismatch', needsDom: true },
    image: { reasonCode: 'image-mismatch', needsDom: true },
    focus: { reasonCode: 'focus-mismatch', needsDom: true },
    received: { reasonCode: 'received-mismatch', needsDom: true },
    opened: { reasonCode: 'opened-mismatch', needsDom: true },
    model: { reasonCode: 'model-mismatch', needsHook: true },
    undo: { reasonCode: 'undo-mismatch' },
    noPageErrors: { reasonCode: 'page-errors' },
    pasteSource: { reasonCode: 'paste-source-mismatch', needsHook: true },
};

// The kinds whose selector can search the whole page (page: true) and open shadow roots
// (shadow: true), not just the editor.
const SCOPED_KINDS = ['css', 'text', 'dom', 'layout'];

// What a focus check can expect, what a received check can, and what an opened check can.
const FOCUS_EXPECTATIONS = ['inEditor', 'matches'];
const RECEIVED_EXPECTATIONS = ['types', 'text', 'html'];
const OPENED_EXPECTATIONS = ['count', 'url'];

// What the list probe records for each marker and its item's text.
const MARKER_PROPERTIES = ['fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'color'];

// A list check needs at least one of these.
const LIST_EXPECTATIONS = ['items', 'markersMatchText', 'markersInside', 'textOnMarkerLine'];

// What a text check can compare. Anything else would be ignored, and the check would pass.
const TEXT_EXPECTATIONS = ['equals', 'contains', 'notContains'];

// What a pasteSource check compares: the path inferred from the editor's processors (default), or
// RoosterJS's detection rules applied to what the editor got or to the clipboard as received.
const PASTE_SOURCE_BASES = ['path', 'editor', 'clipboard'];

// The fields a checks file can have when it isn't a plain list.
const CHECKS_FILE_FIELDS = ['about', 'checks', 'expectedBaseFailures', 'failsOnPurpose'];

// Where a check's expectation comes from: the bug report, the feature map (house rules included),
// or the reproducer's own assumption. An assumption can guard a fix, but it can't reject one by
// itself (see compareRuns in rooster.js).
const BASES = ['report', 'map', 'assumption'];

// The house rules every paste keeps, so checks of these kinds are map checks unless they say
// otherwise.
const HOUSE_RULE_KINDS = ['undo', 'noPageErrors'];

/**
 * Read a --checks file: a list of checks, or { "about": "<what they're for>", "checks": [...],
 * "expectedBaseFailures": ["<id>", ...], "failsOnPurpose": { "<id>": "<link>" } }.
 * expectedBaseFailures is null when the file doesn't name any; an empty list means every check
 * must pass on both builds. failsOnPurpose names the checks that fail on master on purpose, for an
 * open question or a known bug, each with the page section or issue that tracks it; mapcheck reads
 * it, and it's {} when the file names none. Any other field is an error, so a misspelled one can't
 * quietly change what verify or mapcheck means.
 */
function readChecksFile(file) {
    let data;

    try {
        data = readJson(file);
    } catch (error) {
        throw new UsageError(`${file}: ${firstLine(error)}`);
    }

    if (Array.isArray(data)) {
        return {
            about: null,
            checks: normalizeChecks(data, file),
            expectedBaseFailures: null,
            failsOnPurpose: {},
        };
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
    } else if (
        data.failsOnPurpose !== undefined &&
        !(
            data.failsOnPurpose &&
            typeof data.failsOnPurpose == 'object' &&
            !Array.isArray(data.failsOnPurpose) &&
            Object.values(data.failsOnPurpose).every(
                link => typeof link == 'string' && link.trim().length > 0
            )
        )
    ) {
        throw new UsageError(
            `${file}: failsOnPurpose maps each check that fails on purpose to the page section or issue that tracks it, such as { "<id>": ".claude/skills/verify-roosterjs/features/<area>.md#gotchas" }.`
        );
    }

    const checks = normalizeChecks(data.checks, file);

    ['expectedBaseFailures', 'failsOnPurpose'].forEach(field => {
        const ids = Array.isArray(data[field]) ? data[field] : Object.keys(data[field] || {});

        ids.forEach(id => {
            if (!checks.some(check => check.id == id)) {
                throw new UsageError(`${file}: ${field} names ${id}, which isn't a check.`);
            }
        });
    });

    return {
        about: data.about || null,
        checks,
        expectedBaseFailures: data.expectedBaseFailures || null,
        failsOnPurpose: data.failsOnPurpose || {},
    };
}

function normalizeChecks(checks, origin) {
    if (!Array.isArray(checks)) {
        throw new UsageError(`${origin} must hold a list of checks.`);
    }

    const ids = new Set();

    return checks.map((check, index) => {
        const where = `${origin}, check ${index + 1}`;

        // An own property, so a kind like "constructor" can't pass as one of the kinds.
        if (!check || !Object.prototype.hasOwnProperty.call(KINDS, check.kind)) {
            throw new UsageError(`${where}: kind must be one of ${Object.keys(KINDS).join(', ')}.`);
        }

        const id = check.id || `${index + 1}-${check.kind}`;
        const needsExpect = !['undo', 'noPageErrors'].includes(check.kind);

        if (ids.has(id)) {
            throw new UsageError(`${where}: id ${id} is used twice.`);
        } else if (check.basis != null && !BASES.includes(check.basis)) {
            throw new UsageError(`${where}: basis is one of ${BASES.join(', ')}.`);
        } else if (needsExpect && check.expect === undefined) {
            throw new UsageError(`${where}: a ${check.kind} check needs expect.`);
        } else if (check.kind == 'text' && !isTextExpectation(check.expect)) {
            throw new UsageError(
                `${where}: a text check's expect is a string, or has only ${TEXT_EXPECTATIONS.join(
                    ', '
                )}.`
            );
        } else if (['dom', 'layout'].includes(check.kind) && !check.selector) {
            throw new UsageError(`${where}: a ${check.kind} check needs a selector.`);
        } else if (
            check.kind == 'css' &&
            check.selector !== undefined &&
            !isSelector(check.selector)
        ) {
            throw new UsageError(
                `${where}: selector is a CSS selector. Leave it out to read the element with text or textContains, or the editor itself.`
            );
        } else if (
            check.kind == 'css' &&
            check.selector === undefined &&
            !hasTextLocator(check) &&
            check.nth !== undefined &&
            check.nth !== 0
        ) {
            throw new UsageError(
                `${where}: with no selector, text, or textContains, a css check reads the editor itself, so nth can only be 0.`
            );
        } else if (check.kind == 'css' && check.selector === undefined && check.pseudo) {
            // Without a selector, the element would be the outermost one with the text, such as
            // the whole list, whose ::marker only inherits the list's font.
            throw new UsageError(
                `${where}: pseudo reads a pseudo-element of the elements selector names, so it needs a selector, such as "li" for "::marker".`
            );
        } else if (check.kind == 'css' && check.effective && check.pseudo) {
            throw new UsageError(
                `${where}: effective reads the element's text, so it can't be used with pseudo.`
            );
        } else if (
            check.kind == 'css' &&
            check.piece !== undefined &&
            (typeof check.piece != 'string' || !check.piece.trim() || check.pseudo)
        ) {
            throw new UsageError(
                `${where}: piece is the part of the element's text to read, so it's a string, and it can't be used with pseudo.`
            );
        } else if (
            check.kind == 'layout' &&
            check.within !== undefined &&
            !isSelector(check.within)
        ) {
            throw new UsageError(`${where}: within is a CSS selector for an element around it.`);
        } else if (check.kind == 'model' && !check.path == !check.where) {
            throw new UsageError(`${where}: a model check needs either path or where.`);
        } else if (
            check.kind == 'pasteSource' &&
            check.from !== undefined &&
            !PASTE_SOURCE_BASES.includes(check.from)
        ) {
            throw new UsageError(`${where}: from is one of ${PASTE_SOURCE_BASES.join(', ')}.`);
        } else if (
            check.kind == 'list' &&
            !Array.isArray(check.expect) &&
            !(check.expect && LIST_EXPECTATIONS.some(key => check.expect[key] !== undefined))
        ) {
            throw new UsageError(
                `${where}: a list check needs one of expect.${LIST_EXPECTATIONS.join(', expect.')}.`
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
        } else if (
            check.kind == 'list' &&
            check.expect.markersInside !== undefined &&
            !isSelector(check.expect.markersInside)
        ) {
            throw new UsageError(
                `${where}: markersInside is a CSS selector for the element the markers must stay inside, such as "td".`
            );
        } else if (
            check.kind == 'list' &&
            check.expect.textOnMarkerLine !== undefined &&
            check.expect.textOnMarkerLine !== true
        ) {
            throw new UsageError(`${where}: textOnMarkerLine takes true.`);
        } else if (
            check.kind == 'list' &&
            expectedListItems(check).some(item => item && item.marker !== undefined)
        ) {
            // Each item's marker field holds how the marker looks, an object no expected value
            // can match, so say where its text is.
            throw new UsageError(
                `${where}: a list item's bullet or number is markerText, as it shows, such as "1." or "•". For how the marker looks, use markersMatchText, or css with "pseudo": "::marker".`
            );
        } else if (
            [check.page, check.shadow].some(
                value => value !== undefined && typeof value != 'boolean'
            )
        ) {
            throw new UsageError(`${where}: page and shadow take true or false.`);
        } else if ((check.page || check.shadow) && !SCOPED_KINDS.includes(check.kind)) {
            throw new UsageError(
                `${where}: page and shadow go with ${SCOPED_KINDS.join(', ')} checks.`
            );
        } else if ((check.page || check.shadow) && !isSelector(check.selector)) {
            throw new UsageError(
                `${where}: with ${check.page ? 'page' : 'shadow'}, a ${
                    check.kind
                } check needs a selector for what to read${check.page ? ' on the page' : ''}.`
            );
        } else if (check.kind == 'focus' && !isFocusExpectation(check.expect)) {
            throw new UsageError(
                `${where}: a focus check's expect is { "inEditor": true | false }, { "matches": "<css>" }, or both.`
            );
        } else if (check.kind == 'received' && !isReceivedExpectation(check.expect)) {
            throw new UsageError(
                `${where}: a received check's expect has types ({ "equals" | "contains" | "notContains": ["<type>", ...] }), text, or html (each a string, or { "equals" | "contains" | "notContains" }).`
            );
        } else if (check.kind == 'opened' && !isOpenedExpectation(check.expect)) {
            throw new UsageError(
                `${where}: an opened check's expect has count (how many tabs and windows the page's script opened), url (a string, or { "equals" | "contains" | "notContains" }), or both.`
            );
        } else if (
            (check.kind == 'received' || check.kind == 'opened') &&
            check.nth !== undefined &&
            !(Number.isInteger(check.nth) && check.nth >= 0)
        ) {
            throw new UsageError(
                `${where}: nth is a whole number from 0: which ${
                    check.kind == 'received' ? 'paste event' : 'tab or window'
                }.`
            );
        }

        validateExpectValues(check, where);
        ids.add(id);

        const basis = check.basis || (HOUSE_RULE_KINDS.includes(check.kind) ? 'map' : null);
        // A css check with text finds the element by its text anywhere in the editor; with no
        // text either, it reads the editor itself (selector stays unset).
        const selector =
            check.kind == 'css' && check.selector === undefined && hasTextLocator(check)
                ? { selector: '*' }
                : {};

        // piece only makes sense for what the text shows.
        return check.piece !== undefined
            ? { ...check, ...selector, id, basis, effective: true }
            : { ...check, ...selector, id, basis };
    });
}

function isSelector(value) {
    return typeof value == 'string' && value.trim().length > 0;
}

function hasTextLocator(check) {
    return check.text !== undefined || check.textContains !== undefined;
}

// A list check's expected items, from { items: [...] } or the older plain list.
function expectedListItems(check) {
    const items = Array.isArray(check.expect) ? check.expect : check.expect && check.expect.items;
    return Array.isArray(items) ? items : [];
}

function isTextExpectation(expect) {
    const keys =
        expect && typeof expect == 'object' && !Array.isArray(expect) ? Object.keys(expect) : [];

    return (
        typeof expect == 'string' ||
        (keys.length > 0 && keys.every(key => TEXT_EXPECTATIONS.includes(key)))
    );
}

function isFocusExpectation(expect) {
    const keys =
        expect && typeof expect == 'object' && !Array.isArray(expect) ? Object.keys(expect) : [];

    return (
        keys.length > 0 &&
        keys.every(key => FOCUS_EXPECTATIONS.includes(key)) &&
        (expect.inEditor === undefined || typeof expect.inEditor == 'boolean') &&
        (expect.matches === undefined || isSelector(expect.matches))
    );
}

// types takes lists of MIME types (or one type for contains and notContains), and text and html
// take what a text check's expect does.
function isReceivedExpectation(expect) {
    const keys =
        expect && typeof expect == 'object' && !Array.isArray(expect) ? Object.keys(expect) : [];
    const types = expect && expect.types;
    const typeKeys =
        types && typeof types == 'object' && !Array.isArray(types) ? Object.keys(types) : [];
    const isTypeList = value =>
        Array.isArray(value) && value.every(type => typeof type == 'string' && type);

    return (
        keys.length > 0 &&
        keys.every(key => RECEIVED_EXPECTATIONS.includes(key)) &&
        (types === undefined ||
            (typeKeys.length > 0 &&
                typeKeys.every(key => TEXT_EXPECTATIONS.includes(key)) &&
                (types.equals === undefined || isTypeList(types.equals)) &&
                ['contains', 'notContains'].every(
                    key =>
                        types[key] === undefined ||
                        isTypeList(types[key]) ||
                        (typeof types[key] == 'string' && !!types[key])
                ))) &&
        ['text', 'html'].every(key => expect[key] === undefined || isTextExpectation(expect[key]))
    );
}

// count takes what a dom check's count does (see VALUE_FIELDS), and url what a text check's
// expect does.
function isOpenedExpectation(expect) {
    const keys =
        expect && typeof expect == 'object' && !Array.isArray(expect) ? Object.keys(expect) : [];

    return (
        keys.length > 0 &&
        keys.every(key => OPENED_EXPECTATIONS.includes(key)) &&
        (expect.url === undefined || isTextExpectation(expect.url))
    );
}

// The clipboard's rule-based source doesn't need the DevTools hook.
function needsHook(check) {
    return (
        !!KINDS[check.kind].needsHook && !(check.kind == 'pasteSource' && check.from == 'clipboard')
    );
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

    // A ::marker has no box, so marker ink is measured from pixels, after the DOM probe.
    for (let index = 0; index < domChecks.length; index++) {
        const check = domChecks[index];

        if (check.kind == 'list' && check.expect.markersInside && probes[index].found) {
            probes[index].ink = await demo.measureMarkerInk(check, probes[index].items);
        }
    }

    // Nor is a marker's text in the DOM, so it's read once, from the accessibility tree.
    const listProbes = probes.filter(
        (probe, index) => domChecks[index].kind == 'list' && probe.found
    );

    if (listProbes.length) {
        let texts = null;
        let error = null;

        try {
            texts = await demo.readMarkerTexts();
        } catch (problem) {
            error = firstLine(problem);
        }
        listProbes.forEach(probe => {
            probe.markerTextError = error;
            probe.items.forEach(item => {
                const text = texts ? texts[item.liIndex] : undefined;
                item.markerText = text === undefined ? null : text;
            });
        });
    }

    return checks.map(check => {
        const base = {
            id: check.id,
            kind: check.kind,
            basis: check.basis || null,
            target: describeTarget(check),
        };

        if (needsHook(check) && !demo.hasHook) {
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
                : evaluateDom(check, probe);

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

            const restoredState = `the editor as it was before ${undo.change || 'the last change'}`;

            results[index] = {
                ...results[index],
                pending: false,
                passed,
                blocked: !undo.compared,
                expected: wantsEmpty ? 'an empty editor after one Ctrl+Z' : restoredState,
                actual: passed
                    ? wantsEmpty
                        ? 'an empty editor'
                        : results[index].expected
                    : summary,
                summary,
                undo: {
                    change: undo.change || null,
                    htmlRestored: undo.htmlRestored,
                    modelRestored: undo.modelRestored,
                    textAfter: afterText.slice(0, 200),
                },
            };
            results[index].actual = passed
                ? wantsEmpty
                    ? 'an empty editor'
                    : restoredState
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
        } else if (probe.pieceMissing) {
            return {
                passed: false,
                missing: true,
                expected: check.expect,
                actual: null,
                summary: `${describeTarget(check)} doesn't have "${check.piece}" (it reads "${clip(
                    probe.shownText,
                    60
                )}")`,
            };
        } else if (probe.noText) {
            return {
                passed: false,
                expected: check.expect,
                actual: null,
                summary: `${describeTarget(check)} is empty, so there's no text formatting to read`,
            };
        }

        const passed = Object.keys(check.expect).every(key =>
            matchesValue(probe.style[key], check.expect[key])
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
        const problems = textProblems(text, check.expect);

        return {
            passed: problems.length == 0,
            expected: typeof check.expect == 'string' ? { equals: check.expect } : check.expect,
            actual: text,
            summary: `${describeTarget(check)} text ${
                problems.length ? problems.join(', ') : `is "${clip(text)}"`
            }`,
        };
    },

    focus(check, probe) {
        const expect = check.expect;
        const problems = [];

        if (expect.inEditor !== undefined && probe.inEditor !== expect.inEditor) {
            problems.push(expect.inEditor ? "it isn't in the editor" : "it's in the editor");
        }
        if (expect.matches !== undefined && !probe.matches) {
            problems.push(`it doesn't match ${expect.matches}`);
        }

        return {
            passed: problems.length == 0,
            expected: expect,
            actual: { element: probe.element, inEditor: probe.inEditor },
            summary: `Focus is on ${probe.element}${
                problems.length
                    ? `, but ${problems.join(', and ')}`
                    : expect.matches !== undefined
                    ? `, which matches ${expect.matches}`
                    : probe.inEditor
                    ? ', in the editor'
                    : ', outside the editor'
            }`,
        };
    },

    received(check, probe) {
        const which = describeTarget(check);

        if (!probe.found) {
            return {
                passed: false,
                missing: true,
                expected: check.expect,
                actual: null,
                summary: probe.count
                    ? `There's no paste event ${check.nth + 1}: ${probe.count} fired`
                    : 'No paste event fired',
            };
        }

        const { types, text, html } = check.expect;
        const problems = [];
        const checked = [text !== undefined && 'text', html !== undefined && 'HTML'].filter(
            Boolean
        );

        if (types) {
            toList(types.contains).forEach(type => {
                if (!probe.types.includes(type)) {
                    problems.push(`it has no ${type}`);
                }
            });
            toList(types.notContains).forEach(type => {
                if (probe.types.includes(type)) {
                    problems.push(`it has ${type}`);
                }
            });
            if (
                types.equals !== undefined &&
                [...types.equals].sort().join() != [...probe.types].sort().join()
            ) {
                problems.push(
                    `its types are ${probe.types.join(', ') || 'none'}, expected ${
                        types.equals.join(', ') || 'none'
                    }`
                );
            }
        }
        if (text !== undefined) {
            problems.push(...textProblems(probe.text, text).map(problem => `its text ${problem}`));
        }
        if (html !== undefined) {
            problems.push(...textProblems(probe.html, html).map(problem => `its HTML ${problem}`));
        }

        return {
            passed: problems.length == 0,
            expected: check.expect,
            actual: {
                types: probe.types,
                text: clip(probe.text, 200),
                htmlSha256: probe.html ? sha256(probe.html) : null,
            },
            summary: problems.length
                ? `${which}: ${problems.join('; ')}`
                : `${which} had ${probe.types.join(', ') || 'no types'}${
                      checked.length
                          ? `, and its ${checked.join(' and ')} ${
                                checked.length > 1 ? 'were' : 'was'
                            } as expected`
                          : ', as expected'
                  }`,
        };
    },

    opened(check, probe) {
        const { count, url } = check.expect;
        const tab = check.nth !== undefined ? `tab ${check.nth + 1}` : 'the last tab';
        const tabs = number => `${number} ${number == 1 ? 'tab' : 'tabs'}`;
        const problems = [];
        const said = [];

        if (count !== undefined) {
            if (matchesValue(probe.count, count)) {
                said.push(`the page opened ${tabs(probe.count)}`);
            } else {
                problems.push(
                    `the page opened ${tabs(probe.count)}, expected ${describeWanted(count)}`
                );
            }
        }
        if (url !== undefined && !probe.tab) {
            // A wrong count already says how many tabs the page opened.
            if (problems.length) {
                problems[problems.length - 1] += ', so there is no address to compare';
            } else {
                problems.push(
                    `${
                        probe.count ? `there's no ${tab}` : 'the page opened no tab'
                    }, so there is no address to compare`
                );
            }
        } else if (url !== undefined) {
            const urlProblems = textProblems(probe.tab.url, url);

            problems.push(...urlProblems.map(problem => `${tab}'s address ${problem}`));
            if (!urlProblems.length) {
                said.push(`${tab} was at ${probe.tab.url}`);
            }
        }

        const sentence = parts => parts.join(', and ').replace(/^./, first => first.toUpperCase());

        return {
            passed: problems.length == 0,
            expected: check.expect,
            actual: { count: probe.count, url: probe.tab ? probe.tab.url : null },
            summary: problems.length ? sentence(problems) : `${sentence(said)}, as expected`,
        };
    },

    dom(check, probe) {
        const expect = check.expect;
        const problems = [];

        if (expect.count !== undefined && !matchesValue(probe.count, expect.count)) {
            problems.push(`${probe.count} found, expected ${describeWanted(expect.count)}`);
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

        if (
            probe.markerTextError &&
            (expectedItems || []).some(wanted => wanted.markerText !== undefined)
        ) {
            return {
                passed: null,
                blocked: true,
                expected: expect,
                actual: null,
                summary: `Couldn't read the list markers' text: ${probe.markerTextError}`,
            };
        }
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
                    matchesValue(item[key], wanted[key]) ||
                    (key == 'text' && matchesValue(item.rawText, wanted[key]));

                if (!matches) {
                    problems.push(
                        `item ${index + 1} ${key} is ${
                            key == 'markerText' ? JSON.stringify(item[key]) : item[key]
                        }, expected ${
                            key == 'markerText'
                                ? JSON.stringify(wanted[key])
                                : describeWanted(wanted[key])
                        }`
                    );
                }
            });
        });

        // A relational check: each bullet or number looks like its own item's text.
        let uncompared = [];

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
            // Text that sits right in its li shows the li's own style, as its marker does (nothing
            // in the editor styles ::marker), so those items can't fail.
            uncompared = items
                .map((item, index) => (item.textHolder == 'li' ? index + 1 : null))
                .filter(index => index !== null);
        }

        if (expect.textOnMarkerLine) {
            if (!items.some(item => item.textOnMarkerLine !== null)) {
                problems.push('no list item has text');
            }
            items.forEach((item, index) => {
                if (item.textOnMarkerLine === false) {
                    problems.push(
                        `item ${index + 1} ("${clip(item.text, 20)}") starts ${
                            item.textDrop
                        }px below its marker's line`
                    );
                }
            });
        }

        if (expect.markersInside) {
            const measured = (probe.ink || []).filter(ink => ink.hasAncestor);

            if (!measured.length) {
                problems.push(`no list item is inside a ${expect.markersInside}`);
            }
            measured.forEach(ink => {
                const label = `item ${ink.index + 1} ("${clip(ink.text, 20)}")`;

                if (ink.error) {
                    problems.push(`${label}: ${ink.error}`);
                } else if (!ink.inkPixels) {
                    problems.push(
                        `${label} shows no marker ink${
                            ink.otherInk && ink.otherInk.length
                                ? ` (the ink there belongs to ${ink.otherInk.join(', ')})`
                                : ''
                        }`
                    );
                } else if (ink.inkLeft < ink.innerLeft - 0.5) {
                    problems.push(
                        `${label}'s marker ink starts ${round1(
                            ink.innerLeft - ink.inkLeft
                        )}px left of its ${expect.markersInside}'s inner edge`
                    );
                } else if (ink.inkRight > ink.innerRight + 0.5) {
                    problems.push(
                        `${label}'s marker ink ends ${round1(
                            ink.inkRight - ink.innerRight
                        )}px right of its ${expect.markersInside}'s inner edge`
                    );
                }
            });
        }

        return {
            passed: problems.length == 0,
            expected: expect,
            actual: expect.markersInside ? { items, markers: probe.ink || [] } : items,
            // Why every item's markerText is null, when rooster couldn't read the markers' text.
            ...(probe.markerTextError ? { markerTextError: probe.markerTextError } : {}),
            summary: `List items (${items
                .map(item => `${item.level}:${clip(item.text, 20)}`)
                .join(', ')})${markerGapNote(expect, probe)}${
                problems.length ? `: ${problems.join('; ')}` : ', as expected'
            }${uncomparedNote(uncompared, items.length)}`,
        };
    },

    table(check, probe) {
        if (!probe.found) {
            return missing(check);
        }

        const expect = check.expect;
        const problems = [];

        if (expect.rows !== undefined && !matchesValue(probe.rows, expect.rows)) {
            problems.push(`${probe.rows} rows, expected ${describeWanted(expect.rows)}`);
        }
        if (expect.columns !== undefined && !matchesValue(probe.columns, expect.columns)) {
            problems.push(`${probe.columns} columns, expected ${describeWanted(expect.columns)}`);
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
        } else if (probe.noAncestor) {
            return {
                passed: false,
                missing: true,
                expected: check.expect,
                actual: null,
                summary: `${describeTarget(check)} has no ${check.within} around it${
                    check.page ? '' : ' in the editor'
                }`,
            };
        }

        const expect = check.expect;
        const tolerance = check.tolerance !== undefined ? check.tolerance : 1;
        const slack = Math.max(2, tolerance);
        const centered = Math.abs(probe.leftGap - probe.rightGap) <= slack && probe.leftGap > slack;
        const problems = [];

        ['leftGap', 'rightGap', 'topGap', 'width', 'height'].forEach(key => {
            if (expect[key] !== undefined && !matchesValue(probe[key], expect[key], tolerance)) {
                problems.push(
                    `${key} is ${probe[key]}px, expected ${describeWanted(
                        expect[key],
                        'px',
                        check.tolerance
                    )}`
                );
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
            summary: problems.length
                ? `${describeTarget(check)}${
                      check.within ? ` (in its ${check.within})` : ''
                  }: ${problems.join('; ')}`
                : `${describeTarget(check)} ${describeLayout(check, probe)}, as expected`,
        };
    },

    image(check, probe) {
        const expect = check.expect;
        const problems = [];

        if (expect.count !== undefined && !matchesValue(probe.count, expect.count)) {
            problems.push(`${probe.count} images, expected ${describeWanted(expect.count)}`);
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
            if (expect[key] !== undefined && !matchesValue(probe[key], expect[key])) {
                problems.push(`${key} is ${probe[key]}, expected ${describeWanted(expect[key])}`);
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

// Looked up through a Map, so a check's kind can only ever find one of the evaluators above.
const EVALUATOR_BY_KIND = new Map(Object.entries(EVALUATORS));

function evaluateDom(check, probe) {
    const evaluate = EVALUATOR_BY_KIND.get(check.kind);

    if (typeof evaluate != 'function') {
        throw new Error(`rooster has no way to evaluate a ${check.kind} check.`);
    }

    return evaluate(check, probe);
}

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

    if (expect.count !== undefined && !matchesValue(nodes.length, expect.count)) {
        problems.push(`${nodes.length} found, expected ${describeWanted(expect.count)}`);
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

/**
 * from "path" (the default): the path inferred from the processors the editor installed.
 * "editor": RoosterJS's detection rules on what the editor got, which can tell excelDesktop from
 * excelOnline. "clipboard": the same rules on the clipboard as the page received it, which needs
 * no DevTools hook but says only which path a build with those rules would take.
 */
function evaluatePasteSource(check, paste) {
    const info = paste && paste.pasteSource ? paste.pasteSource : null;
    const from = check.from || 'path';
    const rule = info && info.rules ? info.rules[from] : null;
    const source = from == 'path' ? (info ? info.source : null) : rule ? rule.source : null;
    const evidence =
        from == 'path'
            ? info
                ? info.evidence
                : 'no paste seen'
            : rule
            ? `by RoosterJS's rules on the ${from == 'editor' ? "editor's inputs" : 'clipboard'}: ${
                  rule.because
              }`
            : `the ${from} rules weren't recorded`;
    const label = from == 'path' ? 'The paste took the' : `RoosterJS's rules give the ${from} the`;

    return {
        passed: source === check.expect,
        expected: check.expect,
        actual: source,
        summary: `${label} ${source || 'unknown'} path${
            source === check.expect ? '' : `; expected ${check.expect}`
        } (${evidence})`,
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
 * What's wrong with text for a text expectation, a string it equals or { equals, contains,
 * notContains }, as phrases; none when it matches.
 */
function textProblems(text, expected) {
    const expect = typeof expected == 'string' ? { equals: expected } : expected;
    const problems = [];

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

    return problems;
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

    const scope = `${check.page ? ' on the page' : ''}${check.shadow ? ' (shadow roots too)' : ''}`;

    switch (check.kind) {
        case 'css':
            return `${check.selector || 'Editor'}${textPart}${check.pseudo || ''}${
                check.piece !== undefined
                    ? `'s text "${check.piece}"`
                    : check.effective
                    ? "'s text"
                    : ''
            }${scope}`;
        case 'dom':
        case 'layout':
            return `${check.selector}${textPart}${scope}`;
        case 'text':
            return check.selector ? `${check.selector}${textPart}${scope}` : 'Editor';
        case 'list':
            return check.selector ? `Lists in ${check.selector}` : 'Lists';
        case 'table':
            return `Table ${(check.nth || 0) + 1}`;
        case 'image':
            return `${check.selector || 'img'} ${(check.nth || 0) + 1}`;
        case 'model':
            return check.path || `where ${JSON.stringify(check.where)}`;
        case 'focus':
            return 'Focus';
        case 'received':
            return check.nth !== undefined
                ? `Paste event ${check.nth + 1}`
                : 'The last paste event';
        case 'opened':
            return check.nth !== undefined
                ? `Tab ${check.nth + 1} the page opened`
                : 'The last tab the page opened';
        default:
            return check.kind;
    }
}

/**
 * Summarize computed style values (or expected ones, which can be ranges or lists), writing four
 * sides as a CSS shorthand when they're all there.
 */
function describeStyle(style) {
    const keys = Object.keys(style);
    const sides = ['Top', 'Right', 'Bottom', 'Left'];
    const shorthand = ['padding', 'margin'].find(name =>
        sides.every(side => keys.includes(name + side) && typeof style[name + side] == 'string')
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
        value: keys.map(key => describeWanted(style[key])).join(', '),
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

// How a check's basis prints next to a failure.
function basisLabel(check) {
    return check.basis || 'no basis';
}

/**
 * An expected value can be exact, a range { "min": a, "max": b } (either end, as a number or a px
 * value such as "12px"), or a list of acceptable values, each exact or a range. tolerance applies
 * to exact numbers only.
 */
function matchesValue(actual, wanted, tolerance = 0) {
    if (Array.isArray(wanted)) {
        return wanted.some(option => matchesValue(actual, option, tolerance));
    } else if (isRange(wanted)) {
        const value = toNumber(actual);

        return (
            value !== null &&
            (wanted.min === undefined || value >= toNumber(wanted.min)) &&
            (wanted.max === undefined || value <= toNumber(wanted.max))
        );
    } else if (typeof wanted == 'number' && typeof actual == 'number') {
        return Math.abs(actual - wanted) <= tolerance;
    }

    return actual === wanted;
}

function isRange(value) {
    return (
        !!value &&
        typeof value == 'object' &&
        !Array.isArray(value) &&
        Object.keys(value).length > 0 &&
        Object.keys(value).every(key => key == 'min' || key == 'max')
    );
}

// 12, "12", and "12.5px" are numbers; anything else isn't.
function toNumber(value) {
    if (typeof value == 'number') {
        return value;
    }

    const match = typeof value == 'string' && /^\s*(-?\d+(?:\.\d+)?)(px)?\s*$/.exec(value);
    return match ? parseFloat(match[1]) : null;
}

function describeWanted(wanted, unit = '', tolerance = 0) {
    const end = value => (typeof value == 'number' ? `${value}${unit}` : String(value));

    if (Array.isArray(wanted)) {
        return `one of ${wanted.map(option => describeWanted(option, unit, tolerance)).join(', ')}`;
    } else if (isRange(wanted)) {
        return wanted.min !== undefined && wanted.max !== undefined
            ? `between ${end(wanted.min)} and ${end(wanted.max)}`
            : wanted.min !== undefined
            ? `at least ${end(wanted.min)}`
            : `at most ${end(wanted.max)}`;
    } else if (typeof wanted == 'number' && tolerance > 0) {
        // A tolerance widens an exact number, so say how far.
        return `${end(wanted)} ± ${end(tolerance)} (${end(round1(wanted - tolerance))} to ${end(
            round1(wanted + tolerance)
        )})`;
    }

    return end(wanted);
}

/**
 * Throws unless wanted is a value, a list of values, or a range with number ends, min <= max.
 */
function validateWanted(wanted, where) {
    if (Array.isArray(wanted)) {
        if (!wanted.length || wanted.some(option => Array.isArray(option))) {
            throw new UsageError(`${where} must be a value, a list of values, or { min, max }.`);
        }
        wanted.forEach(option => validateWanted(option, where));
    } else if (wanted && typeof wanted == 'object') {
        const ends = ['min', 'max'].filter(key => wanted[key] !== undefined);

        if (
            !isRange(wanted) ||
            ends.some(key => toNumber(wanted[key]) === null) ||
            (ends.length == 2 && toNumber(wanted.min) > toNumber(wanted.max))
        ) {
            throw new UsageError(
                `${where} must be a value, a list of values, or { min, max } with number ends.`
            );
        }
    }
}

// The expected values each kind compares, which can be ranges or lists.
const VALUE_FIELDS = {
    layout: ['leftGap', 'rightGap', 'topGap', 'width', 'height'],
    table: ['rows', 'columns'],
    dom: ['count'],
    opened: ['count'],
    image: ['count', 'width', 'height', 'naturalWidth', 'naturalHeight'],
    model: ['count'],
};

function validateExpectValues(check, where) {
    const expect = check.expect;

    if (!expect || typeof expect != 'object') {
        return;
    } else if (check.kind == 'css') {
        Object.keys(expect).forEach(key => validateWanted(expect[key], `${where}: ${key}`));
    } else if (check.kind == 'list') {
        (Array.isArray(expect) ? expect : expect.items || []).forEach((item, index) =>
            Object.keys(item || {}).forEach(key =>
                validateWanted(item[key], `${where}: item ${index + 1} ${key}`)
            )
        );
    } else {
        (VALUE_FIELDS[check.kind] || []).forEach(key =>
            validateWanted(expect[key], `${where}: ${key}`)
        );
    }
}

function clip(text, length = 60) {
    const value = String(text);
    return value.length > length ? value.slice(0, length - 1) + '…' : value;
}

function round1(value) {
    return Math.round(value * 10) / 10;
}

// What a passing layout check measured: only the values it asserts (both side gaps for centered).
function describeLayout(check, probe) {
    const expect = check.expect || {};
    const of = check.within ? ` of its ${check.within}` : check.page ? ' of the window' : '';
    const gaps = [];
    const parts = [];

    if (expect.leftGap !== undefined || expect.centered !== undefined) {
        gaps.push(`${probe.leftGap}px from the left`);
    }
    if (expect.rightGap !== undefined || expect.centered !== undefined) {
        gaps.push(`${probe.rightGap}px from the right`);
    }
    if (expect.topGap !== undefined) {
        gaps.push(`${probe.topGap}px from the top`);
    }
    if (gaps.length) {
        parts.push(
            `sits ${gaps.slice(0, -1).join(', ')}${gaps.length > 1 ? ' and ' : ''}${
                gaps[gaps.length - 1]
            }${of}`
        );
    }
    if (expect.centered) {
        parts.push('is centered');
    }
    if (expect.width !== undefined) {
        parts.push(`is ${probe.width}px wide`);
    }
    if (expect.height !== undefined) {
        parts.push(`is ${probe.height}px tall`);
    }

    return parts.length
        ? parts.join(', ')
        : `sits ${probe.leftGap}px from the left and ${probe.rightGap}px from the right${of}`;
}

// For markersInside: the smallest gap between any marker's ink and its ancestor's inner edges.
function markerGapNote(expect, probe) {
    const measured = (probe.ink || []).filter(ink => ink.hasAncestor && ink.inkPixels);

    if (!expect.markersInside || !measured.length) {
        return '';
    }

    const gap = Math.min(
        ...measured.map(ink => Math.min(ink.inkLeft - ink.innerLeft, ink.innerRight - ink.inkRight))
    );

    return gap >= 0
        ? `; ${measured.length} markers' ink stays at least ${round1(gap)}px inside their ${
              expect.markersInside
          }`
        : '';
}

/**
 * For markersMatchText: the items that can't fail it, because their text sits right in the li
 * (uncompared holds their 1-based numbers out of total items).
 */
function uncomparedNote(uncompared, total) {
    if (!uncompared.length) {
        return '';
    } else if (uncompared.length == total) {
        return `. No item can fail markersMatchText: ${
            total == 1 ? "the item's" : "each one's"
        } text sits right in its li, which styles the text and its marker alike`;
    }

    const last = uncompared[uncompared.length - 1];
    const which =
        uncompared.length == 1
            ? `Item ${last}`
            : `Items ${uncompared.slice(0, -1).join(', ')} and ${last}`;

    return `. ${which} can't fail markersMatchText: ${
        uncompared.length == 1 ? 'its' : 'their'
    } text sits right in the li, which styles the text and its marker alike`;
}

module.exports = {
    FIELDS,
    KINDS,
    BASES,
    normalizeChecks,
    readChecksFile,
    startChecks,
    finishChecks,
    verdictOf,
    basisLabel,
    findMismatch,
    describeStyle,
};
