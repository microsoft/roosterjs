import { hasSelectionInBlockGroup } from 'roosterjs-content-model-dom';
import type { ReadonlyContentModelTable } from 'roosterjs-content-model-types';

/**
 * @internal
 * Indexes of the table rows and columns covered by the selection
 */
export interface SelectedRowsAndColumns {
    /**
     * Sorted, unique indexes of the selected rows
     */
    rows: number[];

    /**
     * Sorted, unique indexes of the selected columns
     */
    columns: number[];
}

/**
 * @internal
 * Get the rows and columns covered by the selected cells of a table, including a cell with a caret.
 * Merged cells include all the rows and columns they cover.
 * @param table The table to check
 * @returns The selected row and column indexes. Both are empty when the table has no selection.
 */
export function getSelectedTableRowsAndColumns(
    table: ReadonlyContentModelTable
): SelectedRowsAndColumns {
    const rows = new Set<number>();
    const columns = new Set<number>();

    for (const [rowIndex, row] of table.rows.entries()) {
        for (const [columnIndex, cell] of row.cells.entries()) {
            if (!hasSelectionInBlockGroup(cell)) {
                continue;
            }

            let firstRow = rowIndex;
            let firstColumn = columnIndex;

            while (firstRow > 0 && table.rows[firstRow].cells[firstColumn]?.spanAbove) {
                firstRow--;
            }

            while (firstColumn > 0 && table.rows[firstRow].cells[firstColumn]?.spanLeft) {
                firstColumn--;
            }

            rows.add(firstRow);
            columns.add(firstColumn);

            for (let row = firstRow + 1; table.rows[row]?.cells[firstColumn]?.spanAbove; row++) {
                rows.add(row);
            }

            for (
                let column = firstColumn + 1;
                table.rows[firstRow].cells[column]?.spanLeft;
                column++
            ) {
                columns.add(column);
            }
        }
    }

    return {
        rows: Array.from(rows).sort((a, b) => a - b),
        columns: Array.from(columns).sort((a, b) => a - b),
    };
}
