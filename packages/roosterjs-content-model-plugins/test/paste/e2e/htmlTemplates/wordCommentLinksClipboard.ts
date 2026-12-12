import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Synthetic functional Word comment/link markup, not a native clipboard capture.
 */
export const wordCommentLinksClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Comment link comparison\nExternal formatted reference\nRelative reference\nProtocol-relative reference\nAnnotated body control\nNormal external control\nEnd guard',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
<style>p {font-family:Arial;font-size:16pt;line-height:24pt;margin:0}</style>
</head><body><!--StartFragment-->
<p>Comment link comparison</p>
<p><a href="https://example.invalid/reference#_msocom_1">External <b>formatted <i>reference</i></b></a></p>
<p><a href="reference.html#_msocom_1">Relative reference</a></p>
<p><a href="//example.invalid/reference#_msocom_1">Protocol-relative reference</a></p>
<p><a href="#_msocom_1" class="msocomanchor" id="_anchor_1" name="_msoanchor_1">[AB1]</a>Annotated body control</p>
<p><a href="https://example.invalid/reference#section">Normal external control</a></p>
<p><span style="mso-special-character:comment">[Comment symbol]</span></p>
<div style="mso-element:comment-list"><p>Private comment text</p></div>
<p>End guard</p>
<!--EndFragment--></body></html>`,
};
