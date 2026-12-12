import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word HTML, not a native capture.
 * Supplied image attributes only; no reconstruction of absent VML geometry.
 */
export const wordImageSpacingClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head><body>
<!--StartFragment-->
<p>Supplied spacing on both axes<br><img alt="Legacy spacing" width="80" height="40" hspace="12" vspace="8" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'%3E%3Crect width='80' height='40' fill='%230066cc'/%3E%3C/svg%3E">Following text</p>
<p>Explicit zero control<br><img alt="Zero control" width="80" height="40" hspace="12" vspace="8" style="margin:0" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'%3E%3Crect width='80' height='40' fill='%23008000'/%3E%3C/svg%3E">Following text</p>
<p>Explicit positive control<br><img alt="CSS control" width="80" height="40" hspace="12" vspace="8" style="margin:3px 5px" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='40'%3E%3Crect width='80' height='40' fill='%23800080'/%3E%3C/svg%3E">Following text</p>
<p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
