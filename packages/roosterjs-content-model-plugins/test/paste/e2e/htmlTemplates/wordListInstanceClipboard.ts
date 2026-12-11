import type { ClipboardData } from 'roosterjs-content-model-types';

export const wordListInstanceClipboard: ClipboardData = {
    types: ['text/html'],
    text: '1. First list\n2. Continued first list\n1. Restarted second list',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
        <style>@list l0:level1 {mso-level-number-format:decimal;mso-level-start-at:1;}
        @list l0:level2 {mso-level-number-format:decimal;mso-level-start-at:1;}</style>
        </head><body><!--StartFragment-->
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">1.</span>First list</p>
        <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">2.</span>Continued first list</p>
        <p style="mso-list:l0 level1 lfo2"><span style="mso-list:Ignore">1.</span>Restarted second list</p>
        <!--EndFragment--></body></html>`,
};
