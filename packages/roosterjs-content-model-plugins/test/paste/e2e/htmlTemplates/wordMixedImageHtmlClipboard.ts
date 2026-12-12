import type { ClipboardData } from 'roosterjs-content-model-types';

// Source-derived selected-picture HTML + PNG, without a text flavor; not a native capture.
// The owned generated raster need not match the HTML resource's size, crop or bytes.
const image =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoCAYAAABpYH0BAAAAnklEQVR4AezSwQmAMAAEwZAmbNHKbFNr0FVQHMHnQTLZuazb7r9uMIcvCQBMfGMABBgF4lyBAKNAnCsQYBSIcwUCjAJxrkCApwVuHSgwcgIEGAXiXIEAo0CcKxBgFIhzBQKMAnGuQIBRIM4V+A/AeMsH5wqMuAABRoE4VyDAKBDnCgQYBeJcgQCjQJwrEGAUiHMFvhYwHuwrcwXGlzoAAAD//2qA/r8AAAAGSURBVAMAmgWrkaivbrUAAAAASUVORK5CYII=';

export const wordMixedImageHtmlClipboard: ClipboardData = {
    types: ['text/html', 'image/png'],
    text: '',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head>
        <body><!--StartFragment--><p><span><img src="${image}"
        alt="Blue &amp; &quot;wide&quot; rectangle — emitted description"
        width="160" height="80"></span></p><!--EndFragment--></body></html>`,
    imageDataUri: image,
};
