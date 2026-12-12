import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word BODY wrapping, not a native clipboard capture.
 * htmlwsp.cpp FWriteHtmlBodyStyle emits word-wrap:break-word independently of word-break.
 */
export const wordOverflowWrapClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body style="word-wrap:break-word"><!--StartFragment-->' +
        '<p>Probe start guard</p><p>Native body default</p>' +
        table('') +
        '<p>Explicit normal control</p>' +
        table('word-wrap:normal') +
        '<p>Explicit break word</p>' +
        table('overflow-wrap:break-word') +
        '<p>Whole fitting token control</p>' +
        table('', 'Short NativeToken') +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};

function table(policy: string, text = 'ExtraordinaryLongUnbrokenWordForNativeBody') {
    return (
        '<table style="width:90pt;table-layout:fixed;border-collapse:collapse"><tr>' +
        '<td style="width:90pt;padding:0;border:0"><p style="font:12pt Arial;' +
        'line-height:18pt;margin:0;word-break:normal;' +
        policy +
        '">' +
        text +
        '</p></td></tr></table>'
    );
}
