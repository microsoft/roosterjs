import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic FWriteCssCntxtAlts inputs, not a native capture.
 * The yes/no request controls calt, independently of contextual ligatures.
 */
export const wordOpenTypeContextualAlternatesClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        '<p>Probe start guard</p>' +
        [
            ['Native no', 'mso-contextual-alternates:no'],
            ['Native yes', 'mso-contextual-alternates:yes'],
            ['Independent ligatures', 'mso-contextual-alternates:yes;mso-ligatures:none'],
            [
                'Spacing gates ligatures only',
                'mso-contextual-alternates:yes;mso-ligatures:all;letter-spacing:1px',
            ],
            [
                'Independent numeric groups',
                'mso-contextual-alternates:no;mso-number-form:oldstyle;mso-number-spacing:proportional',
            ],
            [
                'Canonical contextual',
                'mso-contextual-alternates:no;font-variant-ligatures:contextual',
            ],
            [
                'Canonical override',
                'mso-contextual-alternates:no;font-feature-settings:&quot;calt&quot; 1',
            ],
            ['Legacy caps', 'mso-contextual-alternates:no;font-variant:small-caps'],
        ]
            .map(
                ([label, style]) =>
                    '<p>' +
                    label +
                    '</p><p style="margin:0;font:36pt Gabriola;line-height:64px"><span style="' +
                    style +
                    '">affinity office flourishing</span></p>'
            )
            .join('') +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
