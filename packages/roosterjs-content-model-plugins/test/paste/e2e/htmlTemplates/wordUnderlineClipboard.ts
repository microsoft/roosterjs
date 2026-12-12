import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic scalar underline examples, not native clipboard bytes.
 * Pattern and word-only coverage are one feature; independent underline color is not included.
 */
export const wordUnderlineClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
<style>.Wave{text-decoration:underline;text-underline:wave}</style></head><body><!--StartFragment-->
<p><u style="text-underline:double">Native double</u></p>
<p><u style="text-underline:wave">Native wave</u></p>
<p><u style="text-underline:words;color:rgb(120,30,90)"><b>Native&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;words</b></u></p>
<p><span class="Wave">Stylesheet wave</span></p>
<p><u style="text-underline:wave;text-decoration:underline double">CSS priority</u></p>
<p><u style="text-underline:double">Outer <span style="text-decoration:none">Reset</span> Restored</u></p>
<p><u style="text-underline:double"><s>Double with single strike</s></u></p>
<p><u style="text-underline:wave"><s>Wave with single strike</s></u></p>
<p><u>Ordinary single</u></p><p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
