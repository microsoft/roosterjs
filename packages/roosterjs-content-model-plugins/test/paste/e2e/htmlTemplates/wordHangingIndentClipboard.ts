import type { ClipboardData } from 'roosterjs-content-model-types';

export const wordHangingIndentClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Hanging paragraph\nHanging heading\n1. List control\nA. Fallback marker item',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
        <style>@list l0:level1 {mso-level-number-format:decimal;}</style>
        </head><body><!--StartFragment-->
        <p style="margin-left:48px;text-indent:-24px">Hanging paragraph: the first line should begin to the left of the remaining lines, preserving the supplied paragraph formatting when content is pasted from Word Desktop. This deliberately long paragraph wraps in the demo so the hanging first line is visible.</p>
        <h2 style="margin-left:24px;text-indent:-12px">Hanging heading</h2>
        <p style="mso-list:l0 level1 lfo1;margin-left:48px;text-indent:-24px"><span style="mso-list:Ignore">1.</span>List control</p>
        <p style="mso-list:l9 level1 lfo9;margin-left:48px;text-indent:-24px"><span style="mso-list:Ignore">A. </span>Fallback marker item</p>
        <!--EndFragment--></body></html>`,
};
