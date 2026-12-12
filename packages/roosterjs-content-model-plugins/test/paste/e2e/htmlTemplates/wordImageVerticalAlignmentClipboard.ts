import type { ClipboardData } from 'roosterjs-content-model-types';

// Original text and owned PNG stand-in. Public saved Word 10 HTML (not a clipboard capture)
// corroborates IMG align=absmiddle at lines 214-215, with Word metadata at lines 9-11:
// https://github.com/fromasmtodisasm/Silent-Storm/blob/1b42117fc36fdfdf3e31da39faf72517e9c89bc8/Tools/LogExplorer/le302/le302/INTEL/Tour/Pages/AuditSchema.htm#L214
const src =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAFAAAAAoCAYAAABpYH0BAAAAnklEQVR4AezSwQmAMAAEwZAmbNHKbFNr0FVQHMHnQTLZuazb7r9uMIcvCQBMfGMABBgF4lyBAKNAnCsQYBSIcwUCjAJxrkCApwVuHSgwcgIEGAXiXIEAo0CcKxBgFIhzBQKMAnGuQIBRIM4V+A/AeMsH5wqMuAABRoE4VyDAKBDnCgQYBeJcgQCjQJwrEGAUiHMFvhYwHuwrcwXGlzoAAAD//2qA/r8AAAAGSURBVAMAmgWrkaivbrUAAAAASUVORK5CYII=';

const cases = [
    ...[
        'absmiddle',
        'middle',
        'top',
        'texttop',
        'absbottom',
        'bottom',
        'baseline',
        'left',
        'right',
    ].map(align => `alt="legacy-${align}" align="${align}"`),
    ...['baseline', 'text-top', 'text-bottom', 'middle', '3px', '25%', 'super'].map(
        align => `alt="css-${align}" style="vertical-align:${align}"`
    ),
    'alt="css-precedence" align="absmiddle" style="vertical-align:top"',
    'alt="default"',
    'alt="css-bottom" style="vertical-align:bottom"',
];

export const wordImageVerticalAlignmentClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Image alignment comparison',
    image: null,
    files: [],
    customValues: {},
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document">' +
        '<meta name="Generator" content="Microsoft Word 10"></head><body><!--StartFragment-->' +
        '<p>Image alignment comparison</p>' +
        cases
            .map(
                attributes =>
                    `<p style="font-family:Arial;font-size:24pt;line-height:48pt;margin:0;color:black;clear:both">Before<img src="${src}" width="80" height="40" ${attributes}>After</p>`
            )
            .join('') +
        '<!--EndFragment--></body></html>',
};
