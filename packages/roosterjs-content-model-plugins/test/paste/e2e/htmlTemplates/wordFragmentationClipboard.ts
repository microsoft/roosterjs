import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived PAP paragraph and TAP row fragmentation, not a native capture.
 * The two acceptance axes share non-inherited, owner-aware transport.
 */
export const wordFragmentationClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Start\nForced\nHeading\nFollowing\nRow A\nRow B\nOrdinary\nEnd',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body><!--StartFragment--><p>Start</p>' +
        '<p style="page-break-before:always;color:red">Forced</p>' +
        '<p style="page-break-after:avoid">Heading</p><p>Following</p>' +
        '<table><tbody><tr style="page-break-inside:avoid;height:100px">' +
        '<td><p>Row A</p></td><td><p>Row B</p></td></tr>' +
        '<tr><td colspan="2"><p>Ordinary</p></td></tr></tbody></table>' +
        '<p>End</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
