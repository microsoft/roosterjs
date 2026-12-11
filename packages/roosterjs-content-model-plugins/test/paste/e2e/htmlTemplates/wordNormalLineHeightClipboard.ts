import type { ClipboardData } from 'roosterjs-content-model-types';

// Original source-derived synthetic Word HTML, not a native clipboard capture.
// Explicit normal uses font metrics; percentage input is a separate Word compatibility contract.
export const wordNormalLineHeightClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Normal line height comparison',
    image: null,
    files: [],
    customValues: {},
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>p.normal {font-family:Arial;font-size:24pt;line-height:normal;margin:0}</style>' +
        '</head><body><!--StartFragment--><p>Normal line height comparison</p>' +
        '<p class="normal">Arial two lines<br>Second line</p>' +
        '<p class="normal"><span style="font-size:9pt">Arial small run</span></p>' +
        '<p style="font-family:Times New Roman;font-size:24pt;line-height:normal;margin:0">' +
        'Times two lines<br>Second line</p>' +
        '<p style="font-family:Times New Roman;font-size:24pt;line-height:normal;margin:0">' +
        '<span style="font-size:9pt">Times small run</span></p>' +
        '<p style="font-family:Segoe UI;font-size:11pt;line-height:normal;margin:0">' +
        'Segoe two lines<br>Second line</p>' +
        '<p style="font-family:Arial;font-size:24pt;line-height:1.2;margin:0">' +
        '<span style="font-size:9pt">Unitless control</span></p>' +
        '<p style="font-family:Arial;font-size:24pt;line-height:48pt;margin:0">' +
        'Fixed control<br>Second line</p>' +
        '<p style="font-family:Arial;font-size:24pt;line-height:100%;margin:0">' +
        '<span style="font-size:9pt">Percentage compatibility</span></p>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
};
