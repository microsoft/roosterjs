import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic FWriteCssNumSpace inputs, not a native Word capture.
 * Default disables pnum/tnum; numeric advances are not character spacing.
 */
export const wordOpenTypeNumberSpacingClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        '<p>Probe start guard</p>' +
        [
            ['Calibri proportional', 'mso-number-spacing:proportional', 'Calibri'],
            ['Constantia tabular', 'mso-number-spacing:tabular', 'Constantia'],
            ['Calibri default', 'mso-number-spacing:default', 'Calibri'],
            ['Constantia default', 'mso-number-spacing:default', 'Constantia'],
            [
                'Composed independent form and ligatures',
                'mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all;font-feature-settings:&quot;calt&quot; 1',
                'Calibri',
            ],
            [
                'Character spacing gates only ligatures',
                'mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all;letter-spacing:1px',
                'Calibri',
            ],
            [
                'Canonical numeric control',
                'font-variant-numeric:oldstyle-nums tabular-nums',
                'Calibri',
            ],
            [
                'Canonical explicit tags',
                'font-feature-settings:&quot;pnum&quot; 1,&quot;tnum&quot; 0,&quot;lnum&quot; 1',
                'Constantia',
            ],
        ]
            .map(
                ([label, style, font], i) =>
                    '<p>' +
                    label +
                    '</p><p style="margin:0;font:36pt ' +
                    font +
                    ';line-height:64px"><span style="' +
                    style +
                    '">' +
                    (i == 4 || i == 5 ? '0123456789 fi fl ffi' : '111111 888888 0123456789') +
                    '</span></p>'
            )
            .join('') +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
