import type { MutableMark, ReadonlyMark, ShallowMutableMark } from '../common/MutableMark';
import type { ContentModelTableRowFormat } from '../format/ContentModelTableRowFormat';
import type { ContentModelBlockWithCache } from '../common/ContentModelBlockWithCache';
import type {
    ContentModelTableCell,
    ReadonlyContentModelTableCell,
} from '../blockGroup/ContentModelTableCell';
import type {
    ContentModelWithFormat,
    ReadonlyContentModelWithFormat,
} from '../format/ContentModelWithFormat';

/**
 * Common part of Content Model of Table
 */
export interface ContentModelTableRowCommon {
    /**
     * Supplied semantic row group. Rows in one group share an immutable identity.
     * Undefined represents the ordinary body group; this is independent of TD/TH
     * cell semantics and must survive clearing presentation formatting.
     */
    group?: Readonly<{
        tagName: 'thead' | 'tbody' | 'tfoot';
        display?: string;
    }>;

    /**
     * Row border-box height in CSS pixels, measured for table editing when layout
     * is available, otherwise derived from the authored minimum.
     * Authored CSS height is retained separately in format.height.
     */
    height: number;
}

/**
 * Content Model of Table
 */
export interface ContentModelTableRow
    extends MutableMark,
        ContentModelTableRowCommon,
        ContentModelBlockWithCache<HTMLTableRowElement>,
        ContentModelWithFormat<ContentModelTableRowFormat> {
    /**
     * Cells of this table
     */
    cells: ContentModelTableCell[];
}

/**
 * Content Model of Table (Readonly)
 */
export interface ReadonlyContentModelTableRow
    extends ReadonlyMark,
        Readonly<ContentModelTableRowCommon>,
        ContentModelBlockWithCache<HTMLTableRowElement>,
        ReadonlyContentModelWithFormat<ContentModelTableRowFormat> {
    /**
     * Cells of this table
     */
    readonly cells: ReadonlyArray<ReadonlyContentModelTableCell>;
}

/**
 * Content Model of Table (Readonly)
 */
export interface ShallowMutableContentModelTableRow
    extends ShallowMutableMark,
        ContentModelTableRowCommon,
        ContentModelBlockWithCache<HTMLTableRowElement>,
        ContentModelWithFormat<ContentModelTableRowFormat> {
    /**
     * Cells of this table
     */
    cells: ReadonlyContentModelTableCell[];
}
