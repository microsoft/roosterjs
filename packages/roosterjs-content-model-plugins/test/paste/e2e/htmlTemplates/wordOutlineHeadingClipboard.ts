import type { ClipboardData } from 'roosterjs-content-model-types';

// Source-derived synthetic, not a native clipboard capture or Word accessibility reference.
// Word's FWriteCssPapOutlineLvl exports native 0-8 as mso-outline-level:1-9,
// and native 9 as body-text. Standard ARIA is the portable semantic representation.
export const wordOutlineHeadingClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Outline heading comparison',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<style>p.seven{mso-outline-level:7}p.sample,h2.sample{' +
        'font-family:Arial;font-size:18pt;font-weight:normal;line-height:normal;margin:0}</style>' +
        '</head><body><!--StartFragment--><p>Start guard</p>' +
        '<p class="sample seven">Native stylesheet seven</p>' +
        '<p class="sample" style="mso-outline-level:2">Native inline two</p>' +
        '<p class="sample" style="mso-outline-level:9">Native inline nine</p>' +
        '<p class="sample seven" style="mso-outline-level:body-text">Body text reset</p>' +
        '<h2 class="sample" style="mso-outline-level:9">Ordinary H2 control</h2>' +
        '<p class="sample" role="heading" aria-level="7">Standard heading seven</p>' +
        '<p class="sample" role="note" style="mso-outline-level:2">Explicit note control</p>' +
        '<p class="sample" style="mso-outline-level:0">Invalid native control</p>' +
        '<p class="sample seven"><span style="font-size:9pt">Small run large heading strut</span></p>' +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
