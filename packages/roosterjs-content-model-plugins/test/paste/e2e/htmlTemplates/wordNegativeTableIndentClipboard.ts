import type { ClipboardData } from 'roosterjs-content-model-types';

export const wordNegativeTableIndentClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Table indentation baseline\nNegative table indent\nPositive CSS control\nLeft alignment control\nRight alignment control',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->
        <p>Table indentation baseline</p>
        <table style="width:220px;border-collapse:collapse;margin:0 0 0 12px;margin-left:-24px"><tr><td style="height:48px;border:1px solid black">Negative table indent</td></tr></table>
        <p>The nonfloating table above should extend 24 pixels to the left of the baseline.</p>
        <table align="right" style="text-align:left;width:220px;border-collapse:collapse;margin-left:-24px;margin:0 0 0 24px"><tr><td style="height:48px;border:1px solid black">Positive CSS control</td></tr></table>
        <p>The later margin shorthand and CSS text alignment take priority over earlier declarations and HTML alignment.</p>
        <table align="left" style="float:right;width:220px;border-collapse:collapse;margin-left:-24px"><tr><td style="height:48px;border:1px solid black">Left alignment control</td></tr></table>
        <p>Floating tables retain their existing margin cleanup and supplied alignment. This paragraph provides enough surrounding text to continue below the table before the next control is reached, keeping each example separate and readable in the paste demo.</p>
        <table align="right" style="float:none;width:220px;border-collapse:collapse;margin-left:-24px"><tr><td style="height:48px;border:1px solid black">Right alignment control</td></tr></table>
        <p>An explicit float none does not remove the legacy right alignment from the floating-table guard. This surrounding paragraph continues beneath the final control and makes its relationship to the table visible.</p>
        <!--EndFragment--></body></html>`,
};
