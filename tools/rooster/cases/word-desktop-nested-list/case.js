'use strict';

/**
 * Word Desktop nested lists paste without extra spacing (#3469).
 * Calibrates three kinds of check: list (each item's nesting level and left margin), model (the
 * Content Model's list level format), and layout (where an item sits in the editor). Before the
 * fix, nested items kept Word's left margin (96px and 144px) on top of the list's own indent, and
 * nested levels got a 1em top margin.
 */
module.exports = {
    id: 'word-desktop-nested-list',
    summary: 'Pasting a nested Word Desktop list keeps its levels without extra indent or spacing.',
    calibrates: ['list', 'model', 'layout'],
    source: {
        pr: 3469,
        test: 'packages/roosterjs-content-model-plugins/test/paste/e2e/wordNestedListMarginTest.ts',
    },

    proof: {
        base: '7a998ccda262dcb480df0713ba8bb1d0b58e87ac',
        candidate: 'c9e400cd0f0bbe1805189007c5562b03feea164a',
    },

    // The test's clipboard, from the sample library.
    sample: '../../samples/paste/word-desktop-nested-bullets.json',
    pasteSource: 'wordDesktop',

    checks: [
        {
            id: 'nested-item-indent',
            kind: 'list',
            expect: {
                items: [
                    { level: 1, text: 'Desktop Outlook', marginLeft: '0px' },
                    { level: 2, text: 'Compose window', marginLeft: '0px' },
                    { level: 2, text: 'Received message', marginLeft: '0px' },
                    { level: 3, text: 'Expanded reading pane', marginLeft: '0px' },
                    { level: 3, text: 'Pop-out window', marginLeft: '0px' },
                ],
            },
        },
        {
            // The second item's second list level: no top margin and no leftover padding.
            id: 'nested-level-format',
            kind: 'model',
            path: 'blocks[1].levels[1].format',
            expect: { matches: { marginTop: '0in', paddingLeft: null } },
        },
        {
            // A level-2 item starts one list indent (40px) past a level-1 item, at 80px.
            id: 'nested-item-position',
            kind: 'layout',
            selector: 'li',
            text: 'Compose window',
            expect: { leftGap: 80 },
        },
    ],

    expectedBaseFailures: ['nested-item-indent', 'nested-level-format', 'nested-item-position'],
};
