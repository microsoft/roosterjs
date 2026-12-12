import type { DirectionFormat } from './formatParts/DirectionFormat';
import type { ListStyleFormat } from './formatParts/ListStyleFormat';
import type { ListThreadFormat } from './formatParts/ListThreadFormat';
import type { MarginFormat } from './formatParts/MarginFormat';
import type { PaddingFormat } from './formatParts/PaddingFormat';
import type { TextAlignFormat } from './formatParts/TextAlignFormat';
import type { OverflowWrapFormat } from './formatParts/OverflowWrapFormat';

/**
 * The format object for a list level in Content Model
 */
export type ContentModelListItemLevelFormat = ListThreadFormat &
    DirectionFormat &
    TextAlignFormat &
    OverflowWrapFormat &
    MarginFormat &
    PaddingFormat &
    ListStyleFormat;
