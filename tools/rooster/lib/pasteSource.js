'use strict';

/**
 * PastePlugin doesn't report which source getDocumentSource picked, but each source's path
 * installs its own processors and parsers on the beforePaste event. This infers the source from
 * those function names, which the demo build keeps (it isn't minified). The names come from
 * packages/roosterjs-content-model-plugins/lib/paste/ (processPastedContentFromWordDesktop.ts,
 * processPastedContentWacComponents.ts, processPastedContentFromExcel.ts,
 * processPastedContentFromPowerPoint.ts, processPastedContentFromOneNote.ts, and PastePlugin.ts).
 */
const SIGNATURES = [
    {
        source: 'wordDesktop',
        evidence: names =>
            pick(names.additionalFormatParsers.container, 'wordContainerParser') ||
            pick(names.additionalFormatParsers.block, 'adjustPercentileLineHeight'),
    },
    {
        source: 'wacComponents',
        evidence: names =>
            names.processorOverride.li == 'wacLiElementProcessor'
                ? 'processorOverride.li = wacLiElementProcessor'
                : names.processorOverride.element == 'wacElementProcessor'
                ? 'processorOverride.element = wacElementProcessor'
                : null,
    },
    {
        source: 'excel',
        evidence: names =>
            names.processorOverride.child == 'childProcessor'
                ? 'processorOverride.child = childProcessor'
                : null,
    },
    {
        source: 'oneNoteDesktop',
        evidence: names =>
            names.processorOverride.ol == 'processOrderedList'
                ? 'processorOverride.ol = processOrderedList'
                : null,
    },
    {
        source: 'powerPointDesktop',
        evidence: names =>
            pick(names.additionalFormatParsers.block, 'removeNegativeTextIndentParser'),
    },
    {
        source: 'googleSheets',
        evidence: names =>
            (names.additionalAllowedTags || []).includes('google-sheets-html-origin')
                ? 'additionalAllowedTags has google-sheets-html-origin'
                : null,
    },
];

function pick(list, name) {
    return Array.isArray(list) && list.includes(name) ? `parser ${name}` : null;
}

// RoosterJS's own detection, copied from getDocumentSource and the validators beside it in
// packages/roosterjs-content-model-plugins/lib/paste/pasteSourceValidations/ as of cc69e7f, in the
// same order: the first rule that matches wins. singleImage is left out because PastePlugin never
// asks for it, and Word's Safari-only rule because rooster drives Edge and Chrome. A build with
// different rules can disagree; the inferred path is still what that build did.
const WORD_NAMESPACE = 'urn:schemas-microsoft-com:office:word';
const EXCEL_NAMESPACE = 'urn:schemas-microsoft-com:office:excel';
const WAC_CLASSES = [
    'TableInsertRowGapBlank',
    'TableColumnResizeHandle',
    'TableCellTopBorderHandle',
    'TableCellLeftBorderHandle',
    'TableHoverColumnHandle',
    'TableHoverRowHandle',
];
// WAC_IDENTIFY_SELECTOR in plugins/paste/WacComponents/constants.ts.
const WAC_IDENTIFY_SELECTOR = [
    'ul[class^="BulletListStyle"]>.OutlineElement',
    'ol[class^="NumberListStyle"]>.OutlineElement',
    'span.WACImageContainer',
    'span.WACImageBorder',
    '.CommentHighlightRest',
    '.CommentHighlightClicked',
    ...WAC_CLASSES.map(name => `table div[class^="${name}"]`),
].join(',');
const RULES = [
    {
        source: 'wordDesktop',
        test: facts =>
            facts.htmlAttributes['xmlns:w'] == WORD_NAMESPACE
                ? `<html> has xmlns:w="${WORD_NAMESPACE}"`
                : facts.htmlAttributes.ProgId == 'Word.Document'
                ? 'ProgId is Word.Document'
                : null,
    },
    {
        source: 'excelDesktop',
        test: facts =>
            facts.htmlAttributes['xmlns:x'] == EXCEL_NAMESPACE
                ? `<html> has xmlns:x="${EXCEL_NAMESPACE}"`
                : null,
    },
    {
        source: 'excelOnline',
        test: facts =>
            facts.htmlAttributes.ProgId == 'Excel.Sheet' &&
            facts.htmlAttributes['xmlns:x'] === undefined
                ? 'ProgId is Excel.Sheet, with no xmlns:x'
                : null,
    },
    {
        source: 'powerPointDesktop',
        test: facts =>
            facts.htmlAttributes.ProgId == 'PowerPoint.Slide' ? 'ProgId is PowerPoint.Slide' : null,
    },
    {
        source: 'wacComponents',
        test: facts =>
            facts.hasWacElements ? 'it has Word Online markup (WAC_IDENTIFY_SELECTOR)' : null,
    },
    {
        source: 'googleSheets',
        test: facts =>
            facts.hasGoogleSheetsOrigin ? 'it has a <google-sheets-html-origin> element' : null,
    },
    {
        source: 'excelNonNativeEvent',
        test: facts =>
            (facts.clipboardTypes || []).includes('web data/shadow-workbook') &&
            (facts.firstLevelTags || []).join() == 'TABLE'
                ? 'web data/shadow-workbook, with one table'
                : null,
    },
    {
        source: 'oneNoteDesktop',
        test: facts =>
            facts.htmlAttributes.ProgId == 'OneNote.File' ? 'ProgId is OneNote.File' : null,
    },
];

