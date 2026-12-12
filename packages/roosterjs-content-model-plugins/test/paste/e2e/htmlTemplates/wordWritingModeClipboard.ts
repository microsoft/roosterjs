import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic TD text flows from Word's FWriteHtmlTextFlow.
 * The standard declarations are authoritative; this is not a native clipboard capture.
 */
export const wordWritingModeClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment--><p>Probe start guard</p>' +
        [
            [
                'Native top to bottom Asian',
                'layout-flow:vertical-ideographic;writing-mode:vertical-rl',
            ],
            ['Native bottom to top', 'mso-rotate:90;writing-mode:sideways-lr'],
            ['Native top to bottom', 'mso-rotate:-90;writing-mode:vertical-lr'],
            ['Modern vertical control', 'writing-mode:vertical-rl'],
            ['Modern explicit horizontal control', 'writing-mode:horizontal-tb'],
            ['Unsupplied horizontal control', ''],
        ]
            .map(
                ([label, style]) =>
                    '<p>' +
                    label +
                    '</p><table cellpadding="0" cellspacing="0" style="width:180pt;table-layout:fixed;border-collapse:collapse"><tr><td valign="top" style="width:180pt;height:120pt;padding:0;border:0;' +
                    style +
                    '"><p style="font:12pt Yu Gothic;line-height:18pt;margin:0">漢字ABCD編集</p></td></tr></table>'
            )
            .join('') +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
