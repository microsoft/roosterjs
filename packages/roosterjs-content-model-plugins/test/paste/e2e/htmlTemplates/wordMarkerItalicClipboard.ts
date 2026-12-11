import type { ClipboardData } from 'roosterjs-content-model-types';

// Synthetic Word-export-shaped markup: marker character formatting precedes the Ignore span.
export const wordMarkerItalicClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Italic marker comparison\nOrdinary body\nPlain Italic Plain again\nItalic body\nInherited italic\nExplicit normal\nNormal marker\nItalic body with normal marker',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
        @list l0:level1 {mso-level-number-format:decimal;mso-level-text:"%1.";}
        </style></head><body><!--StartFragment-->
        <p>Italic marker comparison</p>
        <p style="mso-list:l0 level1 lfo1"><i><span style="mso-list:Ignore">1. </span></i>Ordinary body</p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore;font-style:italic">2. </span><span>Plain </span><i>Italic</i><span> Plain again</span></p>
        <p style="mso-list:l0 level1 lfo1"><i><span style="mso-list:Ignore">3. </span></i><i>Italic body</i></p>
        <div style="font-style:italic"><p style="mso-list:l0 level1 lfo2"><i><span style="mso-list:Ignore">1. </span></i>Inherited italic</p></div>
        <p style="mso-list:l0 level1 lfo3"><i><span style="mso-list:Ignore">1. </span></i><span style="font-style:normal">Explicit normal</span></p>
        <p style="mso-list:l0 level1 lfo3"><span style="mso-list:Ignore">2. </span>Normal marker</p>
        <p style="mso-list:l0 level1 lfo3"><span style="mso-list:Ignore">3. </span><i>Italic body with normal marker</i></p>
        <!--EndFragment--></body></html>`,
};
