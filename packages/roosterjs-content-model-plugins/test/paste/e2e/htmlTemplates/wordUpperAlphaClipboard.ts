import type { ClipboardData } from 'roosterjs-content-model-types';

export const wordUpperAlphaClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'A. First\nB. Second',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
        <style>@list l0:level1 {mso-level-number-format:alpha-upper;}</style>
        </head><body><!--StartFragment-->
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">A.</span>First</p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">B.</span>Second</p>
        <!--EndFragment--></body></html>`,
};
