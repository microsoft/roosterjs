import type { ClipboardData } from 'roosterjs-content-model-types';

// Synthetic Word-export-shaped table metadata, not a native clipboard capture.
export const wordTableAltTextClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Table alternative metadata comparison\nRevenue North\nEmpty metadata Control\nLiteral text Control\nAbsent metadata Control\nTitle only Control\nSummary only Control',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head>
        <body><!--StartFragment-->
        <p>Table alternative metadata comparison</p>
        <table title="Quarterly revenue" summary="Revenue by region and quarter"
            unrelated="not retained" style="background-color:yellow">
            <tr><td>Revenue</td><td>North</td></tr></table>
        <table title="" summary=""><tr><td>Empty metadata</td><td>Control</td></tr></table>
        <table title="&quot;Report&quot; &lt;2026&gt; &amp; totals"
            summary="&lt;img src=x onerror=alert(1)&gt; &amp; &quot;totals&quot;">
            <tr><td>Literal text</td><td>Control</td></tr></table>
        <table><tr><td>Absent metadata</td><td>Control</td></tr></table>
        <table title="Title only"><tr><td>Title only</td><td>Control</td></tr></table>
        <table summary="Summary only"><tr><td>Summary only</td><td>Control</td></tr></table>
        <!--EndFragment--></body></html>`,
};
