import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived character border and padding. Standard CSS is the geometry oracle,
 * not a native clipboard capture or a claim about Word rasterization.
 */
export const wordCharacterFrameClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>.NativeFrame{border:solid #17294a 1pt;padding:3pt;background:#ffff00}</style>' +
        '</head><body><!--StartFragment--><p>Probe start guard</p>' +
        '<p style="font:24pt Calibri;margin:0"><span style="border:solid #17294a 1pt;padding:3pt;background:#ffff00">Native box <b>bold</b></span> after.</p>' +
        '<p style="font:24pt Calibri;margin:0"><span class="NativeFrame">Stylesheet box <b>bold</b></span> after.</p>' +
        '<p style="font:24pt Calibri;margin:0"><span style="border:none;padding:0">No frame <b>bold</b></span> after.</p>' +
        '<p style="font:24pt Calibri;margin:0"><span style="background:#ffff00;padding:0">Highlight only <b>bold</b></span> after.</p>' +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
