import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Source-derived synthetic Word instance-layout fixture, not a native capture.
 * The supplied TD padding/borders contribute to standard-fixed browser geometry.
 */
export const wordNativeTableLayoutClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head>' +
        '<body><!--StartFragment-->' +
        [
            ['Native fixed policy', 'mso-table-layout-alt:fixed'],
            ['Explicit auto control', 'table-layout:auto;mso-table-layout-alt:fixed'],
            ['Standard fixed equivalent', 'table-layout:fixed'],
            ['Explicit fixed control', 'table-layout:fixed;mso-table-layout-alt:auto'],
        ]
            .map(
                ([label, policy]) =>
                    '<p>' +
                    label +
                    '</p><table cellspacing="0" cellpadding="0" style="' +
                    'width:390pt;border-collapse:collapse;' +
                    policy +
                    '"><tr>' +
                    ['Reference', 'LongUnbrokenReferenceIdentifierWithSeveralCharacters']
                        .map(
                            text =>
                                '<td width="260" style="width:195pt;border:1px solid #444;padding:6pt">' +
                                '<p style="font-family:Arial;font-size:12pt;line-height:18pt;margin:0">' +
                                text +
                                '</p></td>'
                        )
                        .join('') +
                    '</tr></table>'
            )
            .join('') +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