// The paste path names rooster infers, for getDocumentSource names it can't tell apart: every
// Excel source installs the same processors.
const INFERRED_SOURCE = {
    excelDesktop: 'excel',
    excelOnline: 'excel',
    excelNonNativeEvent: 'excel',
};

// Sources a Ctrl+V on the demo can't reach, and why.
const UNREACHABLE_SOURCES = {
    excelNonNativeEvent:
        "a Ctrl+V paste event doesn't carry Excel's web data/shadow-workbook format; this source is for apps that read the clipboard themselves",
    googleSheets:
        "the demo's DOMPurify setup (demo/scripts/utils/trustedHTMLHandler.ts) removes <google-sheets-html-origin> before detection runs",
};

/**
 * Apply RULES to the inputs getDocumentSource reads: htmlAttributes (the <html> attributes plus
 * each <meta name>'s content), clipboardTypes, firstLevelTags, and whether the HTML has Word Online
 * markup or a Google Sheets element. Returns { source, because }.
 */
function ruleSource(facts) {
    for (const rule of RULES) {
        const because = rule.test({ ...facts, htmlAttributes: facts.htmlAttributes || {} });

        if (because) {
            return { source: rule.source, because };
        }
    }

    return { source: 'default', because: 'no source rule matches' };
}

/**
 * The inferred path, plus RoosterJS's rules on what the editor got (from beforePaste; needs the
 * DevTools hook) and on the clipboard as the page received it (needs nothing), with notes saying
 * why they disagree.
 */
function describePasteSource(inferred, beforePaste, clipboardFacts) {
    const editorFacts = beforePaste
        ? {
              htmlAttributes: beforePaste.htmlAttributes || {},
              clipboardTypes: beforePaste.clipboardTypes || [],
              firstLevelTags: beforePaste.htmlFirstLevelChildTags || [],
              hasWacElements: !!(beforePaste.fragmentHas && beforePaste.fragmentHas.wacElements),
              hasGoogleSheetsOrigin: !!(
                  beforePaste.fragmentHas && beforePaste.fragmentHas.googleSheetsOrigin
              ),
          }
        : null;
    const rules = {
        editor: editorFacts ? ruleSource(editorFacts) : null,
        clipboard: !clipboardFacts
            ? null
            : clipboardFacts.unavailable
            ? {
                  source: null,
                  because: `rooster couldn't read the clipboard's HTML: ${clipboardFacts.unavailable}`,
              }
            : ruleSource(clipboardFacts),
    };
    const notes = [];
    const { editor, clipboard } = rules;

    if (
        editor &&
        inferred.source &&
        (INFERRED_SOURCE[editor.source] || editor.source) != inferred.source
    ) {
        notes.push(
            `The processors say ${inferred.source}, but rooster's copy of RoosterJS's rules gives ${editor.source} for what the editor got (${editor.because}), so this build's rules may differ.`
        );
    }
    if (editor && clipboard && clipboard.source && editor.source != clipboard.source) {
        const lost = whatWasLost(clipboardFacts, editorFacts);

        notes.push(
            `By the rules the clipboard is ${clipboard.source} (${
                clipboard.because
            }), but the editor got ${editor.source}${
                lost.length
                    ? `: the editor's input has no ${lost.join(
                          ' or '
                      )}, so something between the paste event and detection removed it (in the demo, its DOMPurify step in demo/scripts/utils/trustedHTMLHandler.ts)`
                    : ''
            }.`
        );
    }

    return { ...inferred, rules, notes };
}

// What the clipboard had for detection that the editor's input doesn't.
function whatWasLost(clipboardFacts, editorFacts) {
    const lost = ['xmlns:w', 'xmlns:x', 'ProgId']
        .filter(
            name =>
                clipboardFacts.htmlAttributes[name] !== undefined &&
                editorFacts.htmlAttributes[name] === undefined
        )
        .map(name => (name == 'ProgId' ? '<meta name="ProgId">' : `${name} on <html>`));

    if (clipboardFacts.hasWacElements && !editorFacts.hasWacElements) {
        lost.push('Word Online markup');
    }
    if (clipboardFacts.hasGoogleSheetsOrigin && !editorFacts.hasGoogleSheetsOrigin) {
        lost.push('<google-sheets-html-origin>');
    }

    return lost;
}

/**
 * @param beforePaste What the beforePaste observer recorded, or null without the DevTools hook.
 * @returns { source, inferred: true, evidence }. source is null when it can't be told.
 */
function inferPasteSource(beforePaste) {
    if (!beforePaste) {
        return {
            source: null,
            inferred: true,
            evidence: 'No beforePaste event was seen, so the paste path is unknown.',
        };
    }

    const names = {
        processorOverride: beforePaste.processorOverride || {},
        additionalFormatParsers: beforePaste.additionalFormatParsers || {},
        additionalAllowedTags: beforePaste.additionalAllowedTags || [],
    };

    for (const signature of SIGNATURES) {
        const evidence = signature.evidence(names);

        if (evidence) {
            return { source: signature.source, inferred: true, evidence };
        }
    }

    return {
        source: 'default',
        inferred: true,
        evidence: 'No source-specific processors or parsers were installed.',
    };
}

module.exports = {
    inferPasteSource,
    ruleSource,
    describePasteSource,
    INFERRED_SOURCE,
    UNREACHABLE_SOURCES,
    WAC_IDENTIFY_SELECTOR,
};
