import type { ClipboardData } from 'roosterjs-content-model-types';

// Synthetic Word-export-shaped list definitions and per-LFO partial overrides.
export const wordListOverrideClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'List override comparison\nStart override\nContinued override\nFormat override\nUnmodified instance\nZero override\nOverride without base\nFormat without base\nMissing metadata',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
        @list l0:level1 {mso-level-number-format:alpha-upper;mso-level-start-at:4;}
        @list l0:level1 lfo2 {mso-level-start-at:7;}
        @list l0:level1 lfo3 {mso-level-number-format:roman-upper;}
        @list l1:level1 {mso-level-number-format:decimal;mso-level-start-at:4;}
        @list l1:level1 lfo4 {mso-level-start-at:0;}
        @list l2:level1 lfo5 {mso-level-start-at:7;}
        @list l3:level1 lfo6 {mso-level-number-format:roman-upper;}
        </style></head><body><!--StartFragment-->
        <p>List override comparison</p>
        <p style="mso-list:l0 level1 lfo2"><span style="mso-list:Ignore">G. </span>Start override</p>
        <p style="mso-list:l0 level1 lfo2"><span style="mso-list:Ignore">H. </span>Continued override</p>
        <p style="mso-list:l0 level1 lfo3"><span style="mso-list:Ignore">IV. </span>Format override</p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">D. </span>Unmodified instance</p>
        <p style="mso-list:l1 level1 lfo4"><span style="mso-list:Ignore">0. </span>Zero override</p>
        <p style="mso-list:l2 level1 lfo5"><span style="mso-list:Ignore">7. </span>Override without base</p>
        <p style="mso-list:l3 level1 lfo6"><span style="mso-list:Ignore">I. </span>Format without base</p>
        <p style="mso-list:l4 level1 lfo7"><span style="mso-list:Ignore">A. </span>Missing metadata</p>
        <!--EndFragment--></body></html>`,
};
