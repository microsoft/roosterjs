import type { ClipboardData } from 'roosterjs-content-model-types';

// Original source-derived synthetic HTML, not a native Word clipboard capture.
// Constrained native-shaped tables exercise paragraph policy without an unmodeled P width.
export const wordParagraphWordBreakClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Paragraph word-breaking comparison',
    image: null,
    files: [],
    customValues: {},
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body><!--StartFragment--><p>Paragraph word-breaking comparison</p>' +
        ['break-all', 'normal', 'keep-all']
            .map(
                policy =>
                    '<p>' +
                    policy +
                    ' policy</p><table cellspacing="0" cellpadding="0" ' +
                    'style="border-collapse:collapse;width:90pt"><tr>' +
                    '<td width="120" style="width:90pt;padding:0;border:1px solid #444">' +
                    '<p style="font-family:Arial;font-size:12pt;line-height:18pt;margin:0;word-break:' +
                    policy +
                    '">' +
                    (policy == 'keep-all'
                        ? '漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字'
                        : 'ExtraordinaryLongUnbrokenWordForNativeParagraph') +
                    '</p></td></tr></table>'
            )
            .join('') +
        '<p>End guard</p><!--EndFragment--></body></html>',
};
