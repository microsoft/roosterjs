import type { ClipboardData } from 'roosterjs-content-model-types';

// Synthetic Word-export-shaped ruby markup, not a native clipboard capture.
export const wordRubyClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Ruby annotation comparison\nBefore LONG BASE TEXT(reading) After\nMultiple AaBb',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head>
        <body><!--StartFragment-->
        <p>Ruby annotation comparison</p>
        <p style="font:32px Calibri;color:navy;line-height:150%;text-align:center">
            Before <ruby style="ruby-align:center"><b>LONG BASE TEXT</b><rp>(</rp><rt
                style="font-size:16px;color:red">reading</rt><rp>)</rp></ruby> After</p>
        <p style="font:28px Calibri;line-height:150%">Multiple <ruby>A<rt
            style="font-size:14px">a</rt>B<rt style="font-size:14px">b</rt></ruby></p>
        <!--EndFragment--></body></html>`,
};
