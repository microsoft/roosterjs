import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic filled-rule colors from Word's HTML exporter.
 * CSS color is translated native fill intent, not a raw-browser raster reference.
 */
export const wordRuleColorClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
<style>.suppliedRule { color:#c00000; width:300pt }</style></head>
<body style="color:#7030a0"><!--StartFragment-->
<p>Probe start guard — supplied rule colors</p>
<p>Native fill intent — translated red</p><hr noshade size="8" style="color:#c00000;width:300pt">
<p>Explicit green background</p><hr noshade size="8" style="color:#c00000;background-color:#16803c;width:300pt">
<p>Independent green border</p><hr noshade size="8" style="color:#c00000;border:2px solid #16803c;width:300pt">
<p>Absent color remains gray</p><hr noshade size="8" width="400">
<p>Legacy blue browser paint</p><hr noshade color="#003399" size="8" width="400">
<p>Stylesheet supplied red</p><hr class="suppliedRule" noshade size="8">
<p>Probe end guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
