import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic, not a native Word clipboard capture.
 * Word omits default dot text normally, but forces it when an LFO changes
 * the base parenthesis template to the default. Both refer to the same counter.
 */
export const wordExplicitDefaultMarkerClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Explicit default markers\nForced nine\nForced ten\nOmitted nine\nOmitted ten\nBase nine\nBase ten\nAlpha one\nAlpha two\nPadded eight\nPadded nine\nPadded ten\nLegal nine\nLegal ten\nReset nine\nReset ten\nEnd guard',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
@list l0:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;mso-level-text:"%1)";}
@list l0:level1 lfo1 {mso-level-text:"%1.";}
@list l0:level1 lfo6 {mso-level-text:"%1.";mso-level-legal-format:yes;}
@list l0:level1 lfo7 {mso-level-text:"%1.";mso-level-legal-format:no;}
@list l1:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;}
@list l2:level1 {mso-level-number-format:alpha-lower;mso-level-text:"%1)";}
@list l2:level1 lfo4 {mso-level-text:"%1.";}
@list l3:level1 {mso-level-number-format:arabic-leading-zero;mso-level-start-at:8;mso-level-text:"%1.";mso-level-legal-format:yes;}
.MsoListParagraph {font:12pt Arial;margin:0 0 0 54pt;text-indent:-18pt;}
</style></head><body><!--StartFragment-->
<p>Explicit default markers</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">IX. </span>Forced nine</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">X. </span>Forced ten</p>
<p>Omitted control</p>
<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">IX. </span>Omitted nine</p>
<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">X. </span>Omitted ten</p>
<p>Unchanged base parenthesis</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo3"><span style="mso-list:Ignore">IX) </span>Base nine</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo3"><span style="mso-list:Ignore">X) </span>Base ten</p>
<p>Alphabetic forced default</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo4"><span style="mso-list:Ignore">a. </span>Alpha one</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo4"><span style="mso-list:Ignore">b. </span>Alpha two</p>
<p>ArabicLZ legal exception</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo5"><span style="mso-list:Ignore">08. </span>Padded eight</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo5"><span style="mso-list:Ignore">09. </span>Padded nine</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo5"><span style="mso-list:Ignore">10. </span>Padded ten</p>
<p>Legal yes</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo6"><span style="mso-list:Ignore">9. </span>Legal nine</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo6"><span style="mso-list:Ignore">10. </span>Legal ten</p>
<p>Legal no</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo7"><span style="mso-list:Ignore">IX. </span>Reset nine</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo7"><span style="mso-list:Ignore">X. </span>Reset ten</p>
<p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
