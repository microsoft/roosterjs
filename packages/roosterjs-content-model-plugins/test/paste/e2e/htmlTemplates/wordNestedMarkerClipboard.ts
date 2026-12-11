import type { ClipboardData } from 'roosterjs-content-model-types';

// Source-derived synthetic Word markup, not a native clipboard capture.
export const wordNestedMarkerClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Nested marker comparison\nBold italic\nItalic bold\nExtra wrapper\nInner formatting\nNormal override\nShared wrapper',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
        @list l0:level1 {mso-level-number-format:decimal;mso-level-text:"%1.";}
        </style></head><body><!--StartFragment-->
        <p>Nested marker comparison</p>
        <p style="mso-list:l0 level1 lfo1"><b><i><span style="mso-list:Ignore">1. </span></i></b>Bold italic</p>
        <p style="mso-list:l0 level1 lfo1"><i><b><span style="mso-list:Ignore">2. </span></b></i>Italic bold</p>
        <p style="mso-list:l0 level1 lfo1"><span><b><i><span style="mso-list:Ignore">3. </span></i></b></span>Extra wrapper</p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore"><b><i>4.</i></b><span style="font:7pt Arial;color:red">&nbsp;&nbsp;</span></span>Inner formatting</p>
        <p style="mso-list:l0 level1 lfo1"><b><i><span style="mso-list:Ignore"><span style="font-weight:normal;font-style:normal">5.</span><span style="font:7pt Arial">&nbsp;</span></span></i></b>Normal override</p>
        <p style="mso-list:l0 level1 lfo1"><span><b><i><span style="mso-list:Ignore">6. </span></i></b><span style="font-weight:500;color:blue">Shared wrapper</span></span></p>
        <!--EndFragment--></body></html>`,
};
