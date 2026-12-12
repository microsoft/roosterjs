import type { ContentModelBlockFormat } from './ContentModelBlockFormat';
import type { BorderBoxFormat } from './formatParts/BorderBoxFormat';
import type { DisplayFormat } from './formatParts/DisplayFormat';
import type { NoShadeFormat } from './formatParts/NoShadeFormat';
import type { SizeFormat } from './formatParts/SizeFormat';
import type { TextColorFormat } from './formatParts/TextColorFormat';
import type { DividerBorderColorFormat } from './formatParts/DividerBorderColorFormat';

/**
 * The format object for a divider in Content Model
 */
export type ContentModelDividerFormat = ContentModelBlockFormat &
    BorderBoxFormat &
    DisplayFormat &
    NoShadeFormat &
    TextColorFormat &
    DividerBorderColorFormat &
    SizeFormat;
