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

module.exports = { inferPasteSource };
