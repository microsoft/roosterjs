/**
 * Equal-column flow owned by one editable block group, never a paragraph or table cell.
 * DOM import conservatively defers RTL and non-horizontal owner/ancestor flows.
 */
export type SectionColumnsFormat = {
    /**
     * Supplied positive integer count, or an explicit automatic-count reset.
     */
    columnCount?: number | 'auto';

    /**
     * Supplied nonnegative physical gap, or the normal-gap reset.
     */
    columnGap?: string;
};
