import type { ClipboardData } from 'roosterjs-content-model-types';

const sample = (label: string, style: string, className = '') =>
    '<p>' +
    label +
    '</p><table style="width:180pt;table-layout:fixed;border-collapse:collapse"><tr>' +
    '<td style="width:180pt;padding:0;border:0"><p class="' +
    className +
    '" style="font:24pt Yu Gothic;line-height:36pt;margin:0;text-align:justify;' +
    style +
    '">漢字編集</p></td></tr></table>';

/**
 * Source-derived PAP.jcDistribute fallback, not a native clipboard capture.
 * The ordinary jcBoth/inter-ideograph paragraph must not distribute its final line.
 */
export const wordDistributedAlignmentClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Native inline\n漢字編集\nNative class\n漢字編集\nStandard\n漢字編集\nOrdinary\n漢字編集\nProbe end guard',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"><style>' +
        'p.Distributed{text-align:justify;text-justify:distribute-all-lines}' +
        '</style></head><body><!--StartFragment-->' +
        sample('Native inline', 'text-justify:distribute-all-lines') +
        sample('Native class', '', 'Distributed') +
        sample('Standard', 'text-align-last:justify') +
        sample('Ordinary', 'text-justify:inter-ideograph') +
        '<p>Probe end guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
