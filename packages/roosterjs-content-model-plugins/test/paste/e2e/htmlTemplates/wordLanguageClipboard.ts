import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived active run and BODY language, not a native clipboard capture.
 * The empty SPAN is an HTML robustness control, not established native output.
 */
export const wordLanguageClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body lang="EN-US"><!--StartFragment-->' +
        '<p><span lang="FR-FR" style="mso-ansi-language:FR-FR">French <span lang="JA-JP">Japanese</span> Restored</span> BodyFallback</p>' +
        '<p><abbr lang="FR-FR">General <span lang="">Unknown</span> GeneralRestored</abbr></p>' +
        '<p><span lang="X-NONE">NativeNone</span> <span lang="DE-DE" style="mso-ansi-language:FR-FR;mso-fareast-language:JA-JP;mso-bidi-language:AR-SA">ActiveGerman</span></p>' +
        '<p><a href="https://example.com/MixedPath" lang="FR-FR">LinkedFrench</a></p>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
