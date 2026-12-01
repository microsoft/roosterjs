'use strict';

/**
 * Word Online paste keeps a table cell's inline padding (#3485).
 *
 * Steps (run by ../../runCase.js): open the demo, focus the empty editor, put fixture.html on the
 * clipboard as text/html, press Ctrl+V, wait for the target cells, and read their computed padding.
 */
module.exports = {
    id: 'word-online-table-padding',
    summary: 'Pasting Word Online content keeps the inline padding of table cells.',
    source: {
        pr: 3485,
        test: 'packages/roosterjs-content-model-plugins/test/paste/e2e/cmPasteFromWacTest.ts',
        testName:
            'Preserve Word Online table padding and explicitly sized superscripts and subscripts',
    },

    // The rawHtml from the test above, de-indented. Its Word Online list markup
    // (ul.BulletListStyle1 > li.OutlineElement) matches WAC_IDENTIFY_SELECTOR, so
    // getDocumentSource picks 'wacComponents'.
    fixture: 'fixture.html',

    // processPastedContentWacComponents installs this processor at both commits. A paste that
    // doesn't take the Word Online path can't test this case, so the run reports blocked.
    pastePath: {
        source: 'wacComponents',
        processorOverride: 'li',
        processorName: 'wacLiElementProcessor',
    },

    shorthand: 'padding',
    checks: [
        {
            // The test's first cell assertion. padding:0 equals the default, so before #3485 the
            // paste dropped it and the cell fell back to the browser's default td padding.
            selector: 'td',
            text: 'Owner',
            expectedStyle: {
                paddingTop: '0px',
                paddingRight: '0px',
                paddingBottom: '0px',
                paddingLeft: '0px',
            },
        },
        {
            selector: 'td',
            text: 'Plain cell',
            expectedStyle: {
                paddingTop: '2px',
                paddingRight: '3px',
                paddingBottom: '2px',
                paddingLeft: '3px',
            },
        },
    ],

    // verify reports "verified" only when the base fails for this reason and the candidate passes.
    expectedBaseFailure: 'style-mismatch',
};
