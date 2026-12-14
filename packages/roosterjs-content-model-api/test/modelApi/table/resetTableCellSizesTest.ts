import { createTable, createTableCell } from 'roosterjs-content-model-dom';
import { resetTableCellSizes } from '../../../lib/modelApi/table/resetTableCellSizes';
import type { ContentModelTable, ContentModelTableCell } from 'roosterjs-content-model-types';

describe('resetTableCellSizes', () => {
    let table: ContentModelTable;

    beforeEach(() => {
        table = createTable(2);
        table.widths = [100, 120];
        table.rows.forEach(row => {
            row.height = 40;
            row.cells = [createTableCell(), createTableCell()];
            row.cells.forEach(cell => {
                cell.cachedElement = document.createElement('td');
                cell.format.width = '80px';
                cell.format.height = '30px';
            });
        });
    });

    function getCells() {
        return table.rows.reduce<ContentModelTableCell[]>(
            (cells, row) => cells.concat(row.cells),
            []
        );
    }

    it('clears cell caches and uses border box', () => {
        resetTableCellSizes(table, false, false);

        getCells().forEach(cell => {
            expect(cell.cachedElement).toBeUndefined();
            expect(cell.format.useBorderBox).toBeTrue();
        });
    });

    it('removes explicit cell sizes of both dimensions when the table has sizes', () => {
        resetTableCellSizes(table, true, false);

        getCells().forEach(cell => {
            expect(cell.format.width).toBeUndefined();
            expect(cell.format.height).toBeUndefined();
        });
    });

    it('keeps explicit cell sizes of unchanged dimensions without table sizes', () => {
        table.widths = [0, 120];
        table.rows[1].height = 0;

        resetTableCellSizes(table, false, false);

        expect(table.rows[0].cells[0].format).toEqual({ useBorderBox: true, width: '80px' });
        expect(table.rows[0].cells[1].format).toEqual({ useBorderBox: true });
        expect(table.rows[1].cells[0].format).toEqual({
            useBorderBox: true,
            width: '80px',
            height: '30px',
        });
        expect(table.rows[1].cells[1].format).toEqual({ useBorderBox: true, height: '30px' });
    });

    it('removes explicit cell sizes of changed dimensions without table sizes', () => {
        table.widths = [0, 0];
        table.rows.forEach(row => (row.height = 0));

        resetTableCellSizes(table, true, true);

        getCells().forEach(cell => expect(cell.format).toEqual({ useBorderBox: true }));
    });
});
