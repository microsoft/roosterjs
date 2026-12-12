import type { ClipboardData } from 'roosterjs-content-model-types';

// Source-derived synthetic Word Desktop clipboard shape, not a native capture.
const tableStyle = 'width:180pt;table-layout:fixed;border-collapse:collapse';
const cellStyle = 'width:180pt;padding:0;border:0;height:6pt';
const tiny = (text: string) => `<p style="font:4pt Arial;line-height:6pt;margin:0">${text}</p>`;
const normal = (text: string) => `<p style="font:12pt Arial;line-height:18pt;margin:0">${text}</p>`;

export const wordTinyRowResizerClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Start guard\nTiny visible\nNormal control\nNormal visible\nMerged control\nMerged visible\nUpper\nTerminal\nSection control\nSection visible\nFooter\nRTL control\nRTL visible\nEnd guard',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        '<p>Start guard</p>' +
        `<table cellpadding="0" cellspacing="0" style="${tableStyle}"><tr style="height:6pt">` +
        `<td valign="top" style="${cellStyle}">${tiny('Tiny visible')}</td></tr></table>` +
        '<p>Normal control</p>' +
        `<table cellpadding="0" cellspacing="0" style="${tableStyle}"><tr style="height:6pt">` +
        `<td valign="top" style="${cellStyle}">${normal('Normal visible')}</td></tr></table>` +
        '<p>Merged control</p>' +
        `<table cellpadding="0" cellspacing="0" style="${tableStyle}"><tbody><tr style="height:18pt">` +
        `<td rowspan="2" valign="bottom" style="${cellStyle}">${tiny('Merged visible')}</td>` +
        `<td style="${cellStyle}">${normal('Upper')}</td></tr><tr style="height:6pt">` +
        `<td style="${cellStyle}">${tiny('Terminal')}</td></tr></tbody></table>` +
        '<p>Section control</p>' +
        `<table cellpadding="0" cellspacing="0" style="${tableStyle}"><tbody><tr style="height:6pt">` +
        `<td style="${cellStyle}">${tiny('Section visible')}</td></tr></tbody>` +
        `<tfoot><tr style="height:18pt"><td style="${cellStyle}">${normal(
            'Footer'
        )}</td></tr></tfoot></table>` +
        '<p>RTL control</p>' +
        `<table dir="rtl" cellpadding="0" cellspacing="0" style="${tableStyle};direction:rtl"><tr style="height:6pt">` +
        `<td valign="top" style="${cellStyle}">${tiny('RTL visible')}</td></tr></table>` +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
