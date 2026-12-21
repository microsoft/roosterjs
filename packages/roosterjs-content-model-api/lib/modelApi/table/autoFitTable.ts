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
    const totalWidth = table.widths.reduce((sum, width) => sum + width, 0);
    const fitContents = operation == 'autoFitContents';
    const fitWindow = operation == 'autoFitWindow';

    table.format.tableLayout = fitContents ? 'auto' : 'fixed';
    table.format.width = fitContents ? 'auto' : fitWindow ? '100%' : totalWidth + 'px';
    delete table.format.minWidth;
    delete table.format.maxWidth;

    if (fitContents) {
        table.format.maxWidth = '100%';
    }

    resetTableCellSizes(table, true /*isWidthChanged*/, false /*isHeightChanged*/);

    for (const row of table.rows) {
        for (const cell of row.cells) {
            const format = mutateBlock(cell).format;

            if (fitContents) {
                format.width = 'auto';
            }
            delete format.minWidth;
            delete format.maxWidth;
            format.wordBreak = 'normal';
            format.overflowWrap = 'normal';
        }
    }
}
