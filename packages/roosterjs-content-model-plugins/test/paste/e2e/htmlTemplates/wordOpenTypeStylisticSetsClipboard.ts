import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic FWriteCssStylisticSets LONG masks, not a capture.
 * Bit 2^(n-1) requests ssNN. Multi-bit 3 is a legacy-path diagnostic only;
 * native single-index layout adapters do not establish current Word UI support.
 */
export const wordOpenTypeStylisticSetsClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        '<p>Probe start guard</p>' +
        [
            ['Native set one', 'mso-stylistic-set:1'],
            ['Explicit zero', 'mso-stylistic-set:0'],
            ['Mask four is set three', 'mso-stylistic-set:4'],
            ['Set twenty (no glyph claim)', 'mso-stylistic-set:524288'],
            [
                'Spacing gates ligatures only',
                'mso-stylistic-set:1;mso-contextual-alternates:yes;mso-ligatures:all;letter-spacing:1px',
            ],
            [
                'Independent numeric groups',
                'mso-stylistic-set:1;mso-number-form:oldstyle;mso-number-spacing:proportional',
            ],
            ['Canonical reset', 'mso-stylistic-set:1;font-variant-alternates:normal'],
            ['Legacy caps', 'mso-stylistic-set:1;font-variant:small-caps'],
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
