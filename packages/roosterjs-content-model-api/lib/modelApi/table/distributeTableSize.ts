import { getSelectedTableRowsAndColumns } from './getSelectedTableRowsAndColumns';
import { resetTableCellSizes } from './resetTableCellSizes';
import { mutateBlock } from 'roosterjs-content-model-dom';
import type {
    ReadonlyContentModelTable,
    TableDistributeOperation,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Give the selected table columns equal widths, or the selected table rows equal heights.
 * Columns: the new width is the total rendered width of the selected columns divided by their count,
 * so the table width and the widths of unselected columns don't change.
 * Rows: the new height is the total rendered height of the selected rows divided by their count.
 * It is applied as a minimum height, so a row whose content needs more room still grows and content is never clipped.
 * If the selection covers only one column or row (including a caret in a cell), all columns or rows of the table are distributed.
 * Merged cells include all the columns or rows they cover.
 * @param table The table to update
 * @param operation Whether to distribute columns or rows
 * @returns Whether table sizes were updated
 */
export function distributeTableSize(
    table: ReadonlyContentModelTable,
    operation: TableDistributeOperation
): boolean {
    const isWidth = operation == 'distributeColumns';
    const count = isWidth ? table.widths.length : table.rows.length;
    const selection = getSelectedTableRowsAndColumns(table);
    let indexes = isWidth ? selection.columns : selection.rows;

    if (indexes.length == 0) {
        return false;
    }

    if (indexes.length == 1) {
        indexes = Array.from({ length: count }, (_, i) => i);
    }

    if (indexes.length < 2) {
        return false;
    }

    const sizes = indexes.map(index => (isWidth ? table.widths[index] : table.rows[index].height));
    const total = sizes.reduce((sum, size) => sum + (size > 0 ? size : 0), 0);

    if (total <= 0) {
        return false;
    }

    const newSize = total / indexes.length;
    const mutableTable = mutateBlock(table);

    for (const index of indexes) {
        if (isWidth) {
            mutableTable.widths[index] = newSize;
        } else {
            mutableTable.rows[index].height = newSize;
        }
    }

    resetTableCellSizes(mutableTable, isWidth, !isWidth);

    return true;
}
