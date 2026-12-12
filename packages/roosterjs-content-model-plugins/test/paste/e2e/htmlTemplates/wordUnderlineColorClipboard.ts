import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived scalar cvUl examples, not a native clipboard capture.
 * Pattern and color compounds are deliberately excluded.
 */
export const wordUnderlineColorClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>.NativeColor{text-underline:#C02080}</style></head><body><!--StartFragment-->' +
        '<p style="color:#202020;font-size:24pt"><u style="text-underline:red">Native red</u></p>' +
        '<p style="color:#202020;font-size:24pt"><u class="NativeColor">Stylesheet color</u></p>' +
        '<p style="color:#202020;font-size:24pt"><u style="text-underline:red;text-decoration:underline double blue">CSS priority</u></p>' +
        '<p style="color:#202020;font-size:24pt"><u style="text-underline:#C02080;text-decoration-style:wavy"><s style="text-decoration-color:green">Independent owners</s></u></p>' +
        '<p style="color:#202020;font-size:24pt"><u style="text-underline:red">Outer <span style="color:green">Foreground</span> <u style="text-decoration-color:currentColor">Current</u> Restored</u></p>' +
        '<p style="color:#202020;font-size:24pt"><a href="https://example.com" style="text-underline:#C02080">Linked color</a></p>' +
        '<p style="color:#202020;font-size:24pt"><u>Ordinary single</u></p>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
