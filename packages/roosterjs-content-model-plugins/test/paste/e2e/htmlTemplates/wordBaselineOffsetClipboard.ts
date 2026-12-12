import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived hpsPos examples, not a native Word clipboard capture.
 * Relative top moves glyph paint without changing the font or line advance.
 */
export const wordBaselineOffsetClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'AnchorH RaisedH LoweredH ZeroH TailH\nNextH\nEnd guard',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        '<p style="margin:0;font-family:Arial;font-size:24pt;line-height:normal">AnchorH ' +
        '<span style="position:relative;top:-6pt;mso-text-raise:6pt">RaisedH</span> ' +
        '<span style="position:relative;top:6pt;mso-text-raise:-6pt">LoweredH</span> ' +
        '<span style="position:relative;top:0pt;mso-text-raise:0pt">ZeroH</span> TailH<br>NextH</p>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
