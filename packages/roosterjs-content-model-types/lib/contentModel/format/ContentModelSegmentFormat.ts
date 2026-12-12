import type { BackgroundColorFormat } from './formatParts/BackgroundColorFormat';
import type { OpenTypeFormat } from './formatParts/OpenTypeFormat';
import type { KerningFormat } from './formatParts/KerningFormat';
import type { TextAutospaceFormat } from './formatParts/TextAutospaceFormat';
import type { LineBreakFormat } from './formatParts/LineBreakFormat';
import type { HyphensFormat } from './formatParts/HyphensFormat';
import type { RubyAlignFormat } from './formatParts/RubyAlignFormat';
import type { BoldFormat } from './formatParts/BoldFormat';
import type { FontFamilyFormat } from './formatParts/FontFamilyFormat';
import type { FontSizeFormat } from './formatParts/FontSizeFormat';
import type { FontVariantCapsFormat } from './formatParts/FontVariantCapsFormat';
import type { HiddenFormat } from './formatParts/HiddenFormat';
import type { ItalicFormat } from './formatParts/ItalicFormat';
import type { LanguageFormat } from './formatParts/LanguageFormat';
import type { LetterSpacingFormat } from './formatParts/LetterSpacingFormat';
import type { LineHeightFormat } from './formatParts/LineHeightFormat';
import type { StrikeFormat } from './formatParts/StrikeFormat';
import type { SpellCheckFormat } from './formatParts/SpellCheckFormat';
import type { SuperOrSubScriptFormat } from './formatParts/SuperOrSubScriptFormat';
import type { TextColorFormat } from './formatParts/TextColorFormat';
import type { TextOffsetFormat } from './formatParts/TextOffsetFormat';
import type { TextFrameFormat } from './formatParts/TextFrameFormat';
import type { TextTransformFormat } from './formatParts/TextTransformFormat';
import type { UnderlineFormat } from './formatParts/UnderlineFormat';

/**
 * The format object for a segment in Content Model
 */
export type ContentModelSegmentFormat = TextColorFormat &
    HyphensFormat &
    LineBreakFormat &
    TextAutospaceFormat &
    KerningFormat &
    OpenTypeFormat &
    RubyAlignFormat &
    TextFrameFormat &
    TextOffsetFormat &
    TextTransformFormat &
    FontVariantCapsFormat &
    BackgroundColorFormat &
    LetterSpacingFormat &
    FontSizeFormat &
    FontFamilyFormat &
    BoldFormat &
    ItalicFormat &
    LanguageFormat &
    UnderlineFormat &
    StrikeFormat &
    SpellCheckFormat &
    SuperOrSubScriptFormat &
    LineHeightFormat &
    HiddenFormat;
