import type { AriaFormat } from './formatParts/AriaFormat';
import type { SectionColumnsFormat } from './formatParts/SectionColumnsFormat';
import type { FragmentationFormat } from './formatParts/FragmentationFormat';
import type { OpenTypeFormat } from './formatParts/OpenTypeFormat';
import type { KerningFormat } from './formatParts/KerningFormat';
import type { TextAutospaceFormat } from './formatParts/TextAutospaceFormat';
import type { LineBreakFormat } from './formatParts/LineBreakFormat';
import type { HyphensFormat } from './formatParts/HyphensFormat';
import type { BackgroundColorFormat } from './formatParts/BackgroundColorFormat';
import type { BoldFormat } from './formatParts/BoldFormat';
import type { BorderBoxFormat } from './formatParts/BorderBoxFormat';
import type { BorderFormat } from './formatParts/BorderFormat';
import type { BoxShadowFormat } from './formatParts/BoxShadowFormat';
import type { DatasetFormat } from './metadata/DatasetFormat';
import type { DataValueFormat } from './formatParts/DataValueFormat';
import type { DirectionFormat } from './formatParts/DirectionFormat';
import type { DisplayFormat } from './formatParts/DisplayFormat';
import type { DividerBorderColorFormat } from './formatParts/DividerBorderColorFormat';
import type { EntityInfoFormat } from './formatParts/EntityInfoFormat';
import type { FloatFormat } from './formatParts/FloatFormat';
import type { FontFamilyFormat } from './formatParts/FontFamilyFormat';
import type { FontSizeFormat } from './formatParts/FontSizeFormat';
import type { FontVariantCapsFormat } from './formatParts/FontVariantCapsFormat';
import type { HiddenFormat } from './formatParts/HiddenFormat';
import type { HtmlAlignFormat } from './formatParts/HtmlAlignFormat';
import type { IdFormat } from './formatParts/IdFormat';
import type { ItalicFormat } from './formatParts/ItalicFormat';
import type { LanguageFormat } from './formatParts/LanguageFormat';
import type { ImageStateFormat } from './formatParts/ImageStateFormat';
import type { ImageVerticalAlignFormat } from './formatParts/ImageVerticalAlignFormat';
import type { LegacyTableBorderFormat } from './formatParts/LegacyTableBorderFormat';
import type { LetterSpacingFormat } from './formatParts/LetterSpacingFormat';
import type { LineHeightFormat } from './formatParts/LineHeightFormat';
import type { LinkFormat } from './formatParts/LinkFormat';
import type { ListStyleFormat } from './formatParts/ListStyleFormat';
import type { ListThreadFormat } from './formatParts/ListThreadFormat';
import type { MarginFormat } from './formatParts/MarginFormat';
import type { NoShadeFormat } from './formatParts/NoShadeFormat';
import type { PaddingFormat } from './formatParts/PaddingFormat';
import type { RoleFormat } from './formatParts/RoleFormat';
import type { SizeFormat } from './formatParts/SizeFormat';
import type { SpacingFormat } from './formatParts/SpacingFormat';
import type { StrikeFormat } from './formatParts/StrikeFormat';
import type { SpellCheckFormat } from './formatParts/SpellCheckFormat';
import type { SuperOrSubScriptFormat } from './formatParts/SuperOrSubScriptFormat';
import type { TableLayoutFormat } from './formatParts/TableLayoutFormat';
import type { TableSummaryFormat } from './formatParts/TableSummaryFormat';
import type { TextAlignFormat } from './formatParts/TextAlignFormat';
import type { TextColorFormat } from './formatParts/TextColorFormat';
import type { TextIndentFormat } from './formatParts/TextIndentFormat';
import type { TextOffsetFormat } from './formatParts/TextOffsetFormat';
import type { TextTransformFormat } from './formatParts/TextTransformFormat';
import type { UndeletableFormat } from './formatParts/UndeletableFormat';
import type { UnderlineFormat } from './formatParts/UnderlineFormat';
import type { VerticalAlignFormat } from './formatParts/VerticalAlignFormat';
import type { WhiteSpaceFormat } from './formatParts/WhiteSpaceFormat';
import type { WordBreakFormat } from './formatParts/WordBreakFormat';
import type { OverflowWrapFormat } from './formatParts/OverflowWrapFormat';
import type { WritingModeFormat } from './formatParts/WritingModeFormat';
import type { RubyAlignFormat } from './formatParts/RubyAlignFormat';

/**
 * Represents a record of all format handlers
 */
export interface FormatHandlerTypeMap {
    /**
     * Equal-column flow owned by an editable FormatContainer.
     */
    sectionColumns: SectionColumnsFormat;
    /**
     * Non-inherited block boundaries and table row fragmentation.
     */
    fragmentation: FragmentationFormat;
    /**
     * Canonical authority for standard and bounded legacy line-breaking policy
     */
    lineBreak: LineBreakFormat;
    hyphens: HyphensFormat;
    /**
     * Canonical inter-script spacing policy
     */
    textAutospace: TextAutospaceFormat;
    /**
     * Canonical kerning authority and persistent native size threshold
     */
    kerning: KerningFormat;
    /**
     * Canonical font feature groups and a spacing-sensitive native ligature request
     */
    openType: OpenTypeFormat;
    /**
     * Ruby alignment format
     */
    rubyAlign: RubyAlignFormat;
    /**
     * Supplied standard block flow, including explicit horizontal resets
     */
    writingMode: WritingModeFormat;

    /**
     * Divider border color without resetting native width or style
     */
    dividerBorderColor: DividerBorderColorFormat;
    /**
     * Inline character frame scopes
     */
    textFrame: TextFrameFormat;
    /**
     * Relative inline paint displacement, not line-box alignment
     */
    textOffset: TextOffsetFormat;

