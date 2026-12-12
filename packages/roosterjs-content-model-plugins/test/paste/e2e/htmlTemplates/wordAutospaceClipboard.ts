import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word paragraph policies, not a native clipboard capture.
 * The combined native policy is qualified for Han/ASCII letter/digit spacing intent.
 */
export const wordAutospaceClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Start\n漢A漢1漢A漢1漢\n漢A漢1漢A漢1漢\n漢A漢1漢A漢1漢\n漢A漢1漢A漢1漢\nEnd',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body><!--StartFragment--><p>Start</p>' +
        '<p style="font-family:Yu Gothic;font-size:36pt;text-autospace:ideograph-numeric ideograph-other">漢A漢1漢A漢1漢</p>' +
        '<p style="font-family:Yu Gothic;font-size:36pt;text-autospace:none">漢A漢1漢A漢1漢</p>' +
        '<p style="font-family:Yu Gothic;font-size:36pt;text-autospace:normal">漢A漢1漢A漢1漢</p>' +
        '<p style="font-family:Yu Gothic;font-size:36pt;text-autospace:no-autospace">漢A漢1漢A漢1漢</p>' +
        '<p>End</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
