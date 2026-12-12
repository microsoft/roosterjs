import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived paragraph no-auto policy; supplied optional hyphens remain breaks.
 * Not a native clipboard capture or a dictionary-hyphenation qualification.
 */
export const wordHyphensClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body>' +
        '<!--StartFragment--><p>Start</p><table style="width:72pt;table-layout:fixed;border-collapse:collapse">' +
        '<tr><td style="width:72pt;padding:0;border:0"><p style="font:24pt Calibri;margin:0;mso-hyphenate:none">hy\u00adphen\u00adation</p></td></tr>' +
        '<tr><td style="width:72pt;padding:0;border:0"><p style="font:24pt Calibri;margin:0;hyphens:manual">hy\u00adphen\u00adation</p></td></tr>' +
        '<tr><td style="width:72pt;padding:0;border:0"><p style="font:24pt Calibri;margin:0;hyphens:none">hy\u00adphen\u00adation</p></td></tr>' +
        '<tr><td style="width:72pt;padding:0;border:0"><p style="font:24pt Calibri;margin:0">hy\u00adphen\u00adation</p></td></tr>' +
        '</table><p>End</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
