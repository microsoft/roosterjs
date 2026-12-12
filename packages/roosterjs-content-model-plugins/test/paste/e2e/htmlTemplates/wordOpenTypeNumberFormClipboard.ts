import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic FWriteCssNumForm inputs, not a native Word capture.
 * Font defaults differ; default explicitly disables both number-form features.
 */
export const wordOpenTypeNumberFormClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        '<p>Probe start guard</p>' +
        [
            ['Calibri oldstyle', 'mso-number-form:oldstyle', 'Calibri', '0123456789 0123456789'],
            ['Constantia lining', 'mso-number-form:lining', 'Constantia', '0123456789 0123456789'],
            ['Calibri default', 'mso-number-form:default', 'Calibri', '0123456789 0123456789'],
            [
                'Constantia default',
                'mso-number-form:default',
                'Constantia',
                '0123456789 0123456789',
            ],
            [
                'Composed independent ligatures',
                'mso-number-form:oldstyle;mso-ligatures:all;font-feature-settings:&quot;calt&quot; 1',
                'Calibri',
                '0123456789 fi fl ffi',
            ],
            [
                'Spacing gated ligatures',
                'mso-number-form:oldstyle;mso-ligatures:all;letter-spacing:1px',
                'Calibri',
                '0123456789 fi fl ffi',
            ],
            [
                'Canonical numeric control',
                'font-variant-numeric:oldstyle-nums tabular-nums',
                'Calibri',
                '0123456789 0123456789',
            ],
            [
                'Canonical explicit tags',
                'font-feature-settings:&quot;lnum&quot; 1,&quot;onum&quot; 0,&quot;pnum&quot; 1',
                'Constantia',
                '0123456789 0123456789',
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
