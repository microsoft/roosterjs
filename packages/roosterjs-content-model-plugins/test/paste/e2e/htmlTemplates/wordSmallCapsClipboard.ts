import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived fSmallCaps on/off examples, not a native clipboard capture.
 * Glyph availability depends on the browser and font; stored characters stay unchanged.
 */
export const wordSmallCapsClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>.Caps{font-variant:small-caps}.Reset{font-variant:normal}</style></head>' +
        '<body><!--StartFragment-->' +
        '<p style="font-family:Georgia;font-size:32pt;font-variant:small-caps">Native Mixed <span style="font-variant:normal">Original</span> <span style="font-variant:inherit">Inherited</span></p>' +
        '<p class="Caps" style="font-family:Georgia;font-size:32pt">Class Mixed <span class="Reset">Class Reset</span> <span class="Reset" style="font-variant:small-caps">Local Mixed</span></p>' +
        '<p style="font-family:Georgia;font-size:32pt"><a href="https://example.com/MixedPath?Key=Value#MixedId" style="font-variant:small-caps">Linked Mixed</a></p>' +
        '<table><tr><td style="font-family:Georgia;font-size:32pt;font-variant:small-caps">Cell Mixed <span style="font-variant:normal">Cell Reset</span></td></tr></table>' +
        '<p style="font-family:Georgia;font-size:32pt">Ordinary Mixed</p><p>End guard</p>' +
        '<!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
