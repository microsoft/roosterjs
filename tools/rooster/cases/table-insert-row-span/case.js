'use strict';

/**
 * Inserting a row below a row that a merged cell spans gives the new row cells of its own, so the
 * merged cell keeps its two rows (#3453).
 * Calibrates scenario steps, the way rooster drives tables: ribbon buttons clicked by label, menu
 * items by text, and cells by position, typing and Tab, and a drag across cells to select them,
 * read with table and dom checks. Before the fix, the inserted row copied the merged cell's
 * spanAbove, so the merge grew to rowspan 3 and the new row had only 2 cells.
 * Both commits predate the DevTools hook (#3455), so this case checks the DOM only.
 */
module.exports = {
    id: 'table-insert-row-span',
    summary: 'Inserting a row below a merged cell leaves the merge two rows tall.',
    calibrates: ['scenario steps', 'table', 'dom'],
    source: {
        pr: 3453,
        test: 'packages/roosterjs-content-model-api/test/modelApi/table/insertTableRowTest.ts',
        testName: 'table with complex scenario - insertBelow',
    },

    proof: {
        base: '7285f4077eda1dce7b0561b91b8c4c94070be8f7',
        candidate: '7fd64659f34a0b4ec06c6acbdcf0f822ae3cca78',
    },

    sample: '../../scenarios/tables/insert-row-below-merged-cell.json',

    checks: [
        {
            id: 'merged-cell-keeps-two-rows',
            kind: 'dom',
            selector: 'td[rowspan]',
            expect: { count: 1, attributes: { rowspan: '2' } },
        },
        {
            id: 'new-row-has-its-own-cells',
            kind: 'table',
            expect: {
                rows: 4,
                columns: 3,
                cells: [
                    ['A1 A2', 'B1', 'C1'],
                    ['B2', 'C2'],
                    ['', '', ''],
                    ['A3', 'B3', 'C3'],
                ],
            },
        },
    ],

    expectedBaseFailures: ['merged-cell-keeps-two-rows', 'new-row-has-its-own-cells'],
};
