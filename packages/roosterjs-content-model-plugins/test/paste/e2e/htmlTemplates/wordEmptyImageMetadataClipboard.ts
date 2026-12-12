import type { ClipboardData } from 'roosterjs-content-model-types';

// Original synthetic input, not a native clipboard capture. The alt="" contract occurs in
// Word14-marked saved HTML: https://github.com/patricegodefroid/patricegodefroid.github.io/blob/acfac04fdab1e0e0f17ff594580c4732da7f1534/antoine-cooking.htm#L494
// The PNG is an owned, generated blue rectangle; no source document prose or image is copied.
const image =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoCAYAAABpYH0BAAAAnklEQVR4AezSwQmAMAAEwZAmbNHKbFNr0FVQHMHnQTLZuazb7r9uMIcvCQBMfGMABBgF4lyBAKNAnCsQYBSIcwUCjAJxrkCApwVuHSgwcgIEGAXiXIEAo0CcKxBgFIhzBQKMAnGuQIBRIM4V+A/AeMsH5wqMuAABRoE4VyDAKBDnCgQYBeJcgQCjQJwrEGAUiHMFvhYwHuwrcwXGlzoAAAD//2qA/r8AAAAGSURBVAMAmgWrkaivbrUAAAAASUVORK5CYII=';

export const wordEmptyImageMetadataClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Image metadata comparison\nDecorative\nUnspecified\nDescribed\nEmpty metadata\nEmpty title',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head>
        <body><!--StartFragment-->
        <p>Image metadata comparison</p>
        <p>Decorative <img src="${image}" alt="" width="80" height="40"></p>
        <p>Unspecified <img src="${image}" width="80" height="40"></p>
        <p>Described <img src="${image}" alt="Blue &amp; &quot;wide&quot; rectangle"
            title="&lt;Rectangle&gt; &amp; details" width="80" height="40"></p>
        <p>Empty metadata <img src="${image}" alt="" title="" width="80" height="40"></p>
        <p>Empty title <img src="${image}" title="" width="80" height="40"></p>
        <!--EndFragment--></body></html>`,
};
