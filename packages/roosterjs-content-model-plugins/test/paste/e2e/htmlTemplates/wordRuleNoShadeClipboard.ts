import type { ClipboardData } from 'roosterjs-content-model-types';

// Source-derived synthetic HTML: Word FWriteHtmlHR emits noshade, size, width and align.
export const wordRuleNoShadeClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Horizontal rule shading comparison\nBare boolean, left\nEmpty boolean, right\nBoolean false is present, centered\nAbsent attribute, inset control\nInline CSS overrides native appearance\nStylesheet CSS overrides native appearance',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
        <style>.ruleOverride { border:2px dashed blue; background-color:cyan; width:240px; height:10px; }</style>
        </head><body><!--StartFragment-->
        <p>Horizontal rule shading comparison</p>
        <p>Bare boolean, left</p><hr noshade size="8" width="300" align="left">
        <p>Empty boolean, right</p><hr noshade="" size="8" width="300" align="right">
        <p>Boolean false is present, centered</p><hr noshade="false" size="8" width="300" align="center">
        <p>Absent attribute, inset control</p><hr size="8" width="300" align="left">
        <p>Inline CSS overrides native appearance</p>
        <hr noshade size="8" width="300" align="right" class="ruleOverride"
            style="border:3px inset red;background-color:yellow;width:220px;height:6px;margin-left:0;margin-right:auto">
        <p>Stylesheet CSS overrides native appearance</p>
        <hr noshade size="8" width="300" align="left" class="ruleOverride">
        <!--EndFragment--></body></html>`,
};
