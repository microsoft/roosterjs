import type { ClipboardData } from 'roosterjs-content-model-types';

function item(text: string, list: number, level: number, marker = '') {
    return `<p class="MsoListParagraph" style="margin-top:0;margin-bottom:0;margin-left:${
        level * 36
    }pt;text-indent:-18pt;mso-list:l${list} level${level} lfo${list + 1}">
        <!--[if !supportLists]--><span style="mso-list:Ignore">${marker}<span style="font:7pt 'Times New Roman'">&nbsp; </span></span><!--[endif]-->${text}</p>`;
}

// Source-shaped synthetic HTML: native nfcNone emits none plus an empty level text.
export const wordNumberlessClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
        p {font:12pt Arial;line-height:1.5}
        @list l0:level1 {mso-level-number-format:none;mso-level-text:"";}
        @list l1:level1 {mso-level-start-at:7;}
        @list l1:level2 {mso-level-number-format:none;mso-level-text:"";}
        @list l2:level1 {mso-level-start-at:3;}
        </style></head><body><!--StartFragment-->
        ${item('Numberless first', 0, 1)}
        ${item('Numberless second', 0, 1)}
        ${item('Parent seven', 1, 1, '7.')}
        ${item('Numberless child', 1, 2)}
        ${item('Parent eight', 1, 1, '8.')}
        ${item('Decimal control three', 2, 1, '3.')}
        ${item('Decimal control four', 2, 1, '4.')}
        <p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
