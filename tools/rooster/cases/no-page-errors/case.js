'use strict';

/**
 * A paste raises no uncaught errors in the page.
 * Calibrates the noPageErrors check. There's no fixed paste crash in the history, so the
 * known-bad build is current master with planted.patch applied to its disposable copy (never
 * committed): it throws an uncaught error right after every paste.
 */
module.exports = {
    id: 'no-page-errors',
    summary: 'Pasting raises no uncaught errors in the page.',
    calibrates: 'noPageErrors',
    source: { planted: 'planted.patch' },

    proof: {
        base: 'cc69e7f357dc61f523eb000944aed67c1cb8281d',
        basePatch: 'planted.patch',
        candidate: 'cc69e7f357dc61f523eb000944aed67c1cb8281d',
    },

    sample: '../../samples/paste/web-page-snippet.json',

    checks: [
        {
            // The paste itself still works, so only the error tells the builds apart.
            id: 'pasted',
            kind: 'text',
            expect: { contains: ['Weekend trail guide', 'Trails close at sunset.'] },
        },
        { id: 'no-page-errors', kind: 'noPageErrors' },
    ],

    expectedBaseFailures: ['no-page-errors'],
};
