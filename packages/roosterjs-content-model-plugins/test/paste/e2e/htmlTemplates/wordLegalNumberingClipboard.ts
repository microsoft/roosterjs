import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic legal numbering, not a native Word clipboard capture.
 * The native writer omits the default dot template. Explicit/composite dot
 * recognition is outside this fixture's independent legal-flag contract.
 */
export const wordLegalNumberingClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Legal numbering\nLegal nine\nLegal ten\nOrdinary nine\nOrdinary ten\nOverride nine\nOverride ten\nReset nine\nReset ten\nAlpha one\nAlpha two\nPadded eight\nPadded nine\nPadded ten\nBullet item\nNumberless item\nParenthesis nine\nParenthesis ten\nEnd guard',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
@list l0:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;mso-level-legal-format:yes;}
@list l0:level1 lfo4 {mso-level-legal-format:no;}
@list l1:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;}
@list l1:level1 lfo3 {mso-level-legal-format:yes;}
@list l2:level1 {mso-level-number-format:alpha-lower;mso-level-legal-format:yes;}
@list l3:level1 {mso-level-number-format:arabic-leading-zero;mso-level-start-at:8;mso-level-legal-format:yes;}
@list l4:level1 {mso-level-number-format:bullet;mso-level-text:•;mso-level-legal-format:yes;}
@list l5:level1 {mso-level-number-format:none;mso-level-legal-format:yes;}
@list l6:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;mso-level-text:"(%1)";mso-level-legal-format:yes;}
.MsoListParagraph {font:12pt Arial;margin:0 0 0 54pt;text-indent:-18pt;}
</style></head><body><!--StartFragment-->
<p>Legal numbering</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">9. </span>Legal nine</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">10. </span>Legal ten</p>
<p>Ordinary control</p>
<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">IX. </span>Ordinary nine</p>
<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">X. </span>Ordinary ten</p>
<p>LFO yes</p>
<p class="MsoListParagraph" style="mso-list:l1 level1 lfo3"><span style="mso-list:Ignore">9. </span>Override nine</p>
<p class="MsoListParagraph" style="mso-list:l1 level1 lfo3"><span style="mso-list:Ignore">10. </span>Override ten</p>
<p>LFO no</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo4"><span style="mso-list:Ignore">IX. </span>Reset nine</p>
<p class="MsoListParagraph" style="mso-list:l0 level1 lfo4"><span style="mso-list:Ignore">X. </span>Reset ten</p>
<p>Alphabetic</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo5"><span style="mso-list:Ignore">1. </span>Alpha one</p>
<p class="MsoListParagraph" style="mso-list:l2 level1 lfo5"><span style="mso-list:Ignore">2. </span>Alpha two</p>
<p>ArabicLZ exception</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo6"><span style="mso-list:Ignore">08. </span>Padded eight</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo6"><span style="mso-list:Ignore">09. </span>Padded nine</p>
<p class="MsoListParagraph" style="mso-list:l3 level1 lfo6"><span style="mso-list:Ignore">10. </span>Padded ten</p>
<p>Non-numeric controls</p>
<p class="MsoListParagraph" style="mso-list:l4 level1 lfo7"><span style="mso-list:Ignore">• </span>Bullet item</p>
<p class="MsoListParagraph" style="mso-list:l5 level1 lfo8">Numberless item</p>
<p>Supported template</p>
<p class="MsoListParagraph" style="mso-list:l6 level1 lfo9"><span style="mso-list:Ignore">(9) </span>Parenthesis nine</p>
<p class="MsoListParagraph" style="mso-list:l6 level1 lfo9"><span style="mso-list:Ignore">(10) </span>Parenthesis ten</p>
<p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
