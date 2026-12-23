import { hasSelectionInBlockGroup } from '../selection/hasSelectionInBlockGroup';
import { mutateBlock } from '../common/mutate';
import type {
    ShallowMutableContentModelTableCell,
    ShallowMutableContentModelTableRow,
    TableSpecialCellMetadataFormat,
} from 'roosterjs-content-model-types';

/**
 * Cells whose matching text styles should be cleared.
 * TotalRow targets the last row. SelectedCells includes cells containing selected content or the caret.
 */
export type TableCellTextFormatOption =
    | 'TotalRow'
    | 'LastColumn'
    | 'HeaderRow'
    | 'FirstColumn'
    | 'SelectedCells';

/**
 * Clear matching text styles from a special table row, column, or selected cells.
 * @param rows The rows of the table
 * @param option The row, column, or selected cells whose text styles should be cleared.
 * SelectedCells includes cells containing selected content or the caret.
 * @param customStyles The styles to match. Null or undefined matches the default bold font weight.
 */
export function clearTableCellTextFormat(
    rows: ShallowMutableContentModelTableRow[],
    option: TableCellTextFormatOption,
    customStyles: TableSpecialCellMetadataFormat | null | undefined
) {
    if (option == 'SelectedCells') {
        for (const row of rows) {
            for (const cell of row.cells) {
                if (hasSelectionInBlockGroup(cell)) {
                    clearCellTextFormat(mutateBlock(cell), customStyles);
                }
            }
        }
    } else if (option == 'FirstColumn' || option == 'LastColumn') {
        for (const row of rows) {
            const cell = row.cells[option == 'LastColumn' ? row.cells.length - 1 : 0];

            if (cell) {
                clearCellTextFormat(mutateBlock(cell), customStyles);
            }
        }
    } else {
        for (const cell of rows[option == 'TotalRow' ? rows.length - 1 : 0]?.cells ?? []) {
            clearCellTextFormat(mutateBlock(cell), customStyles);
        }
    }
}

function clearCellTextFormat(
    cell: ShallowMutableContentModelTableCell,
    customStyles: TableSpecialCellMetadataFormat | null | undefined
) {
    const fontWeight = customStyles?.fontWeight ?? 'bold';

    clearStyleIfMatch(cell.format, 'fontWeight', fontWeight);
    clearStyleIfMatch(cell.format, 'textAlign', customStyles?.textAlign);

    for (const block of cell.blocks) {
        if (block.blockType == 'Paragraph') {
            const paragraph = mutateBlock(block);

            for (const segment of paragraph.segments) {
                clearStyleIfMatch(segment.format, 'fontWeight', fontWeight);
                clearStyleIfMatch(segment.format, 'italic', customStyles?.italic);
            }
            clearStyleIfMatch(paragraph.format, 'textAlign', customStyles?.textAlign);
        }
    }
}

function clearStyleIfMatch<T, K extends keyof T>(format: T, key: K, value: T[K] | undefined) {
    if (value !== undefined && format[key] === value) {
        delete format[key];
    }
}
