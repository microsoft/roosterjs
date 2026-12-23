'use strict';

/**
 * A pasted image wider than the editor isn't stretched (#3199).
 * Calibrates the image check. Before the fix, paste kept the image's width and height attributes,
 * so max-width narrowed an oversized image to the editor's width while it kept its full height.
 * The fix (imageSizeParser) drops both when the width is larger than the editor.
 * Both commits predate the DevTools hook (#3455), so this case also proves that DOM checks work
 * on builds without it.
 */
module.exports = {
    id: 'oversized-image',
    summary: 'A pasted image wider than the editor keeps its shape instead of stretching.',
    calibrates: 'image',
    source: {
        pr: 3199,
        test: 'packages/roosterjs-content-model-plugins/test/paste/parsers/imageSizeParserTest.ts',
        testName: 'Width greater than editor view width',
    },

    proof: {
        base: '80e65b7e497b249d96158886b490781a6cb5aebd',
        candidate: '84d11b09f1b1840b351307e61acb0603b958027f',
    },

    // Written for this case (the fix has no HTML test input): one image declared 3000x1500 and a
    // 150x75 control, both the same 200x100 PNG as a data: URI.
    sample: 'fixture.html',

    checks: [
        {
            id: 'oversized-image',
            kind: 'image',
            selector: 'img[alt="Oversized test image"]',
            expect: {
                count: 1,
                loaded: true,
                attributes: { width: null, height: null },
                width: '200px',
                height: '100px',
            },
        },
        {
            id: 'control-image',
            kind: 'image',
            selector: 'img[alt="Small control image"]',
            expect: {
                count: 1,
                loaded: true,
                attributes: { width: '150', height: '75' },
                width: '150px',
                height: '75px',
            },
        },
    ],

    expectedBaseFailures: ['oversized-image'],
};
