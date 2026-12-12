import { clearSelectedCells } from './clearSelectedCells';
import { copyPreviousCellSegmentFormat } from './copyPreviousCellSegmentFormat';
import {
    applyTableFormat,
    clearTableCellTextFormat,
    createTableCell,
    getSelectedCells,
    getTableMetadata,
} from 'roosterjs-content-model-dom';
import type {
    ShallowMutableContentModelTable,
    TableVerticalInsertOperation,
} from 'roosterjs-content-model-types';

/**
 * Insert a row to the table
 * Move total-row text styles to the new trailing row while preserving custom cell shades.
 * @param table The table model where the row is to be inserted
 * @param operation The operation to be performed
 */
export function insertTableRow(
    table: ShallowMutableContentModelTable,
    operation: TableVerticalInsertOperation
) {
    const sel = getSelectedCells(table);
    const insertAbove = operation == 'insertAbove';

    if (sel) {
        const metadata = getTableMetadata(table);

        if (metadata?.hasTotalRow) {
            clearTableCellTextFormat(table.rows, 'TotalRow', metadata.totalRowCustomStyles);
        }

        clearSelectedCells(table, sel);

        for (let i = sel.firstRow; i <= sel.lastRow; i++) {
            const sourceRow = table.rows[insertAbove ? sel.firstRow : sel.lastRow];

            table.rows.splice(insertAbove ? sel.firstRow : sel.lastRow + 1, 0, {
                ...(sourceRow.group ? { group: sourceRow.group } : {}),
                format: { ...sourceRow.format },
                cells: sourceRow.cells.map(cell => {
                    const newCell = createTableCell(
                        cell.spanLeft,
                        false, //spanAbove
                        cell.isHeader,
                        cell.format,
                        cell.dataset
                    );
                    copyPreviousCellSegmentFormat(cell, newCell);
                    newCell.isSelected = true;
                    return newCell;
                }),
                height: sourceRow.height,
            });
        }

        if (metadata?.hasTotalRow) {
            applyTableFormat(table, undefined /* newFormat */, true /* keepCellShade */);
        }
    }
}
