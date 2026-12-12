import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word HTML, not a native clipboard capture.
 * The supplied BODY default is independent of explicit and followed-link formatting.
 */
export const wordBodyLinkColorClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
<style>.explicit{color:#0066cc}</style></head><body link="#c00000" vlink="#7030a0">
<!--StartFragment--><p><a href="https://example.invalid/default">Source-default hyperlink</a></p>
<p><a href="https://example.invalid/css" class="explicit">Explicit CSS control</a></p>
<p style="color:#222222"><a href="https://example.invalid/inherit" style="color:inherit">Inherited CSS control</a></p>
<p><a href="https://example.invalid/followed"><span style="color:#7030a0">Explicit followed-link span</span></a></p>
<p>Ordinary text control</p><p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
