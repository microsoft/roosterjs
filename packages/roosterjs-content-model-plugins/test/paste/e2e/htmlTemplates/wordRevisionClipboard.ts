import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word Desktop revision containers, not a native clipboard capture.
 * The paired INS/DEL fixture represents supplied cite/datetime and presentation, not accept/reject.
 */
export const wordRevisionClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->
<p>Revision start guard</p>
<p style="font:21pt Calibri;margin:0">Revision before <del cite="mailto:editor@example.invalid" datetime="2025-01-02T03:04:00Z">deleted</del> <ins cite="mailto:editor@example.invalid" datetime="2025-01-03T03:04:00Z">inserted</ins> after.</p>
<p style="font:21pt Calibri;margin:0">No decoration <ins style="text-decoration:none">inserted reset</ins> after.</p>
<p style="font:21pt Calibri;margin:0">Visible guard <del style="display:none">hidden deletion</del>after.</p>
<p style="font:21pt Calibri;margin:0">Ordinary <s>strike control</s> after.</p>
<p>Revision end guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
