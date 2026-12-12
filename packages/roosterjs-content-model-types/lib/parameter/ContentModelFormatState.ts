import type { ImageMetadataFormat } from '../contentModel/format/metadata/ImageMetadataFormat';
import type { TableMetadataFormat } from '../contentModel/format/metadata/TableMetadataFormat';
import type { ImageFormatState } from './ImageFormatState';
import type { StrikeFormat } from '../contentModel/format/formatParts/StrikeFormat';
import type { UnderlineFormat } from '../contentModel/format/formatParts/UnderlineFormat';
import type { OverflowWrapFormat } from '../contentModel/format/formatParts/OverflowWrapFormat';
import type { TextAutospaceFormat } from '../contentModel/format/formatParts/TextAutospaceFormat';
import type { LineBreakValue } from '../contentModel/format/formatParts/LineBreakFormat';
import type { HyphensValue } from '../contentModel/format/formatParts/HyphensFormat';

/**
 * The format object state in Content Model
 */
export interface ContentModelFormatState
    extends Pick<StrikeFormat, 'strikethroughStyle' | 'strikethroughColor'>,
        Pick<UnderlineFormat, 'underlineStyle' | 'underlineColor'>,
        OverflowWrapFormat,
        TextAutospaceFormat {
    /**
     * Supplied policy of a uniform selection.
     */
    lineBreak?: LineBreakValue;

    /** Uniform supplied hyphenation policy; absence is distinct from mixed. */
    hyphens?: HyphensValue;

    /** Includes selections mixing absent and supplied hyphenation policy. */
    isHyphensMixed?: boolean;
    /**
     * Mixed supplied policy, including when the first selected run has no policy.
     */
    isLineBreakMixed?: boolean;
    /**
     * Selected HTML language, including an explicit empty (unknown) language.
     */
    lang?: string;

    /**
     * Whether the text is bolded
     */
    isBold?: boolean;

    /**
     * Whether the text is italic
     */
    isItalic?: boolean;

    /**
     * Whether the text has underline
     */
    isUnderline?: boolean;

    /**
     * Whether the text has strike through line
     */
    isStrikeThrough?: boolean;

    /**
     * Whether the text is in subscript mode
     */
    isSubscript?: boolean;

    /**
     * Whether the text is in superscript mode
     */
    isSuperscript?: boolean;

    /**
     * Whether the text is in bullet mode
     */
    isBullet?: boolean;

    /**
     * Whether the text is in numbering mode
     */
    isNumbering?: boolean;

    /**
     * Whether the text is in block quote
     */
    isBlockQuote?: boolean;

    /**
     * Whether the text is in Code element
     */
    isCodeInline?: boolean;

    /**
     * Whether the text is in Code block
     */
    isCodeBlock?: boolean;

    /**
     * Whether unlink command can be called to the text
     */
    canUnlink?: boolean;

    /**
     * Whether the selected text is multiline
     */
    isMultilineSelection?: boolean;

    /**
     * Whether add image alt text command can be called to the text
     */
    canAddImageAltText?: boolean;

    /**
     * Heading level (0-6, 0 means no heading)
     */
    headingLevel?: number;

    /**
     * Whether the cursor is in table
     */
    isInTable?: boolean;

    /**
     * Format of table, if there is table at cursor position
     */
    tableFormat?: TableMetadataFormat;

    /**
     * If there is a table, whether the table has header row
     */
    tableHasHeader?: boolean;

    /**
     * Whether we can execute table cell merge operation
     */
    canMergeTableCell?: boolean;

    /**
     * Font name
     */
    fontName?: string;

    /**
     * Font size
     */
    fontSize?: string;

    /**
     * Background color
     */
    backgroundColor?: string;

    /**
     * Text color
     */
    textColor?: string;

    /**
     * CSS case presentation of the selected text
     */
    textTransform?: string;

    /**
     * Selected relative vertical paint displacement in CSS pixels.
     */
    textOffset?: string;
    /**
     * Persistent native kerning request; absent for mixed selections.
     */
    nativeKerningThresholdPt?: number;
    /**
     * Authored standard kerning authority.
     */
    fontKerning?: 'auto' | 'normal' | 'none';
    /**
     * Selected character frame scopes, outermost first.
     */
    textFrames?: readonly TextFrame[];

    /**
     * Selected font caps presentation, independent of textTransform.
     */
    fontVariantCaps?: string;

    /**
     * Line height
     */
    lineHeight?: string;

    /**
     * Margin Top
     */
    marginTop?: string;

    /**
     * Margin Bottom
     */
    marginBottom?: string;

    /**
     * Text Align
     */
    textAlign?: string;

    /**
     * Direction of the element ('ltr' or 'rtl')
     */
    direction?: string;

    /**
     * Font weight
     */
    fontWeight?: string;

    /**
     * Format of image, if there is image at cursor position
     */
    imageFormat?: ImageFormatState;

    /**
     * Editing metadata of image, if there is image at cursor position
     */
    imageEditingMetadata?: ImageMetadataFormat | null;

    /**
     * Letter spacing
     */
    letterSpacing?: string;

    /**
     * Whether the content can be undone
     */
    canUndo?: boolean;

    /**
     * Whether the content ca nbe redone
     */
    canRedo?: boolean;

    /**
     * Whether editor is in dark mode
     */
    isDarkMode?: boolean;
}
import type { TextFrame } from '../contentModel/format/formatParts/TextFrameFormat';
