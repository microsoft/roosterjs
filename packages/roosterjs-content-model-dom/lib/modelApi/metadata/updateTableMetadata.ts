import { getMetadata, updateMetadata } from './updateMetadata';
import { TableBorderFormat } from '../../constants/TableBorderFormat';
import {
    createBooleanDefinition,
    createNumberDefinition,
    createObjectDefinition,
    createStringDefinition,
} from './definitionCreators';
import type {
    ReadonlyContentModelTable,
    ShallowMutableContentModelTable,
    TableMetadataFormat,
    TableSpecialCellMetadataFormat,
} from 'roosterjs-content-model-types';

const NullStringDefinition = createStringDefinition(
    false /** isOptional */,
    undefined /** value */,
    true /** allowNull */
);

const OptionalStringDefinition = createStringDefinition(true /** isOptional */);
const OptionalBooleanDefinition = createBooleanDefinition(true /** isOptional */);

const BooleanDefinition = createBooleanDefinition(false /** isOptional */);

const TableSpecialCellFormatDefinition = createObjectDefinition<
    Required<TableSpecialCellMetadataFormat>
>(
    {
        fontWeight: OptionalStringDefinition,
        italic: OptionalBooleanDefinition,
        borderTopColor: OptionalStringDefinition,
        borderRightColor: OptionalStringDefinition,
        borderBottomColor: OptionalStringDefinition,
        borderLeftColor: OptionalStringDefinition,
        textAlign: OptionalStringDefinition,
        backgroundColor: OptionalStringDefinition,
    },
    true /* isOptional */,
    true /** allowNull */
);

const TableFormatDefinition = createObjectDefinition<Required<TableMetadataFormat>>(
    {
        topBorderColor: NullStringDefinition,
        bottomBorderColor: NullStringDefinition,
        verticalBorderColor: NullStringDefinition,
        hasHeaderRow: BooleanDefinition,
        headerRowColor: NullStringDefinition,
        headerRowCustomStyles: TableSpecialCellFormatDefinition,
        hasFirstColumn: BooleanDefinition,
        firstColumnCustomStyles: TableSpecialCellFormatDefinition,
        hasTotalRow: OptionalBooleanDefinition,
        totalRowColor: createStringDefinition(
            true /* isOptional */,
            undefined,
            true /* allowNull */
        ),
        totalRowCustomStyles: TableSpecialCellFormatDefinition,
        hasLastColumn: OptionalBooleanDefinition,
        lastColumnCustomStyles: TableSpecialCellFormatDefinition,
        hasBandedColumns: BooleanDefinition,
        hasBandedRows: BooleanDefinition,
        bgColorEven: NullStringDefinition,
        bgColorOdd: NullStringDefinition,
        tableBorderFormat: createNumberDefinition(
            false /** isOptional */,
            undefined /* value */,
            TableBorderFormat.Min /* first table border format */,
            TableBorderFormat.Max /* last table border format */
        ),
        verticalAlign: NullStringDefinition,
    },
    false /* isOptional */,
    true /** allowNull */
);

/**
 * Get table metadata
 * @param table The table Content Model
 */
export function getTableMetadata(table: ReadonlyContentModelTable): TableMetadataFormat | null {
    return getMetadata(table, TableFormatDefinition);
}

/**
 * Update table metadata with a callback
 * @param table The table Content Model
 * @param callback The callback function used for updating metadata
 */
export function updateTableMetadata(
    table: ShallowMutableContentModelTable,
    callback?: (format: TableMetadataFormat | null) => TableMetadataFormat | null
): TableMetadataFormat | null {
    return updateMetadata(table, callback, TableFormatDefinition);
}
