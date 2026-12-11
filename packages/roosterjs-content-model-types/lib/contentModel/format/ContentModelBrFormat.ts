import type { ContentModelSegmentFormat } from './ContentModelSegmentFormat';

/**
 * Format of a line break. Clearing belongs to the break, not surrounding text.
 */
export type ContentModelBrFormat = ContentModelSegmentFormat & {
    /**
     * CSS clear value controlling which floats the next line must clear.
     */
    clear?: string;
};
