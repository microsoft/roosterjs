import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived named equal-section fixture, not a native clipboard capture.
 */
export const wordSectionColumnsClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Native named first\nNative named second\nModern first\nModern second\nUnknown first\nUnknown second\nUnequal first\nUnequal second',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"><style>' +
        '@page WordSection1{mso-columns:2 even 36pt}' +
        '@page WordSection2{mso-columns:2 not-even 180pt 36pt 144pt}' +
        'div.WordSection1{page:WordSection1}div.WordSection2{page:WordSection2}' +
        '</style></head><body><!--StartFragment-->' +
        '<div class="WordSection1" style="font:12pt Arial;line-height:18pt"><p style="margin:0">Native named first</p><p style="margin:0">Native named second</p></div>' +
        '<div style="font:12pt Arial;line-height:18pt;column-count:2;column-gap:36pt"><p style="margin:0">Modern first</p><p style="margin:0">Modern second</p></div>' +
        '<div style="font:12pt Arial;line-height:18pt;page:UnrelatedSection"><p style="margin:0">Unknown first</p><p style="margin:0">Unknown second</p></div>' +
        '<div class="WordSection2" style="font:12pt Arial;line-height:18pt"><p style="margin:0">Unequal first</p><p style="margin:0">Unequal second</p></div>' +
        '<!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
