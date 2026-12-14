'use strict';

/**
 * One Ctrl+Z after a paste puts the editor back to how it was before the paste.
 * Calibrates the undo check. There's no fixed undo bug in the history, so the known-bad build is
 * current master with planted.patch applied to its disposable copy (never committed): right
 * after the paste, it makes a second edit with its own undo snapshot, so one Ctrl+Z only undoes
 * that edit.
 */
module.exports = {
    id: 'undo-restores',
    summary: 'One Ctrl+Z after a paste removes the whole paste.',
    calibrates: 'undo',
    source: { planted: 'planted.patch' },

    proof: {
        base: 'cc69e7f357dc61f523eb000944aed67c1cb8281d',
        basePatch: 'planted.patch',
        candidate: 'cc69e7f357dc61f523eb000944aed67c1cb8281d',
    },

    sample: '../../samples/paste/web-page-snippet.json',

    checks: [
        {
            // The paste happened, so the undo check has something to undo.
            id: 'pasted',
            kind: 'text',
            expect: { contains: ['Weekend trail guide', 'Trails close at sunset.'] },
        },
        { id: 'undo', kind: 'undo' },
        { id: 'undo-empties', kind: 'undo', expect: { empty: true } },
    ],

    expectedBaseFailures: ['undo', 'undo-empties'],
};
