import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word HTML, not native clipboard bytes or spelling UI evidence.
 */
export const wordProofingClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
<style>.NoProof{mso-no-proof:yes}.Proof{mso-no-proof:no}
@list l0:level1{mso-level-number-format:decimal;mso-level-text:"%1."}</style></head><body>
<!--StartFragment--><p>Stylesheet: <span class="NoProof">Unproofed sample</span></p>
<p>Inline: <span style="mso-no-proof:yes">Inline unproofed</span></p>
<p>Enabled: <span class="Proof">Proofed sample</span></p>
<p style="mso-no-proof:yes">Outer off <span style="mso-no-proof:no">Nested on <span style="mso-no-proof:yes">Nested off</span></span></p>
<p><span spellcheck="true" style="mso-no-proof:yes">HTML priority</span></p>
<p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore;mso-no-proof:yes">1. </span>Ordinary list body</p>
<p>Unspecified control</p><p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
