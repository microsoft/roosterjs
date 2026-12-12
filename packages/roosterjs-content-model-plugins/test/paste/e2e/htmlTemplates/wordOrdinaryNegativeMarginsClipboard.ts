import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Synthetic Word-shaped signed paragraph margins, not a native clipboard capture.
 */
export const wordOrdinaryNegativeMarginsClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Signed paragraph comparison\nNegative paragraph\nNegative heading\nStylesheet paragraph\nNo-list paragraph\nFractional paragraph\nPositive control\nZero control\nEnd guard',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
<style>
.Signed { margin-left:-24pt }
p,h2 { font-family:Arial;font-size:18pt;line-height:24pt;margin-top:0;margin-right:0;margin-bottom:0;text-indent:0 }
</style></head><body><!--StartFragment-->
<p>Signed paragraph comparison</p>
<p style="margin-left:-24pt">Negative paragraph</p>
<h2 style="margin-left:-24pt">Negative heading</h2>
<p class="Signed">Stylesheet paragraph</p>
<p style="mso-list:none;margin-left:-24pt">No-list paragraph</p>
<p style="margin-left:-.5pt">Fractional paragraph</p>
<p style="margin-left:24pt">Positive control</p>
<p style="margin-left:0">Zero control</p>
<p>End guard</p>
<!--EndFragment--></body></html>`,
};
