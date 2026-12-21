import { resetTableCellSizes } from './resetTableCellSizes';
import { mutateBlock } from 'roosterjs-content-model-dom';
import type { ShallowMutableContentModelTable } from 'roosterjs-content-model-types';

/**
 * @internal
 * Change table sizing using the current rendered column measurements.
 */
export function autoFitTable(
    table: ShallowMutableContentModelTable,
    operation: 'autoFitContents' | 'autoFitWindow' | 'fixedColumnWidth'
) {
    const mode =
        operation == 'autoFitContents'
            ? 'contents'
            : operation == 'autoFitWindow'
            ? 'window'
            : 'fixed';

    table.format.tableAutoFit = mode;
    table.format.tableLayout = mode == 'contents' ? 'auto' : 'fixed';
    table.format.width =
        mode == 'contents'
            ? 'auto'
            : mode == 'window'
            ? '100%'
            : table.widths.reduce((sum, width) => sum + width, 0) + 'px';
    delete table.format.minWidth;
    delete table.format.maxWidth;

    if (mode == 'contents') {
        table.format.maxWidth = '100%';
    }

    resetTableCellSizes(table, true /*isWidthChanged*/, false /*isHeightChanged*/);

    for (const row of table.rows) {
        for (const cell of row.cells) {
            const format = mutateBlock(cell).format;

            delete format.minWidth;
            delete format.maxWidth;
            format.wordBreak = 'normal';
            format.overflowWrap = 'normal';
        }
    }
}
