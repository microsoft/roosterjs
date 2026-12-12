import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic fDStrike/sprmCFDStrike examples, not a native capture.
 * FWriteCssStrikeThrough emits scalar text-line-through:double with an implied S
 * or stylesheet line-through. Compound native pattern/color syntax is not inferred.
 */
export const wordStrikeClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>.NativeDouble{text-decoration:line-through;text-line-through:double}</style>' +
        '</head><body><!--StartFragment-->' +
        '<p style="font-size:24pt;color:#202020"><s style="text-line-through:double">Native double</s></p>' +
        '<p style="font-size:24pt;color:#202020"><span class="NativeDouble">Stylesheet double</span></p>' +
        '<p style="font-size:24pt;color:#202020"><s style="text-line-through:double;text-decoration-color:green"><u style="text-underline:wave;text-decoration-color:purple">Independent owners</u></s></p>' +
        '<p style="font-size:24pt;color:#202020"><s style="text-decoration:line-through double blue">Standard double</s></p>' +
        '<p style="font-size:24pt;color:#202020"><s style="text-line-through:double;text-decoration:line-through solid">Solid control</s></p>' +
        '<p style="font-size:24pt;color:#202020"><s style="text-line-through:none;text-decoration:none">Off control</s></p>' +
        '<p style="font-size:24pt;color:#202020"><s>Single control</s></p>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
