import type { ClipboardData } from 'roosterjs-content-model-types';

const bullets = ['+', '✓', '◆', '✔', '\\2714', '-', '\\002D'];
const names = [
    'Plus',
    'Light check',
    'Diamond',
    'Heavy check',
    'Escaped heavy',
    'Dash',
    'Escaped dash',
];

// Source-shaped synthetic native bullet lists, not a captured Word clipboard.
export const wordLiteralBulletClipboard: ClipboardData = {
    types: ['text/html'],
    text: '',
    rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
        p {font:12pt Arial;line-height:1.4;margin-top:0;margin-bottom:0}
        ${bullets
            .map(
                (glyph, i) =>
                    `@list l${i}:level1 {mso-level-number-format:bullet;mso-level-text:"${glyph}";}`
            )
            .join('')}
        </style></head><body><!--StartFragment-->
        ${bullets
            .map((glyph, i) =>
                ['first', 'second']
                    .map(
                        part =>
                            `<p style="margin-left:36pt;text-indent:-18pt;mso-list:l${i} level1 lfo${
                                i + 1
                            }"><span style="mso-list:Ignore;font-family:'Segoe UI Symbol'">${
                                i == 4 ? '✔' : i == 6 ? '-' : glyph
                            }<span style="font:7pt Arial">&nbsp; </span></span>${
                                names[i]
                            } ${part}</p>`
                    )
                    .join('')
            )
            .join('')}
        <p>End guard</p><!--EndFragment--></body></html>`,
    image: null,
    files: [],
    customValues: {},
};
