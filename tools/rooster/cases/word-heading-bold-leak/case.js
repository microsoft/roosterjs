'use strict';

/**
 * A bold Word heading doesn't make the paragraphs after it bold (#3484).
 * Calibrates the dom check (which elements the paste created), css on a pseudo-element (a list
 * marker), and css with effective (what the text shows). Before the fix, a Word list item's
 * format (here a numbered h3's bold) leaked into every later paragraph and table cell, so "Body
 * after subsection", "Table body", and "Body after table" came out wrapped in <b>, while the
 * heading's own bold, and so its number's, was lost. RoosterJS puts that <b> inside the span, so
 * the span's own fontWeight reads 400 on both builds; only its text's weight shows the leak.
 */
module.exports = {
    id: 'word-heading-bold-leak',
    summary: 'Pasting Word headings keeps their bold out of the paragraphs that follow.',
    calibrates: ['dom', 'css ::marker', 'css effective'],
    source: {
        pr: 3484,
        test: 'packages/roosterjs-content-model-plugins/test/paste/e2e/cmPasteFromWordTest.ts',
        testName: 'E2E isolate Word list fonts from following paragraphs and tables',
    },

    proof: {
        base: '5da49805b6cceb77c8b037731223832365b17692',
        candidate: 'c785db6887add2d5a3357f245bb814e110356767',
    },

    // The test's clipboard, from the sample library.
    sample: '../../samples/paste/word-desktop-list-fonts.json',
    pasteSource: 'wordDesktop',

    checks: [
        {
            // Only "Lead:", "Bold lead:", and "Owner" are bold in the source.
            id: 'bold-elements',
            kind: 'dom',
            selector: 'b',
            expect: { count: 3 },
        },
        {
            id: 'body-not-bold',
            kind: 'dom',
            selector: 'b',
            text: 'Body after subsection',
            expect: { count: 0 },
        },
        {
            // A guard: the bold the source asked for is still there.
            id: 'lead-stays-bold',
            kind: 'dom',
            selector: 'b',
            text: 'Lead:',
            expect: { count: 1 },
        },
        {
            // The numbered h3 "Subsection" is bold, and so is its "1.1.1" marker.
            id: 'subsection-marker-bold',
            kind: 'css',
            selector: 'li',
            textContains: 'Subsection',
            pseudo: '::marker',
            expect: { fontWeight: '700' },
        },
        {
            // What a reader sees: the body text's own weight, through any <b> inside the span.
            id: 'body-text-not-bold',
            kind: 'css',
            selector: 'span',
            text: 'Body after subsection',
            effective: true,
            expect: { fontWeight: '400' },
        },
    ],

    expectedBaseFailures: [
        'bold-elements',
        'body-not-bold',
        'subsection-marker-bold',
        'body-text-not-bold',
    ],
};
