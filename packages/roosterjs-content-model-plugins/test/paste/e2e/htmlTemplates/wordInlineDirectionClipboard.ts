import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic character direction scopes, not a native clipboard capture.
 * Word's character dir is independent of paragraph direction; CSS cases are standard controls.
 */
export const wordInlineDirectionClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
span.BidiScope{direction:rtl;unicode-bidi:isolate}
</style></head><body><!--StartFragment-->
<p>Direction start guard</p>
<p dir="ltr" style="font:18pt Arial;margin:0">Before <span dir="rtl">Alpha: <b>אבג</b> <i>123</i></span> After</p>
<p dir="rtl" style="font:18pt Arial;margin:0">עברית <span dir="ltr">Alpha: <b>אבג</b> <i>123</i></span> סוף</p>
<p dir="ltr" style="font:18pt Arial;margin:0">Class <span class="BidiScope">Alpha: <b>אבג</b> <i>123</i></span> After</p>
<p dir="ltr" style="font:18pt Arial;margin:0">Auto <span dir="auto">אבג <b>Alpha</b> 123</span> After</p>
<p dir="ltr" style="font:18pt Arial;margin:0">Control Alpha: <b>אבג</b> <i>123</i> After</p>
<p>Direction end guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
