import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word footnote references, not native clipboard or hover-popup captures.
 */
export const wordEmptyHyperlinkTooltipClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->
<p>Start guard</p>
<table title="Table context tooltip" style="border-collapse:collapse"><tr>
<td style="border:1px solid #444;padding:6pt"><p>Native footnote <a href="#_ftn1" name="_ftnref1" title="" style="mso-footnote-id:ftn1"><sup>1</sup></a></p></td>
<td style="border:1px solid #444;padding:6pt"><p><a href="https://example.invalid/ordinary">Absent-title link</a></p></td>
<td style="border:1px solid #444;padding:6pt"><p><a href="https://example.invalid/tip" title="Link-specific tip">Named tooltip link</a></p></td>
</tr></table>
<p><a href="https://example.invalid/nested" target="_blank" title="Outer link tooltip">Linked text <span style="mso-footnote-id:ftn5" title=""><sup>5</sup></span> continued text <span title="Nested tip">Override</span> final text</a></p>
<p><a href="#_ftnref1" name="_ftn1" title="">Footnote body</a></p>
<p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
