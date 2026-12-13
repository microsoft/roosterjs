import type { SizeFormat } from './formatParts/SizeFormat';
import type { ContentModelBlockFormat } from './ContentModelBlockFormat';
import type { ContentModelDataFormat } from './ContentModelDataFormat';
import type { ContentModelDividerFormat } from './ContentModelDividerFormat';
import type { ContentModelEntityFormat } from './ContentModelEntityFormat';
import type { ContentModelFormatContainerFormat } from './ContentModelFormatContainerFormat';
import type { ContentModelHyperLinkFormat } from './ContentModelHyperLinkFormat';
import type { ContentModelImageFormat } from './ContentModelImageFormat';
import type { ContentModelListItemFormat } from './ContentModelListItemFormat';
import type { ContentModelListItemLevelFormat } from './ContentModelListItemLevelFormat';
import type { ContentModelSegmentFormat } from './ContentModelSegmentFormat';
import type { ContentModelTableCellFormat } from './ContentModelTableCellFormat';
import type { ContentModelTableFormat } from './ContentModelTableFormat';
import type { ContentModelTableRowFormat } from './ContentModelTableRowFormat';
import type { DatasetFormat } from './metadata/DatasetFormat';
import type { FontFamilyFormat } from './formatParts/FontFamilyFormat';
import type { TextFrameFormat } from './formatParts/TextFrameFormat';
import type { SectionColumnsFormat } from './formatParts/SectionColumnsFormat';

/**
 * A map from Content Model format name to its combined format type
 */
export interface ContentModelFormatMap {
    /**
     * Equal-column flow on an editable FormatContainer only.
     */
    sectionColumns: SectionColumnsFormat;
    /**
     * Shared inline frame, applied once around its runs rather than on every leaf.
     */
    textFrame: TextFrameFormat;
    /**
     * Format type for block
     */
    block: ContentModelBlockFormat;

    /**
     * Format type for style based segment format
     */
    styleBasedSegment: ContentModelSegmentFormat;

    /**
     * Format type for superscript/subscript format.
     * Keep this separated from other element based segment format because it has special handling when applying format to a hyperlink.
     * We need to make sure it is applied after all other formats are applied, so it can override other formats if needed.
     */
    superOrSubScript: ContentModelSegmentFormat;

    /**
     * Format type for element based segment format
     */
    elementBasedSegment: ContentModelSegmentFormat;

    /**
     * Format type for segment
     */
    segment: ContentModelSegmentFormat;

    /**
     * Format type for segment on block.
     * Block can have format that can impact segment, such as font and color.
     * But some segment format should not be read from block, like background color.
     */
    segmentOnBlock: ContentModelSegmentFormat;

    /**
     * Format type for segment on table cell.
     * This is very similar with segmentOnBlock, without 'textColor'. Because we will keep
     * text color style on table cell to indicate auto calculated segment color when set table cell shade.
     * Segments can set its own text color to override this value
     */
    segmentOnTableCell: ContentModelSegmentFormat;

    /**
     * Format type for table, except alignment related styles
     */
    table: ContentModelTableFormat;

    /**
     * Format type for tableCell
     */
    tableCell: ContentModelTableCellFormat;

    /**
     * Format type for tableRow
     */
    tableRow: ContentModelTableRowFormat;

    /**
     * Format type for tableColumn
     */
    tableColumn: SizeFormat;

    /**
     * Format type for table border
     */
    tableBorder: ContentModelTableFormat;

    /**
     * Format type for tableCell border
     */
    tableCellBorder: ContentModelTableCellFormat;

    /**
     * Format type for li element
     */
    listItemElement: ContentModelListItemFormat;

    /**
     * Format type for listItem
     */
    listItemThread: ContentModelListItemLevelFormat;

    /**
     * Format type for listLevel
     */
    listLevel: ContentModelListItemLevelFormat;

    /**
     * Format type for listLevel
     */
    listLevelThread: ContentModelListItemLevelFormat;

    /**
     * Format type for image
     */
    image: ContentModelImageFormat;

    /**
     * Format type for link
     */
    link: ContentModelHyperLinkFormat;

    /**
     * Format type for segment inside link
     */
    segmentUnderLink: ContentModelHyperLinkFormat;

    /**
     * Format type for code
     */
    code: FontFamilyFormat;

    /**
     * Format type for data, used by HTML &lt;data&gt; element
     */
    data: ContentModelDataFormat;

    /**
     * Format type for dataset
     */
    dataset: DatasetFormat;

    /**
     * Format type for divider
     */
    divider: ContentModelDividerFormat;

    /**
     * Format type for format container
     */
    container: ContentModelFormatContainerFormat;

    /**
     * Format type for entity
     */
    entity: ContentModelEntityFormat;

    /**
     * Format type for general model
     */
    general: ContentModelSegmentFormat;
}
