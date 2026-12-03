import { BorderKeys } from '../../formatHandlers/utils/borderKeys';
import { combineBorderValue, extractBorderValues } from '../../domUtils/style/borderValues';
import { mutateBlock } from '../common/mutate';
import { setTableCellBackgroundColor } from './setTableCellBackgroundColor';
import { TableBorderFormat } from '../../constants/TableBorderFormat';
import { updateTableCellMetadata } from '../metadata/updateTableCellMetadata';
import { updateTableMetadata } from '../metadata/updateTableMetadata';
import type {
    BorderFormat,
    ReadonlyContentModelTable,
    ShallowMutableContentModelTableCell,
    ShallowMutableContentModelTableRow,
    TableMetadataFormat,
    TableSpecialCellMetadataFormat,
} from 'roosterjs-content-model-types';

const DEFAULT_FORMAT: TableMetadataFormat = {
    topBorderColor: '#ABABAB',
    bottomBorderColor: '#ABABAB',
    verticalBorderColor: '#ABABAB',
    hasHeaderRow: false,
    hasFirstColumn: false,
    hasBandedRows: false,
    hasBandedColumns: false,
    bgColorEven: null,
    bgColorOdd: '#ABABAB20',
    headerRowColor: '#ABABAB',
    tableBorderFormat: TableBorderFormat.Default,
    verticalAlign: null,
};

type MetaOverrides = {
    bgColorOverrides: boolean[][];
    vAlignOverrides: boolean[][];
    borderOverrides: boolean[][];
};

type TableStyleCleanup = {
    flag: 'hasFirstColumn' | 'hasHeaderRow' | 'hasLastColumn' | 'hasTotalRow';
    styles:
        | 'firstColumnCustomStyles'
        | 'headerRowCustomStyles'
        | 'lastColumnCustomStyles'
        | 'totalRowCustomStyles';
    clearFormat: (
        rows: ShallowMutableContentModelTableRow[],
        customStyles: TableSpecialCellMetadataFormat | null | undefined,
        trailing: boolean
    ) => void;
    trailing: boolean;
};

const TableStyleCleanups: TableStyleCleanup[] = [
    {
        flag: 'hasFirstColumn',
        styles: 'firstColumnCustomStyles',
        clearFormat: clearColumnTextFormat,
        trailing: false,
    },
    {
        flag: 'hasHeaderRow',
        styles: 'headerRowCustomStyles',
        clearFormat: clearRowTextFormat,
        trailing: false,
    },
    {
        flag: 'hasLastColumn',
        styles: 'lastColumnCustomStyles',
        clearFormat: clearColumnTextFormat,
        trailing: true,
    },
    {
        flag: 'hasTotalRow',
        styles: 'totalRowCustomStyles',
        clearFormat: clearRowTextFormat,
        trailing: true,
    },
];

/**
 * Apply table format from table metadata and the passed in new format
 * @param table The table to apply format to
 * @param newFormat @optional New format to apply. When passed, this value will be merged into existing metadata format and default format
 * @param keepCellShade @optional When pass true, table cells with customized shade color will not be overwritten. @default false
 */
export function applyTableFormat(
    table: ReadonlyContentModelTable,
    newFormat?: TableMetadataFormat,
    keepCellShade?: boolean
) {
    const mutableTable = mutateBlock(table);
    const { rows } = mutableTable;

    updateTableMetadata(mutableTable, format => {
        const effectiveMetadata: TableMetadataFormat = {
            ...DEFAULT_FORMAT,
            ...format,
            ...newFormat,
        };

        const metaOverrides: MetaOverrides = updateOverrides(rows, !keepCellShade);

        formatCells(rows, effectiveMetadata, metaOverrides);

        for (const { flag, styles, clearFormat, trailing } of TableStyleCleanups) {
            if (format?.[flag] && (!effectiveMetadata[flag] || newFormat?.[styles] !== undefined)) {
                clearFormat(rows, format[styles], trailing);
            }
        }

        setFirstColumnFormatBorders(rows, effectiveMetadata);
        setLastColumnFormatBorders(rows, effectiveMetadata);
        setHeaderRowFormat(rows, effectiveMetadata, metaOverrides);
        setTotalRowFormat(rows, effectiveMetadata, metaOverrides);

        return effectiveMetadata;
    });
}

