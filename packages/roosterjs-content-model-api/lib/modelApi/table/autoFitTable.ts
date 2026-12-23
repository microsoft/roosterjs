import { MIN_ALLOWED_TABLE_CELL_WIDTH, mutateBlock } from 'roosterjs-content-model-dom';
import { resetTableCellSizes } from './resetTableCellSizes';
import type {
    ShallowMutableContentModelTable,
    TableAutoFitOperation,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Size a table and its columns from the rendered column widths in table.widths.
 * AutoFit Contents removes the table width and layout and all column and cell widths, so columns fit their content.
 * AutoFit Window makes the table 100% wide with fixed layout and gives each cell its current share of the table width
 * as a percentage, so columns keep their proportions when the container is resized.
 * Fixed Column Width keeps the current column widths in pixels, at least the minimum cell width,
 * with fixed layout and a table width that matches them.
 * AutoFit Contents and AutoFit Window also clear row and cell heights, which would keep rows tall after columns widen.
 * Minimum and maximum widths of the table and its cells are removed since they would limit these sizes.
 * Other formats, such as word break, are kept, and no AutoFit mode is stored.
 * @param table The table to update
 * @param operation The AutoFit operation to apply
 */
export function autoFitTable(
    table: ShallowMutableContentModelTable,
    operation: TableAutoFitOperation
) {
    const format = table.format;
    const isFixed = operation == 'fixedColumnWidth';
    const percentPositions =
        operation == 'autoFitWindow' ? getPercentPositions(table.widths) : undefined;

    delete format.minWidth;
    delete format.maxWidth;

    if (isFixed) {
        table.widths = table.widths.map(width =>
            width > 0 ? Math.max(width, MIN_ALLOWED_TABLE_CELL_WIDTH) : 0
        );

        const totalWidth = getTotalWidth(table.widths);

        format.tableLayout = 'fixed';

        if (totalWidth > 0) {
            format.width = roundToHundredths(totalWidth) + 'px';
        }
    } else {
        // Table sizes are rendered as cell sizes, so clear them to let the browser size columns and rows
        table.widths = table.widths.map(() => 0);
        table.rows.forEach(row => (row.height = 0));

        if (operation == 'autoFitWindow') {
            format.width = '100%';
            format.tableLayout = 'fixed';
        } else {
            delete format.width;
            delete format.tableLayout;
        }
    }

    resetTableCellSizes(table, true /*isWidthChanged*/, !isFixed /*isHeightChanged*/);

    for (const row of table.rows) {
        for (const [column, cell] of row.cells.entries()) {
            const cellFormat = mutateBlock(cell).format;

            delete cellFormat.minWidth;
            delete cellFormat.maxWidth;

            if (percentPositions && !cell.spanLeft) {
                let nextColumn = column + 1;

                while (row.cells[nextColumn]?.spanLeft) {
                    nextColumn++;
                }

                if (nextColumn < percentPositions.length) {
                    cellFormat.width =
                        roundToHundredths(percentPositions[nextColumn] - percentPositions[column]) +
                        '%';
                }
            }
        }
    }
}

// Rounded percentages of the table width where each column starts, ending with 100.
// Cells take the difference between the positions they span, so the cells of a row add up to 100%.
function getPercentPositions(widths: number[]): number[] | undefined {
    const totalWidth = getTotalWidth(widths);

    if (totalWidth <= 0) {
        return undefined;
    }

    let position = 0;

    return [0].concat(
        widths.map(width => {
            position += Math.max(width, 0);

            return roundToHundredths((position / totalWidth) * 100);
        })
    );
}

function getTotalWidth(widths: number[]) {
    return widths.reduce((sum, width) => sum + Math.max(width, 0), 0);
}

function roundToHundredths(value: number) {
    return Math.round(value * 100) / 100;
}
