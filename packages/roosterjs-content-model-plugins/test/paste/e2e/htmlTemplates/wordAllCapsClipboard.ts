import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived fCaps on/off examples, not a native clipboard capture.
 * The underlying characters deliberately remain mixed-case.
 */
export const wordAllCapsClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>.Caps{text-transform:uppercase}.Reset{text-transform:none}</style></head>' +
        '<body><!--StartFragment-->' +
        '<p style="font:24pt Arial;text-transform:uppercase">Native Mixed <span style="text-transform:none">Original</span> <span style="text-transform:inherit">Inherited</span></p>' +
        '<p class="Caps" style="font:24pt Arial">Class Mixed <span class="Reset">Class Reset</span> <span class="Reset" style="text-transform:uppercase">Local Mixed</span></p>' +
        '<p style="font:24pt Arial"><a href="https://example.com/MixedPath?Key=Value#MixedId" style="text-transform:uppercase">Linked Mixed</a></p>' +
        '<table><tr><td style="font:24pt Arial;text-transform:uppercase">Cell Mixed <span style="text-transform:none">Cell Reset</span></td></tr></table>' +
        '<p style="font:24pt Arial">Ordinary Mixed</p><p>End guard</p>' +
        '<!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
