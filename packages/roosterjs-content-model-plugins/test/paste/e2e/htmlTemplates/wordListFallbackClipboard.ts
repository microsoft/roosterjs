import type { ClipboardData } from 'roosterjs-content-model-types';

// Original source-derived input, not a native Word clipboard capture.
export const wordListFallbackClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Word Desktop: partial list selection\r\nA. Alpha item\r\nB. Beta item\r\n' +
        'IV. Nested marker\r\n1. Defined decimal item\r\n3. Native list control\r\n',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
        <style>@list l0:level1 { mso-level-number-format:decimal; mso-level-text:"%1."; }</style>
        </head><body><!--StartFragment-->
        <p><b>Word Desktop: partial list selection</b></p>
        <p style="mso-list:l7 level1 lfo7"><span style="mso-list:Ignore">A. </span>Alpha item</p>
        <p style="mso-list:l7 level1 lfo7"><span style="mso-list:Ignore">B. </span>Beta item</p>
        <p style="mso-list:l8 level2 lfo8"><span><span style="mso-list:Ignore"><b>IV.</b> </span></span>Nested marker</p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1. </span>Defined decimal item</p>
        <ol start="3"><li><span style="mso-list:Ignore">3. </span>Native list control</li></ol>
        <!--EndFragment--></body></html>`,
};
