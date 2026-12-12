import type { ClipboardData } from 'roosterjs-content-model-types';

export const wordFloatingTableClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text:
        'Left floating table\nText beside left table\nRight floating table\nText beside right table\nCenter control',
    image: null,
    files: [],
    customValues: {},
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->
        <table align="left" style="width:180px;border-collapse:collapse"><tr><td style="height:48px;border:1px solid black">Left floating table</td></tr></table>
        <p>Text beside left table: supplied left alignment allows this paragraph to wrap beside the table rather than begin underneath it. Preserving that supplied alignment keeps the intended relationship between the table and the following text. This paragraph is deliberately long enough to finish below the table before the next example begins.</p>
        <table align="right" dir="rtl" style="width:180px;border-collapse:collapse"><tr><td style="height:48px;border:1px solid black">Right floating table</td></tr></table>
        <p>Text beside right table: the table retains its supplied right alignment in a right-to-left scope, while this surrounding paragraph keeps its original direction. Its text should occupy the available space beside the table. The following center-alignment control continues to use the existing Word normalization rather than being newly floated.</p>
        <table align="center" style="width:180px;border-collapse:collapse"><tr><td style="border:1px solid black">Center control</td></tr></table>
        <!--EndFragment--></body></html>`,
};
