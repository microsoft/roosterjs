import type { ClipboardData } from 'roosterjs-content-model-types';

export const wordKerningClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Kerning probe\nAVATAR To Wa\nAVATAR To Wa\nAVATAR To Wa\nProbe end guard',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        '<p>Kerning probe</p><p><span style="font-size:24pt;font-family:Arial;mso-font-kerning:0pt">AVATAR To Wa</span></p>' +
        '<p><span style="font-size:24pt;font-family:Arial;mso-font-kerning:30pt">AVATAR To Wa</span></p>' +
        '<p><span style="font-size:24pt;font-family:Arial;mso-font-kerning:24pt">AVATAR To Wa</span></p>' +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