function clearColumnTextFormat(
    rows: ShallowMutableContentModelTableRow[],
    customStyles: TableSpecialCellMetadataFormat | null | undefined,
    lastColumn: boolean = false
) {
    const fontWeight = customStyles?.fontWeight ?? 'bold';

    getEdgeCells(rows, 'column', lastColumn).forEach(({ rowIndex, cellIndex }) => {
        const cell = mutateBlock(rows[rowIndex].cells[cellIndex]);

        if (cell) {
            clearStyleIfMatch(cell.format, 'fontWeight', fontWeight);
            clearStyleIfMatch(cell.format, 'textAlign', customStyles?.textAlign);

            for (const block of cell.blocks) {
                if (block.blockType == 'Paragraph') {
                    const mutateParagraph = mutateBlock(block);
                    for (const cellSegment of mutateParagraph.segments) {
                        clearStyleIfMatch(cellSegment.format, 'fontWeight', fontWeight);
                        clearStyleIfMatch(cellSegment.format, 'italic', customStyles?.italic);
                    }
                    clearStyleIfMatch(block.format, 'textAlign', customStyles?.textAlign);
                }
            }
        }
    });
}

function clearRowTextFormat(
    rows: ShallowMutableContentModelTableRow[],
    customStyles: TableSpecialCellMetadataFormat | null | undefined,
    totalRow: boolean = false
) {
    const fontWeight = customStyles?.fontWeight ?? 'bold';

    getEdgeCells(rows, 'row', totalRow).forEach(({ rowIndex, cellIndex }) => {
        const cell = mutateBlock(rows[rowIndex].cells[cellIndex]);

        clearStyleIfMatch(cell.format, 'fontWeight', fontWeight);
        clearStyleIfMatch(cell.format, 'textAlign', customStyles?.textAlign);

        for (const block of cell.blocks) {
            if (block.blockType == 'Paragraph') {
                const mutateParagraph = mutateBlock(block);
                for (const cellSegment of mutateParagraph.segments) {
                    clearStyleIfMatch(cellSegment.format, 'fontWeight', fontWeight);
                    clearStyleIfMatch(cellSegment.format, 'italic', customStyles?.italic);
                }
                clearStyleIfMatch(block.format, 'textAlign', customStyles?.textAlign);
            }
        }
    });
}

function getEdgeCells(
    rows: ShallowMutableContentModelTableRow[],
    edge: 'row' | 'column',
    trailing: boolean
): { rowIndex: number; cellIndex: number }[] {
    const result: { rowIndex: number; cellIndex: number }[] = [];
    const addCell = (rowIndex: number, cellIndex: number) => {
        result.push({ rowIndex, cellIndex });

        if (trailing) {
            const originalRow = rowIndex;
            const originalCell = cellIndex;
            let cell = rows[rowIndex].cells[cellIndex];

            // Trailing edges can contain placeholders whose visible cell starts earlier.
            while ((cell.spanLeft && cellIndex > 0) || (cell.spanAbove && rowIndex > 0)) {
                if (cell.spanLeft && cellIndex > 0) {
                    cellIndex--;
                } else {
                    rowIndex--;
                }
                cell = rows[rowIndex].cells[cellIndex];
            }

            if (rowIndex != originalRow || cellIndex != originalCell) {
                result.push({ rowIndex, cellIndex });
            }
        }
    };

    if (edge == 'column') {
        rows.forEach((row, rowIndex) => {
            if (row.cells.length > 0) {
                addCell(rowIndex, trailing ? row.cells.length - 1 : 0);
            }
        });
    } else {
        const rowIndex = trailing ? rows.length - 1 : 0;
        rows[rowIndex]?.cells.forEach((_, cellIndex) => addCell(rowIndex, cellIndex));
    }

    return result;
}

