import type { ContentModelBlockFormat } from './ContentModelBlockFormat';
import type { SizeFormat } from './formatParts/SizeFormat';

/**
 * Formatting authored on a table row. Height is a CSS minimum, distinct from
 * the measured border-box height used for table editing.
 */
export type ContentModelTableRowFormat = ContentModelBlockFormat & Pick<SizeFormat, 'height'>;
