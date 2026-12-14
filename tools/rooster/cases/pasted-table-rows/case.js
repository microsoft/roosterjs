'use strict';

/**
 * A pasted table keeps every row, and the editor shows all of its text.
 * Calibrates two kinds of check: table (rows, columns, and cell text) and text. There's no fixed
 * table-structure or text-loss bug among the paste fixes used here, so the known-bad build is
 * current master with planted.patch applied to its disposable copy (never committed): it drops
 * the last row of every pasted table.
 */
module.exports = {
    id: 'pasted-table-rows',
    summary: 'Pasting a table keeps all of its rows and text.',
    calibrates: ['table', 'text'],
    source: { planted: 'planted.patch' },

    proof: {
        base: 'cc69e7f357dc61f523eb000944aed67c1cb8281d',
        basePatch: 'planted.patch',
        candidate: 'cc69e7f357dc61f523eb000944aed67c1cb8281d',
    },

    sample: '../../samples/paste/web-page-table.json',

    checks: [
        {
            id: 'table-shape',
            kind: 'table',
            expect: {
                rows: 4,
                columns: 3,
                cells: [
                    ['Day', 'Opens', 'Closes'],
                    ['Monday', '8:00 AM', '6:00 PM'],
                    ['Wednesday', '8:00 AM', '8:00 PM'],
                    ['Saturday', '9:00 AM', '4:00 PM'],
                ],
            },
        },
        {
            id: 'all-text',
            kind: 'text',
            expect: { contains: ['Monday', 'Wednesday', 'Saturday', '4:00 PM'] },
        },
    ],

    expectedBaseFailures: ['table-shape', 'all-text'],
};
