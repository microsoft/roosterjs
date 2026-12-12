import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word table HTML, not a native clipboard capture.
 * The originating cell carries the first row's height, not the combined rowspan height.
 */
export const wordMergedRowGeometryClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Start guard\nMerged point rows\nMerged pixel rows\nUnmerged point control\nEnd guard',
    image: null,
    files: [],
    customValues: {},
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body><!--StartFragment--><p>Start guard</p>' +
        [
            ['Merged point rows', '12pt', '36pt', true],
            ['Merged pixel rows', '16px', '48px', true],
            ['Unmerged point control', '12pt', '36pt', false],
        ]
            .map(
                ([label, first, second, merged]) =>
                    `<p>${label}</p><table cellspacing="0" cellpadding="0" ` +
                    'style="border-collapse:collapse;width:120pt">' +
                    `<tr height="16" style="height:${first}"><td${merged ? ' rowspan="2"' : ''}` +
                    ` style="width:120pt;padding:0;border:1px solid #444;vertical-align:top;height:${first}">` +
                    '<p style="margin:0;font:6pt/6pt Arial">Row 1</p></td></tr>' +
                    `<tr height="48" style="height:${second}">` +
                    (merged
                        ? ''
                        : `<td style="width:120pt;padding:0;border:1px solid #444;vertical-align:top;height:${second}">` +
                          '<p style="margin:0;font:6pt/6pt Arial">Row 2</p></td>') +
                    '</tr></table>'
            )
            .join('') +
        '<p>End guard</p><!--EndFragment--></body></html>',
};