function updateOverrides(
    rows: ShallowMutableContentModelTableRow[],
    removeCellShade: boolean
): MetaOverrides {
    const overrides: MetaOverrides = {
        bgColorOverrides: [],
        vAlignOverrides: [],
        borderOverrides: [],
    };

    rows.forEach(row => {
        const bgColorOverrides: boolean[] = [];
        const vAlignOverrides: boolean[] = [];
        const borderOverrides: boolean[] = [];

        overrides.bgColorOverrides.push(bgColorOverrides);
        overrides.vAlignOverrides.push(vAlignOverrides);
        overrides.borderOverrides.push(borderOverrides);

        row.cells.forEach(cell => {
            updateTableCellMetadata(mutateBlock(cell), metadata => {
                if (metadata && removeCellShade) {
                    bgColorOverrides.push(false);
                    delete metadata.bgColorOverride;
                } else {
                    bgColorOverrides.push(!!metadata?.bgColorOverride);
                }
                vAlignOverrides.push(!!metadata?.vAlignOverride);
                borderOverrides.push(!!metadata?.borderOverride);

                return metadata;
            });
        });
    });

    return overrides;
}

type ShouldUseTransparentBorder = (indexProp: {
    firstRow: boolean;
    lastRow: boolean;
    firstColumn: boolean;
    lastColumn: boolean;
}) => [boolean, boolean, boolean, boolean];

const BorderFormatters: Record<number, ShouldUseTransparentBorder | undefined> = {
    [TableBorderFormat.Default]: _ => [false, false, false, false],
    [TableBorderFormat.ListWithSideBorders]: ({ lastColumn, firstColumn }) => [
        false,
        !lastColumn,
        false,
        !firstColumn,
    ],
    [TableBorderFormat.FirstColumnHeaderExternal]: ({
        firstColumn,
        firstRow,
        lastColumn,
        lastRow,
    }) => [
        !firstRow,
        (!lastColumn && !firstColumn) || (firstColumn && firstRow),
        !lastRow && !firstRow,
        !firstColumn,
    ],
    [TableBorderFormat.NoHeaderBorders]: ({ firstRow, firstColumn, lastColumn }) => [
        firstRow,
        firstRow || lastColumn,
        false,
        firstRow || firstColumn,
    ],
    [TableBorderFormat.NoSideBorders]: ({ firstColumn, lastColumn }) => [
        false,
        lastColumn,
        false,
        firstColumn,
    ],
    [TableBorderFormat.EspecialType1]: ({ firstRow, firstColumn }) => [
        firstColumn && !firstRow,
        firstRow,
        firstColumn && !firstRow,
        firstRow && !firstColumn,
    ],
    [TableBorderFormat.EspecialType2]: ({ firstRow, firstColumn }) => [
        !firstRow,
        firstRow || !firstColumn,
        !firstRow,
        !firstColumn,
    ],
    [TableBorderFormat.EspecialType3]: ({ firstColumn, firstRow }) => [
        true,
        firstRow || !firstColumn,
        !firstRow,
        true,
    ],
    [TableBorderFormat.Clear]: () => [true, true, true, true],
};

/*
 * Apply vertical align, borders, and background color to all cells in the table
 */
