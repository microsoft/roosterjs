import type { ClipboardData } from 'roosterjs-content-model-types';

// Source-derived synthetic qualification fixture, not a native clipboard capture.
export const wordFrameClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Probe start guard\nNative frame text\nBody text flows beside the native paragraph frame.\nOrdinary one-cell table control\nOrdinary table cell\nProbe end guard',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment--><p>Probe start guard</p><div style="mso-element:frame;mso-element-frame-width:108pt;mso-element-frame-hspace:0pt;mso-element-frame-vspace:0pt;mso-element-wrap:around;mso-element-anchor-vertical:paragraph;mso-element-anchor-horizontal:column;mso-element-left:left;mso-element-top:0pt"><table cellspacing="0" cellpadding="0" hspace="0" vspace="0" width="144" align="left"><tr><td valign="top" align="left" style="padding:0pt"><p style="font:12pt Arial;line-height:18pt;margin:0">Native frame text</p></td></tr></table></div><p style="font:12pt Arial;line-height:18pt;margin:0">Body text flows beside the native paragraph frame. Body text flows beside the native paragraph frame. Body text flows beside the native paragraph frame. Body text flows beside the native paragraph frame. </p><br clear="all"><p>Ordinary one-cell table control</p><table cellspacing="0" cellpadding="0" width="144" align="left"><tr><td valign="top" align="left" style="padding:0pt"><p style="font:12pt Arial;line-height:18pt;margin:0">Ordinary table cell</p></td></tr></table><br clear="all"><p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
