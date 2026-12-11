import type { ClipboardData } from 'roosterjs-content-model-types';

// Original source-derived synthetic HTML, not a native Word clipboard capture.
// Word's exact MSO measurement accompanies a rounded legacy fallback. Explicit
// separate and two-axis CSS below are generic compatibility controls, not emitter claims.
const cases = [
    ['Exact Word spacing', 'cellspacing="4"', 'mso-cellspacing:3.3pt'],
    ['Explicit CSS wins', 'cellspacing="4"', 'mso-cellspacing:3.3pt;border-spacing:7px 9px'],
    ['Generic separate legacy', 'cellspacing="4"', 'border-collapse:separate'],
    ['Standard two-axis', '', 'border-collapse:separate;border-spacing:6px 8px'],
    ['Collapsed control', 'cellspacing="4"', 'mso-cellspacing:3.3pt;border-collapse:collapse'],
    ['Zero spacing', 'cellspacing="4"', 'mso-cellspacing:0pt'],
    ['Absent control', '', ''],
    ['Legacy control', 'cellspacing="4"', ''],
];

export const wordTableSpacingClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: cases.map(([label]) => label).join('\n'),
    image: null,
    files: [],
    customValues: {},
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        cases
            .map(
                ([label, attributes, style]) =>
                    `<p>${label}</p><table ${attributes} cellpadding="0" style="${style}">` +
                    [0, 1]
                        .map(
                            row =>
                                '<tr>' +
                                Array.from(
                                    { length: 8 },
                                    (_, column) =>
                                        '<td style="width:45px;height:24px;padding:0;border:1px solid black">' +
                                        `${row + 1}.${column + 1}</td>`
                                ).join('') +
                                '</tr>'
                        )
                        .join('') +
                    '</table>'
            )
            .join('') +
        '<!--EndFragment--></body></html>',
};
