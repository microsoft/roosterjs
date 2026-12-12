import { mutateBlock } from 'roosterjs-content-model-dom';
import type { ShallowMutableContentModelTable } from 'roosterjs-content-model-types';

/**
 * @internal
 * Make table cells render with the column widths and row heights of the table.
 * Cell DOM caches are cleared since they include sizes, including sizes shared with unselected and merged cells.
 * Table sizes are measured as border-box sizes, so cells use border-box and their explicit sizes are removed.
 * Otherwise an old content-box cell size would shrink once the cell uses border-box.
 * An explicit cell size of an unchanged dimension is kept when the table has no size to replace it.
 * Authored row minimums are updated when heights change, including rows covered by a rowspan.
 * @param table The table to update
 * @param isWidthChanged Whether column widths of the table are changed
 * @param isHeightChanged Whether row heights of the table are changed
 */
export function resetTableCellSizes(
    table: ShallowMutableContentModelTable,
    isWidthChanged: boolean,
    isHeightChanged: boolean
) {
    for (const row of table.rows) {
        if (isHeightChanged && row.format.height) {
            row.format.height = row.height + 'px';
            delete row.cachedElement;
        }

        for (const [column, cell] of row.cells.entries()) {
            const format = mutateBlock(cell).format;

            format.useBorderBox = true;

            if (isWidthChanged || table.widths[column] > 0) {
                delete format.width;
            }

            if (isHeightChanged || row.height > 0) {
                delete format.height;
            }
        }
    }
}
