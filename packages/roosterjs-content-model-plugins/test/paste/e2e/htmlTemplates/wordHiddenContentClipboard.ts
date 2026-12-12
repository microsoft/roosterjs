import type { ClipboardData } from 'roosterjs-content-model-types';

const table = (attributes: string, child = false) =>
    '<table style="border-collapse:collapse;width:120pt" cellspacing="0" cellpadding="0">' +
    ['Visible first row', 'Hidden row contract', 'Visible last row']
        .map(
            (text, index) =>
                '<tr' +
                (index == 1 ? ' ' + attributes : '') +
                '><td style="padding:0;border:1px solid #444">' +
                '<p style="margin:0;font:6pt/6pt Arial">' +
                (index == 1 && child
                    ? '<span style="display:none;mso-hide:all">' + text + '</span>'
                    : text) +
                '</p></td></tr>'
        )
        .join('') +
    '</table>';

/**
 * Synthetic selected Word visibility contracts, not a native clipboard capture.
 * Hidden data is retained; only CSS display:none controls rendering.
 */
export const wordHiddenContentClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Start guard\nHidden content comparison\nEnd guard',
    image: null,
    files: [],
    customValues: {},
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>.Hidden{display:none}</style></head><body><!--StartFragment-->' +
        '<p>Start guard</p>' +
        table('style="display:none;height:12pt"', true) +
        table('class="Hidden" style="height:12pt"') +
        table('class="Hidden" style="display:table-row;height:12pt"') +
        table('style="height:0"') +
        '<p>Visible before <span style="display:none;mso-hide:all">Hidden run ' +
        '<b style="display:inline">Hidden nested run</b></span>' +
        '<span style="display:inline;mso-hide:none">Visible after</span></p>' +
        '<ol><li><span style="display:none;mso-hide:all">Hidden list run</span>' +
        'Visible list body</li><li>Visible sibling item</li></ol>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
};
