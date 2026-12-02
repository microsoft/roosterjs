import type { TableSpecialCellMetadataFormat } from './TableSpecialCellMetadataFormat';

/**
 * Format of table that stored as metadata
 */
export type TableMetadataFormat = {
    /**
     * Top border color for each row
     */
    topBorderColor?: string | null;

    /**
     * Bottom border color for each row
     */
    bottomBorderColor?: string | null;

    /**
     * Vertical border color for each row
     */
    verticalBorderColor?: string | null;

    /**
     * Set header row
     */
    hasHeaderRow?: boolean;

    /**
     * Header row background color for even cells
     */
    headerRowColor?: string | null;

    /**
     * Custom styles for the header row cells (font weight, font style, border colors, textAlign, backgroundColor).
     * Only applied when hasHeaderRow is true.
     */
    headerRowCustomStyles?: TableSpecialCellMetadataFormat | null;

    /**
     * Set first column
     */
    hasFirstColumn?: boolean;

    /**
     * Custom styles for the first column cells (font weight, font style, border colors, textAlign, backgroundColor).
     * Only applied when hasFirstColumn is true.
     */
    firstColumnCustomStyles?: TableSpecialCellMetadataFormat | null;

    /**
     * Apply header-style formatting to the last row. Off when omitted.
     * Row styles take precedence over column styles at intersections.
     */
    hasTotalRow?: boolean;

    /**
     * Total row background color, independent of headerRowColor.
     * A backgroundColor in totalRowCustomStyles takes precedence.
     */
    totalRowColor?: string | null;

    /**
     * Custom styles for the total row, applied only when hasTotalRow is true.
     * Omitted or null uses the default row styling, not headerRowCustomStyles.
     */
    totalRowCustomStyles?: TableSpecialCellMetadataFormat | null;

    /**
     * Apply first-column-style formatting to the last column. Off when omitted.
     */
    hasLastColumn?: boolean;

    /**
     * Custom styles for the last column, applied only when hasLastColumn is true.
     * Omitted or null uses the default column styling, not firstColumnCustomStyles.
     */
    lastColumnCustomStyles?: TableSpecialCellMetadataFormat | null;

    /**
     * Set banded columns
     */
    hasBandedColumns?: boolean;

    /**
     * Set banded rows
     */
    hasBandedRows?: boolean;

    /**
     * Background color for even row or even columns
     */
    bgColorEven?: string | null;

    /**
     * Background color for odd row or odd columns
     */
    bgColorOdd?: string | null;

    /**
     * Table Borders Type. Use value of constant TableBorderFormat as value
     */
    tableBorderFormat?: number;

    /**
     * Vertical alignment for each row
     */
    verticalAlign?: 'top' | 'middle' | 'bottom' | null;
};
