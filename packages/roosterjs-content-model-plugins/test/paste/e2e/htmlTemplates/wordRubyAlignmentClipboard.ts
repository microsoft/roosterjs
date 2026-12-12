import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic FExportHtmlRuby alignment and base/RP/RT/RP structure.
 * The legacy projections are qualified for CJK, not Latin/Bopomofo justification
 * or native Word glyph raster equivalence.
 */
export const wordRubyAlignmentClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"><style>' +
        '.NativeRuby{ruby-align:distribute-letter}</style></head><body><!--StartFragment-->' +
        '<p>Probe start guard</p>' +
        [
            ['Native center', 'ruby-align:center', '', ''],
            ['Native letters', 'ruby-align:distribute-letter', '', ''],
            ['Native stylesheet letters', '', 'NativeRuby', ''],
            ['Native spaces', 'ruby-align:distribute-space', '', ''],
            ['Native logical left', 'ruby-align:left', '', ''],
            ['Modern between', 'ruby-align:space-between', '', ''],
            ['Modern around', 'ruby-align:space-around', '', ''],
            ['Modern start', 'ruby-align:start', '', ''],
            ['Native logical left RTL', 'ruby-align:left', '', 'direction:rtl'],
            ['Modern start RTL', 'ruby-align:start', '', 'direction:rtl'],
            ['Unsupplied control', '', '', ''],
        ]
            .map(
                ([label, style, className, direction]) =>
                    '<p>' +
                    label +
                    '</p><p style="font:24pt Yu Gothic;line-height:48pt;margin:0;' +
                    direction +
                    '"><ruby class="' +
                    className +
                    '" style="' +
                    style +
                    '">漢字編集内容<rp>(</rp><rt style="font-size:12pt">あいうえ</rt><rp>)</rp></ruby></p>'
            )
            .join('') +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
