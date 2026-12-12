import type { ClipboardData } from 'roosterjs-content-model-types';

// Source-derived synthetic Word HTML, not a native clipboard capture.
// Word 15 saved HTML uses alpha-lower with mso-level-text:"\(%1\)":
// https://github.com/presnick/RunestoneServer/blob/f9d32eecef2834c965c1526934b02c400d10bee3/views/default/wisp.html#L487-L491
export const wordListMarkerEscapesClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'CSS escaped marker comparison\n(1) Escaped decimal first\n(2) Escaped decimal second\n(a) Escaped alpha first\n(b) Escaped alpha second\n(1) Hex equivalent first\n(2) Hex equivalent second\n(1) Unescaped control first\n(2) Unescaped control second\n1) Single escape first\n2) Single escape second',
    image: null,
    files: [],
    customValues: {},
    rawHtml: String.raw`<html><head><meta name="ProgId" content="Word.Document"><style>
        @list l0:level1 {mso-level-number-format:decimal;mso-level-text:"\(%1\)";}
        @list l1:level1 {mso-level-number-format:alpha-lower;mso-level-text:"\(%1\)";}
        @list l2:level1 {mso-level-number-format:decimal;mso-level-text:"\28 %1\29 ";}
        @list l3:level1 {mso-level-number-format:decimal;mso-level-text:"(%1)";}
        @list l4:level1 {mso-level-number-format:decimal;mso-level-text:"%1\)";}
        </style></head><body><!--StartFragment-->
        <p>CSS escaped marker comparison</p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">(1) </span>Escaped decimal first</p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">(2) </span>Escaped decimal second</p>
        <p style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">(a) </span>Escaped alpha first</p>
        <p style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">(b) </span>Escaped alpha second</p>
        <p style="mso-list:l2 level1 lfo3"><span style="mso-list:Ignore">(1) </span>Hex equivalent first</p>
        <p style="mso-list:l2 level1 lfo3"><span style="mso-list:Ignore">(2) </span>Hex equivalent second</p>
        <p style="mso-list:l3 level1 lfo4"><span style="mso-list:Ignore">(1) </span>Unescaped control first</p>
        <p style="mso-list:l3 level1 lfo4"><span style="mso-list:Ignore">(2) </span>Unescaped control second</p>
        <p style="mso-list:l4 level1 lfo5"><span style="mso-list:Ignore">1) </span>Single escape first</p>
        <p style="mso-list:l4 level1 lfo5"><span style="mso-list:Ignore">2) </span>Single escape second</p>
        <!--EndFragment--></body></html>`,
};
