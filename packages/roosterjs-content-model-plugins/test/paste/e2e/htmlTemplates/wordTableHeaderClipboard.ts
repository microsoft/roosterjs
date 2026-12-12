import type { ClipboardData } from 'roosterjs-content-model-types';

const row = (a: string, b: string) =>
    '<tr style="height:40px">' +
    [a, b]
        .map(
            text =>
                '<td style="padding:0;border:1px solid #444"><p style="margin:0">' +
                text +
                '</p></td>'
        )
        .join('') +
    '</tr>';

/**
 * Source-derived synthetic Word THEAD with ordinary TD cells, not a native capture.
 * The long body also exercises browser pagination without inventing footer semantics.
 */
export const wordTableHeaderClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Probe start guard\nColumn A\tColumn B\nUnit A\tUnit B\n' +
        Array.from(
            { length: 22 },
            (_, i) =>
                'Data A' +
                String(i + 1).padStart(2, '0') +
                '\tData B' +
                String(i + 1).padStart(2, '0')
        ).join('\n') +
        '\nProbe end guard',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body><!--StartFragment--><p>Probe start guard</p>' +
        '<table style="font:12pt Arial;border-collapse:collapse;table-layout:fixed;width:400px">' +
        '<thead>' +
        row('Column A', 'Column B') +
        row('Unit A', 'Unit B') +
        '</thead><tbody>' +
        Array.from({ length: 22 }, (_, i) =>
            row(
                'Data A' + String(i + 1).padStart(2, '0'),
                'Data B' + String(i + 1).padStart(2, '0')
            )
        ).join('') +
        '</tbody></table><p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
