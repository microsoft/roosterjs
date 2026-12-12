import type { ClipboardData } from 'roosterjs-content-model-types';

export const wordCellNoWrapClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Cell wrapping comparison\nLegacy data cell stays on one line\nLegacy header cell stays on one line\nInline normal allows this cell to wrap\nStylesheet normal allows this header to wrap\nCSS nowrap stays on one line\nInline nowrap overrides the stylesheet',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
        <style>.allowWrap { white-space: normal; }</style></head><body><!--StartFragment-->
        <p>Cell wrapping comparison</p>
        <table style="width:180px;table-layout:fixed;border-collapse:collapse;font-family:Arial;font-size:16px">
            <tr><td nowrap style="border:1px solid black">Legacy data cell stays on one line</td></tr>
            <tr><th nowrap style="border:1px solid black">Legacy header cell stays on one line</th></tr>
            <tr><td nowrap style="white-space:normal;border:1px solid black">Inline normal allows this cell to wrap</td></tr>
            <tr><th nowrap class="allowWrap" style="border:1px solid black">Stylesheet normal allows this header to wrap</th></tr>
            <tr><td style="white-space:nowrap;border:1px solid black">CSS nowrap stays on one line</td></tr>
            <tr><th nowrap class="allowWrap" style="white-space:nowrap;border:1px solid black">Inline nowrap overrides the stylesheet</th></tr>
        </table>
        <!--EndFragment--></body></html>`,
};
