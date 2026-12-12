import type { ContentModelBlockFormat } from './ContentModelBlockFormat';
import type { ContentModelSegmentFormat } from './ContentModelSegmentFormat';
import type { DisplayFormat } from './formatParts/DisplayFormat';
import type { SizeFormat } from './formatParts/SizeFormat';
import type { FloatFormat } from './formatParts/FloatFormat';
import type { BorderBoxFormat } from './formatParts/BorderBoxFormat';

/**
 * Type for FormatContainer
 */
export type ContentModelFormatContainerFormat = ContentModelBlockFormat &
    ContentModelSegmentFormat &
    SizeFormat &
    FloatFormat &
    BorderBoxFormat &
    DisplayFormat;
