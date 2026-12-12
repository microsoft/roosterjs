import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic FWriteCssLigatures inputs, not a native clipboard capture.
 * Only the ligature field is translated; supplied calt remains independent CSS.
 */
export const wordOpenTypeLigaturesClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"><style>' +
        '.NativeLigatures{mso-ligatures:discretionary}</style></head><body><!--StartFragment-->' +
        '<p>Probe start guard</p>' +
        [
            ['Native none', 'mso-ligatures:none', 'Calibri', 'fi fl ffi ffl ff fi'],
            ['Native standard', 'mso-ligatures:standard', 'Calibri', 'fi fl ffi ffl ff fi'],
            ['Native discretionary', 'mso-ligatures:discretionary', 'Calibri', 'st ct sp'],
            ['Native all', 'mso-ligatures:all', 'Calibri', 'fi fl ffi ffl st ct sp'],
            [
                'Independent alternates',
                'mso-ligatures:none;font-feature-settings:&quot;calt&quot; 1',
                'Gabriola',
                'the quick brown fox',
            ],
            ['Spacing gate', 'mso-ligatures:all;letter-spacing:1px', 'Calibri', 'fi fl ffi ffl'],
            [
                'Canonical control',
                'font-feature-settings:&quot;liga&quot; 0,&quot;clig&quot; 0,&quot;hlig&quot; 0,&quot;dlig&quot; 0',
                'Calibri',
                'fi fl ffi ffl ff fi',
            ],
        ]
            .map(
                ([label, style, font, text]) =>
                    '<p>' +
                    label +
                    '</p><p style="margin:0;font:36pt ' +
                    font +
                    ';line-height:64px"><span style="' +
                    style +
                    '">' +
                    text +
                    '</span></p>'
            )
            .join('') +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
