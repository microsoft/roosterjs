import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic default ArabicLZ export, not a native clipboard capture.
 * Word omits the ordinary current-level dot template; LFO overrides remain independent.
 */
export const wordLeadingZeroClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Native leading zero\nBoundary eight\nBoundary nine\nBoundary ten\nDefault one\nDefault two\nOverride eight\nOverride nine\nOverride ten\nDecimal eight\nDecimal nine\nDecimal ten\nRoman nine\nRoman ten\nEnd guard',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
@list l0:level1 {mso-level-number-format:arabic-leading-zero;mso-level-start-at:8;}
@list l1:level1 {mso-level-number-format:arabic-leading-zero;}
@list l2:level1 {mso-level-number-format:roman-upper;mso-level-start-at:8;}
@list l2:level1 lfo3 {mso-level-number-format:arabic-leading-zero;}
@list l3:level1 {mso-level-start-at:8;}
@list l4:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;}
.MsoListParagraph {font:12pt Arial;margin:0 0 0 54pt;text-indent:-18pt;}
</style></head><body><!--StartFragment-->
<p>Native leading zero</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">08. </span>Boundary eight</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">09. </span>Boundary nine</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">10. </span>Boundary ten</p>
<p>Default start</p>
<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">01. </span>Default one</p>
<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">02. </span>Default two</p>
<p>LFO override</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo3"><span style="mso-list:Ignore">08. </span>Override eight</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo3"><span style="mso-list:Ignore">09. </span>Override nine</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo3"><span style="mso-list:Ignore">10. </span>Override ten</p>
<p>Decimal control</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo4"><span style="mso-list:Ignore">8. </span>Decimal eight</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo4"><span style="mso-list:Ignore">9. </span>Decimal nine</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo4"><span style="mso-list:Ignore">10. </span>Decimal ten</p>
<p>Roman control</p>
<p class="MsoListParagraph" style="mso-list:l4 level1 lfo5"><span style="mso-list:Ignore">IX. </span>Roman nine</p>
<p class="MsoListParagraph" style="mso-list:l4 level1 lfo5"><span style="mso-list:Ignore">X. </span>Roman ten</p>
<p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