function formatCells(
    rows: ShallowMutableContentModelTableRow[],
    format: TableMetadataFormat,
    metaOverrides: MetaOverrides
) {
    const {
        hasBandedRows,
        hasBandedColumns,
        bgColorOdd,
        bgColorEven,
        hasFirstColumn,
        hasHeaderRow,
    } = format;

    rows.forEach((row, rowIndex) => {
        row.cells.forEach((readonlyCell, colIndex) => {
            const cell = mutateBlock(readonlyCell);

            // Format Borders
            if (
                !metaOverrides.borderOverrides[rowIndex][colIndex] &&
                typeof format.tableBorderFormat == 'number'
            ) {
                const transparentBorderMatrix = BorderFormatters[format.tableBorderFormat]?.({
                    firstRow: rowIndex === 0,
                    lastRow: rowIndex === rows.length - 1,
                    firstColumn: colIndex === 0,
                    lastColumn: colIndex === row.cells.length - 1,
                });

                const formatColor = [
                    format.topBorderColor,
                    format.verticalBorderColor,
                    format.bottomBorderColor,
                    format.verticalBorderColor,
                ];

                transparentBorderMatrix?.forEach((alwaysUseTransparent, i) => {
                    const borderColor = (!alwaysUseTransparent && formatColor[i]) || '';

                    cell.format[BorderKeys[i]] = combineBorderValue({
                        style: getBorderStyleFromColor(borderColor),
                        width: '1px',
                        color: borderColor,
                    });
                });
            }

            // Format Background Color
            if (!metaOverrides.bgColorOverrides[rowIndex][colIndex]) {
                const bandedColumnMod = hasFirstColumn ? 0 : 1;
                const bandedRowMod = hasHeaderRow ? 0 : 1;
                const color =
                    hasBandedRows || hasBandedColumns
                        ? (hasBandedColumns && colIndex % 2 != bandedColumnMod) ||
                          (hasBandedRows && rowIndex % 2 != bandedRowMod)
                            ? bgColorOdd
                            : bgColorEven
                        : bgColorEven; /* bgColorEven is the default color */

                setTableCellBackgroundColor(
                    cell,
                    color,
                    false /*isColorOverride*/,
                    true /*applyToSegments*/
                );
            }

            // Format Vertical Align
            if (format.verticalAlign && !metaOverrides.vAlignOverrides[rowIndex][colIndex]) {
                cell.format.verticalAlign = format.verticalAlign;
            }

            // Format Header
            cell.isHeader = false;
        });
    });
}

/**
 * Set the first or last column format borders for the table as well as header property
 * @param rows The rows of the table
 * @param format The table metadata format
 */
export function setFirstColumnFormatBorders(
    rows: ShallowMutableContentModelTableRow[],
    format: Partial<TableMetadataFormat>
) {
    setColumnFormat(
        rows,
        format,
        format.hasFirstColumn,
        format.firstColumnCustomStyles,
        false /* lastColumn */
    );
}

/**
 * Set the last column format borders for the table as well as header property
 * @param rows The rows of the table
 * @param format The table metadata format
 */
export function setLastColumnFormatBorders(
    rows: ShallowMutableContentModelTableRow[],
    format: Partial<TableMetadataFormat>
) {
    if (format.hasLastColumn) {
        setColumnFormat(rows, format, true, format.lastColumnCustomStyles, true);
    }
}

function setColumnFormat(
    rows: ShallowMutableContentModelTableRow[],
    format: Partial<TableMetadataFormat>,
    hasColumn: boolean | undefined,
    columnStyles: TableSpecialCellMetadataFormat | null | undefined,
    lastColumn: boolean
) {
    const customStyles = hasColumn ? columnStyles : undefined;
    const targetCells = new Set(
        getEdgeCells(rows, 'column', lastColumn).map(
            ({ rowIndex, cellIndex }) => rows[rowIndex].cells[cellIndex]
        )
    );

    rows.forEach((row, rowIndex) => {
        row.cells.forEach(readonlyCell => {
            const cell = mutateBlock(readonlyCell);

            if (targetCells.has(readonlyCell)) {
                if (rowIndex == 0) {
                    cell.isHeader = !!format.hasHeaderRow;
                }

                if (hasColumn && customStyles) {
                    setSpecialCellFormat(cell, customStyles);
                    if (customStyles.backgroundColor) {
                        setTableCellBackgroundColor(
                            cell,
                            customStyles.backgroundColor,
                            false /*isColorOverride*/,
                            true /*applyToSegments*/
                        );
                    }
                }

                setSpecialCellTextFormat(cell, customStyles, !!hasColumn);
            }
        });
    });
}

function setSpecialCellFormat(
    cell: ShallowMutableContentModelTableCell,
    customStyles: TableSpecialCellMetadataFormat
) {
    setStyleIfDefined(cell.format, 'textAlign', customStyles.textAlign);
    setBorderColorIfExists(cell.format, 'borderTop', customStyles.borderTopColor);
    setBorderColorIfExists(cell.format, 'borderRight', customStyles.borderRightColor);
    setBorderColorIfExists(cell.format, 'borderBottom', customStyles.borderBottomColor);
    setBorderColorIfExists(cell.format, 'borderLeft', customStyles.borderLeftColor);
}

