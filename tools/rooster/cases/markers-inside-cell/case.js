'use strict';

/**
 * A numbered list pasted into a table cell keeps its numbers inside the cell.
 * Calibrates list markersInside, which measures each marker's ink from pixels: a ::marker has no
 * box, so no DOM or layout check can see one hang outside its cell. There's no fixed bug of this
 * kind among the paste fixes used here, so the known-bad build is current master with
 * planted.patch applied to its disposable copy (never committed): lists in table cells lose their
 * indent, so their numbers hang outside the cell while each list item's own box stays inside it.
 * The layout check shows that second part: it passes on both builds.
 */
module.exports = {
    id: 'markers-inside-cell',
    summary: 'A numbered list pasted into a table cell keeps its numbers inside the cell.',
    calibrates: ['list markersInside'],
    source: { planted: 'planted.patch' },

    proof: {
        base: 'cc69e7f357dc61f523eb000944aed67c1cb8281d',
        basePatch: 'planted.patch',
        candidate: 'cc69e7f357dc61f523eb000944aed67c1cb8281d',
    },

    // A Word list in a table cell, from the sample library (text masked as ■).
    sample: '../../samples/paste/word-desktop-bullets-cm-margins.json',
    pasteSource: 'wordDesktop',

    checks: [
        {
            id: 'numbers-in-cell',
            kind: 'list',
            expect: { markersInside: 'td' },
        },
        {
            // A guard: each list item's own box stays inside the cell on both builds.
            id: 'items-in-cell',
            kind: 'layout',
            selector: 'li',
            within: 'td',
            expect: { leftGap: { min: 0 } },
        },
    ],

    expectedBaseFailures: ['numbers-in-cell'],
};
