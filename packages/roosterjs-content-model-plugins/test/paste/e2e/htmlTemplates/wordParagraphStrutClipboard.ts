import type { ClipboardData } from 'roosterjs-content-model-types';

// Original synthetic input, not a native clipboard capture. Public Word 10 saved HTML
// demonstrates paragraph-level font rules independently of inline run formatting:
// https://github.com/fromasmtodisasm/Silent-Storm/blob/1b42117fc36fdfdf3e31da39faf72517e9c89bc8/Tools/LogExplorer/le302/le302/INTEL/Tour/Pages/AuditSchema.htm#L61
export const wordParagraphStrutClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Paragraph strut comparison',
    image: null,
    files: [],
    customValues: {},
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>p.largeMark {font-family:Arial;font-size:24pt;line-height:48pt;margin:0}</style>' +
        '</head><body><!--StartFragment--><p>Paragraph strut comparison</p>' +
        '<p class="largeMark">Fixed two lines<br>Second line</p>' +
        '<p class="largeMark"><span style="font-size:9pt">Small run, large paragraph</span></p>' +
        '<p class="largeMark"><span style="font-family:Courier New;font-size:9pt">Different run font</span></p>' +
        '<p style="font-family:Arial;font-size:24pt;line-height:normal;margin:0">' +
        '<span style="font-size:9pt">Normal line-height control</span></p>' +
        '<p style="font-family:Arial;font-size:11pt;line-height:24pt;margin:0">Default size control</p>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
};