function setSpecialCellTextFormat(
    cell: ShallowMutableContentModelTableCell,
    customStyles: TableSpecialCellMetadataFormat | null | undefined,
    enabled: boolean
) {
    for (const block of cell.blocks) {
        if (block.blockType == 'Paragraph') {
            const paragraph = mutateBlock(block);

            for (const segment of paragraph.segments) {
                if (enabled) {
                    segment.format.fontWeight = customStyles?.fontWeight ?? 'bold';
                    cell.format.fontWeight = customStyles?.fontWeight ?? 'bold';

                    if (customStyles?.italic) {
                        segment.format.italic = true;
                    } else if (customStyles?.italic === false) {
                        delete segment.format.italic;
                    }
                } else if (
                    segment.format.fontWeight == 'bold' &&
                    cell.format.fontWeight == 'bold'
                ) {
                    delete segment.format.fontWeight;
                    delete cell.format.fontWeight;
                }
            }
        }
    }
}

function setBorderColorIfExists(format: BorderFormat, key: keyof BorderFormat, value?: string) {
    if (value !== undefined) {
        setBorderColor(format, key, value);
    }
}

function setStyleIfDefined<T, K extends keyof T>(format: T, key: K, value: T[K] | undefined) {
    if (value !== undefined) {
        format[key] = value;
    }
}

function clearStyleIfMatch<T, K extends keyof T>(format: T, key: K, value: T[K] | undefined) {
    if (value !== undefined && format[key] === value) {
        delete format[key];
    }
}

function setHeaderRowFormat(
    rows: ShallowMutableContentModelTableRow[],
    format: TableMetadataFormat,
    metaOverrides: MetaOverrides
) {
    if (format.hasHeaderRow) {
        setRowFormat(
            rows,
            format.headerRowCustomStyles,
            format.headerRowColor,
            metaOverrides,
            false
        );
    }
}

function setTotalRowFormat(
    rows: ShallowMutableContentModelTableRow[],
    format: TableMetadataFormat,
    metaOverrides: MetaOverrides
) {
    if (format.hasTotalRow) {
        setRowFormat(rows, format.totalRowCustomStyles, format.totalRowColor, metaOverrides, true);
    }
}

function setRowFormat(
    rows: ShallowMutableContentModelTableRow[],
    customStyles: TableSpecialCellMetadataFormat | null | undefined,
    color: string | null | undefined,
    metaOverrides: MetaOverrides,
    totalRow: boolean
) {
    const rowColor = customStyles?.backgroundColor ?? color;

    getEdgeCells(rows, 'row', totalRow).forEach(({ rowIndex, cellIndex }) => {
        const cell = mutateBlock(rows[rowIndex].cells[cellIndex]);
        const fontWeight = customStyles?.fontWeight ?? 'bold';

        cell.isHeader = true;
        cell.format.fontWeight = fontWeight;

        if (rowColor) {
            if (!metaOverrides.bgColorOverrides[rowIndex][cellIndex]) {
                setTableCellBackgroundColor(
                    cell,
                    rowColor,
                    false /*isColorOverride*/,
                    true /*applyToSegments*/
                );
            }
        }

        const defaultBorderColor = rowColor || undefined;
        setSpecialCellFormat(cell, {
            ...customStyles,
            borderTopColor: customStyles?.borderTopColor ?? defaultBorderColor,
            borderRightColor: customStyles?.borderRightColor ?? defaultBorderColor,
            borderLeftColor: customStyles?.borderLeftColor ?? defaultBorderColor,
        });
        setSpecialCellTextFormat(cell, customStyles, true);
    });
}

/**
 * @param format The cell format to set the border color
 * @param key The border key to set the color
 * @param value The color to set. If not given, it removes the color and sets the style to transparent
 */
function setBorderColor(format: BorderFormat, key: keyof BorderFormat, value?: string) {
    const border = extractBorderValues(format[key]);
    border.color = value || '';
    border.style = getBorderStyleFromColor(border.color);
    format[key] = combineBorderValue(border);
}

function getBorderStyleFromColor(color?: string): string {
    return !color || color == 'transparent' ? 'none' : 'solid';
}
