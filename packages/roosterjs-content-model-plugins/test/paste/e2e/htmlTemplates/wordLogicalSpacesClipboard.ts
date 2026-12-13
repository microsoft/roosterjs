import type { ClipboardData } from 'roosterjs-content-model-types';

// Source-derived complete interior leaf, not a native clipboard capture.
export const wordLogicalSpacesClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Left    Right',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body>' +
        '<!--StartFragment--><p>Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>' +
        '<!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
