import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived Word-marked paragraph/table control, not a native clipboard capture.
 * The selection history contract is shared with non-Word content.
 */
export const wordSnapshotSelectionClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Paragraph alpha bravo\nTable alpha bravo\nEnd guard',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body><!--StartFragment--><p>Paragraph alpha bravo</p>' +
        '<table><tbody><tr><td><p>Table alpha bravo</p></td></tr></tbody></table>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
