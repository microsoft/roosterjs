import type { BackgroundColorFormat } from './formatParts/BackgroundColorFormat';
import type { FragmentationFormat } from './formatParts/FragmentationFormat';
import type { AriaFormat } from './formatParts/AriaFormat';
import type { RoleFormat } from './formatParts/RoleFormat';
import type { BorderFormat } from './formatParts/BorderFormat';
import type { DirectionFormat } from './formatParts/DirectionFormat';
import type { HtmlAlignFormat } from './formatParts/HtmlAlignFormat';
import type { IdFormat } from './formatParts/IdFormat';
import type { LineHeightFormat } from './formatParts/LineHeightFormat';
import type { MarginFormat } from './formatParts/MarginFormat';
import type { PaddingFormat } from './formatParts/PaddingFormat';
import type { TextAlignFormat } from './formatParts/TextAlignFormat';
import type { TextIndentFormat } from './formatParts/TextIndentFormat';
import type { WhiteSpaceFormat } from './formatParts/WhiteSpaceFormat';
import type { WordBreakFormat } from './formatParts/WordBreakFormat';
import type { OverflowWrapFormat } from './formatParts/OverflowWrapFormat';
import type { WritingModeFormat } from './formatParts/WritingModeFormat';
import type { RubyAlignFormat } from './formatParts/RubyAlignFormat';

/**
 * The format object for a paragraph in Content Model
 */
export type ContentModelBlockFormat = BackgroundColorFormat &
    Pick<FragmentationFormat, 'breakBefore' | 'breakAfter'> &
    RubyAlignFormat &
    AriaFormat &
    RoleFormat &
    DirectionFormat &
    TextAlignFormat &
    HtmlAlignFormat &
    MarginFormat &
    PaddingFormat &
    LineHeightFormat &
    WhiteSpaceFormat &
    WordBreakFormat &
    OverflowWrapFormat &
    WritingModeFormat &
    BorderFormat &
    TextIndentFormat &
    IdFormat;
