'use strict';

/**
 * Word Online paste keeps a table cell's inline padding (#3485).
 * Calibrates the css check: computed styles of a pasted element.
 */
module.exports = {
    id: 'word-online-table-padding',
    summary: 'Pasting Word Online content keeps the inline padding of table cells.',
    calibrates: 'css',
    source: {
        pr: 3485,
        test: 'packages/roosterjs-content-model-plugins/test/paste/e2e/cmPasteFromWacTest.ts',
        testName:
            'Preserve Word Online table padding and explicitly sized superscripts and subscripts',
    },

    // The fix's parent (known bad) and the fix (known good). rooster selftest verifies these.
    proof: {
        base: 'c785db6887add2d5a3357f245bb814e110356767',
        candidate: '69bbe67c91f202654f738889e1887a60c961f841',
    },

    // The rawHtml from the test above, de-indented. Its Word Online list markup
    // (ul.BulletListStyle1 > li.OutlineElement) matches WAC_IDENTIFY_SELECTOR, so
    // getDocumentSource picks wacComponents.
    sample: 'fixture.html',

    // A paste that doesn't take the Word Online path can't test this case, so the run is blocked.
    pasteSource: 'wacComponents',

    checks: [
        {
            // The test's first cell assertion. padding:0 equals the default, so before #3485 the
            // paste dropped it and the cell fell back to the browser's default td padding.
            id: 'owner-padding',
            kind: 'css',
            selector: 'td',
            text: 'Owner',
            expect: {
                paddingTop: '0px',
                paddingRight: '0px',
                paddingBottom: '0px',
                paddingLeft: '0px',
            },
        },
        {
            id: 'plain-cell-padding',
            kind: 'css',
            selector: 'td',
            text: 'Plain cell',
            expect: {
                paddingTop: '2px',
                paddingRight: '3px',
                paddingBottom: '2px',
                paddingLeft: '3px',
            },
        },
    ],

    // verify says "verified" only when the base fails exactly these checks and the candidate
    // passes every check.
    expectedBaseFailures: ['owner-padding'],
};
