import type { ClipboardData } from 'roosterjs-content-model-types';

/**
 * Original synthetic fixture for Word's native BR clear=none/left/right/all contract.
 * CSS cases are interoperability controls, not claimed native writer output.
 * Producer reference: htmlwsp.cpp:404-413,769-784 (no producer code reproduced).
 */
export const wordBreakClearClipboard: ClipboardData = {
    types: ['text/html', 'text/plain'],
    text: 'Break clearing comparison\nEnd guard',
    rawHtml:
        '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
        '<p>Break clearing comparison</p>' +
        [
            ['native-all-left', 'left', 'all', ''],
            ['native-all-right', 'right', 'all', ''],
            ['native-left', 'left', 'left', ''],
            ['native-right', 'right', 'right', ''],
            ['opposite-side', 'left', 'right', ''],
            ['native-none', 'left', 'none', ''],
            ['css-none', 'left', 'all', 'none'],
            ['css-both', 'left', 'none', 'both'],
        ]
            .map(
                ([label, float, clear, css]) =>
                    '<p style="font-family:Segoe UI;font-size:14px;line-height:20px;margin:0">' +
                    '<img alt="Original one-pixel fixture" width="60" height="80" ' +
                    'src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQKzsKAAInAWJxOomGAAAAAElFTkSuQmCC" ' +
                    `style="float:${float};width:60px;height:80px">Before ${label}` +
                    `<br clear="${clear}"${css ? ` style="clear:${css}"` : ''}>` +
                    `After ${label}</p><p style="line-height:60px;margin:0">Spacer</p>`
            )
            .join('') +
        '<p>End guard</p><!--EndFragment--></body></html>',
    image: null,
    files: [],
    customValues: {},
};
