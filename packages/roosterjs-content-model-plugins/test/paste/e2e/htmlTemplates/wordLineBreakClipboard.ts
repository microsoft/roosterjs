import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived, not a native clipboard capture. FWriteHtmlBodyStyle emits
 * BODY line-break:strict for GetJapaneseUseLevel2. The independent native
 * mso-line-break-override:none/restrictions is intentionally not translated.
 */
export const wordLineBreakClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body lang="ja" style="line-break:strict"><!--StartFragment-->' +
        '<p>Start</p><p>Native BODY strict</p>' +
        '<table style="width:72pt;table-layout:fixed;border-collapse:collapse"><tr>' +
        '<td style="width:72pt;padding:0;border:0"><p style="margin:0;font-family:Yu Gothic;font-size:24pt">あああぁああ</p></td></tr></table>' +
        '<p>Explicit normal control</p>' +
        '<table style="width:72pt;table-layout:fixed;border-collapse:collapse"><tr>' +
        '<td style="width:72pt;padding:0;border:0"><p style="margin:0;font-family:Yu Gothic;font-size:24pt;line-break:normal">あああぁああ</p></td></tr></table>' +
        '<p>Explicit strict</p>' +
        '<table style="width:72pt;table-layout:fixed;border-collapse:collapse"><tr>' +
        '<td style="width:72pt;padding:0;border:0"><p style="margin:0;font-family:Yu Gothic;font-size:24pt;line-break:strict">あああぁああ</p></td></tr></table>' +
        '<p>End</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