    /**
     * Caps glyph presentation, independent of case conversion and other font variants
     */
    fontVariantCaps: FontVariantCapsFormat;

    /**
     * Case presentation, independent of stored text and language metadata
     */
    textTransform: TextTransformFormat;

    /**
     * Semantic proofing metadata for editable text
     */
    spellCheck: SpellCheckFormat;

    /**
     * Hidden inline content, without inheriting arbitrary CSS display values
     */
    hidden: HiddenFormat;

    /**
     * Authored table row height, not a measured cell or table size
     */
    tableRowHeight: Pick<SizeFormat, 'height'>;

    /**
     * Image-specific CSS and legacy vertical alignment
     */
    imageVerticalAlign: ImageVerticalAlignFormat;

    /**
     * Format for native horizontal-rule shading
     */
    noShade: NoShadeFormat;

    /**
     * Format for AriaFormat
     */
    aria: AriaFormat;

    /**
     * Format for BackgroundColorFormat
     */
    backgroundColor: BackgroundColorFormat;

    /**
     * Format for BoldFormat
     */
    bold: BoldFormat;

    /**
     * Format for BorderFormat
     */
    border: BorderFormat;

    /**
     * Format for BorderBoxFormat
     */
    borderBox: BorderBoxFormat;

    /**
     * Format for the Border Colors
     */
    borderColor: BorderFormat;

    /**
     * Format for BoxShadowFormat
     */
    boxShadow: BoxShadowFormat;

    /**
     * Format for DatasetFormat
     */
    dataset: DatasetFormat;

    /**
     * Format for DataValueFormat, used by HTML &lt;data&gt; element
     */
    dataValue: DataValueFormat;

    /**
     * Format for DirectionFormat
     */
    direction: DirectionFormat;

    /**
     * Format for DisplayFormat
     */
    display: DisplayFormat;

    /**
     * Format for EntityInfoFormat and IdFormat
     */
    entity: EntityInfoFormat & IdFormat;

    /**
     * Format for FloatFormat
     */
    float: FloatFormat;

    /**
     * Format for FontFamilyFormat
     */
    fontFamily: FontFamilyFormat;

    /**
     * Format for FontSizeFormat
     */
    fontSize: FontSizeFormat;

    /**
     * Format for HtmlAlignFormat
     */
    htmlAlign: HtmlAlignFormat;

    /**
     * Format for IdFormat
     */
    id: IdFormat;

    /**
     * Format of ImageStateFormat
     */
    imageState: ImageStateFormat;

    /**
     * Format for ItalicFormat
     */
    italic: ItalicFormat;

    /**
     * Format for HTML language metadata
     */
    language: LanguageFormat;

    /**
     * Format for LegacyTableBorderFormat
     */
    legacyTableBorder: LegacyTableBorderFormat;

    /**
     * Format for LetterSpacingFormat
     */
    letterSpacing: LetterSpacingFormat;

    /**
     * Format for LineHeightFormat
     */
    lineHeight: LineHeightFormat;

    /**
     * Format for LinkFormat
     */
    link: LinkFormat;

    /**
     * Title overrides within an existing hyperlink, without reparsing its identity
     */
    linkTitle: LinkFormat;

    /**
     * Format for TextAlignFormat under list item
     */
    listItemAlign: TextAlignFormat;

    /**
     * Format for ListThreadFormat (used by list item)
     */
    listItemThread: ListThreadFormat;

    /**
     * Format for ListThreadFormat (used by list level)
     */
    listLevelThread: ListThreadFormat;

    /**
     * Format for ListStyleFormat
     */
    listStyle: ListStyleFormat;

    /**
     * Format for MarginFormat
     */
    margin: MarginFormat;

    /**
     * Format for PaddingFormat
     */
    padding: PaddingFormat;

    /**
     * Format for RoleFormat
     */
    role: RoleFormat;

    /**
     * Format for SizeFormat
     */
    size: SizeFormat;

    /**
     * Format for StrikeFormat
     */
    strike: StrikeFormat;

    /**
     * Format for SuperOrSubScriptFormat
     */
    superOrSubScript: SuperOrSubScriptFormat;

    /**
     * Format for TableLayout
     */
    tableLayout: TableLayoutFormat;

    /**
     * Format for SpacingFormat
     */
    tableSpacing: SpacingFormat;

    /**
     * Format for descriptive table alternative text
     */
    tableSummary: TableSummaryFormat;

    /**
     * Format for TextAlignFormat
     */
    textAlign: TextAlignFormat;

    /**
     * Format for TextColorFormat
     */
    textColor: TextColorFormat;

    /**
     * Format for TextColorFormat, for Table Cell only
     */
    textColorOnTableCell: TextColorFormat;

    /**
     * Format for TextIndentFormat
     */
    textIndent: TextIndentFormat;

    /**
     * Format for Undeletable link
     */
    undeletableLink: UndeletableFormat;

    /**
     * Format for UnderlineFormat
     */
    underline: UnderlineFormat;

    /**
     * Format for VerticalAlignFormat
     */
    verticalAlign: VerticalAlignFormat;

    /**
     * Format for WhiteSpaceFormat
     */
    whiteSpace: WhiteSpaceFormat;

    /**
     * Format for WordBreakFormat
     */
    wordBreak: WordBreakFormat;

    /**
     * Source overflow wrapping, including the legacy word-wrap alias.
     */
    overflowWrap: OverflowWrapFormat;
}

/**
 * Key of all format handler
 */
export type FormatKey = keyof FormatHandlerTypeMap;
import type { TextFrameFormat } from './formatParts/TextFrameFormat';
