import type { ClipboardData } from 'roosterjs-content-model-types';

// Synthetic Word-export-shaped markup: marker character formatting precedes the Ignore span.
export const wordMarkerBoldClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Bold marker comparison\nOrdinary body\nPlain Bold Plain again\nBold body\nNormal marker\nInherited bold\nInherited medium\nExplicit normal',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
        @list l0:level1 {mso-level-number-format:decimal;mso-level-text:"%1.";}
        </style></head><body><!--StartFragment-->
        <p>Bold marker comparison</p>
        <p style="mso-list:l0 level1 lfo1"><b><span style="mso-list:Ignore">1. </span></b><span>Ordinary body</span></p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore;font-weight:bold">2. </span><span>Plain </span><b>Bold</b><span> Plain again</span></p>
        <p style="mso-list:l0 level1 lfo1"><b><span style="mso-list:Ignore">3. </span></b><b>Bold body</b></p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">4. </span><span>Normal marker</span></p>
        <div style="font-weight:700"><p style="mso-list:l0 level1 lfo2"><b><span style="mso-list:Ignore">1. </span></b><span>Inherited bold</span></p></div>
        <div style="font-weight:500"><p style="mso-list:l0 level1 lfo3"><b><span style="mso-list:Ignore">1. </span></b><span>Inherited medium</span></p></div>
        <p style="mso-list:l0 level1 lfo4"><b><span style="mso-list:Ignore">1. </span></b><span style="font-weight:normal">Explicit normal</span></p>
        <!--EndFragment--></body></html>`,
};
