import { sectionColumnsFormatHandler } from './container/sectionColumnsFormatHandler';
import { ariaFormatHandler } from './common/ariaFormatHandler';
import { fragmentationFormatHandler } from './block/fragmentationFormatHandler';
import { openTypeFormatHandler } from './segment/openTypeFormatHandler';
import { kerningFormatHandler } from './segment/kerningFormatHandler';
import { textAutospaceFormatHandler } from './segment/textAutospaceFormatHandler';
import { lineBreakFormatHandler } from './segment/lineBreakFormatHandler';
import { hyphensFormatHandler } from './segment/hyphensFormatHandler';
import { backgroundColorFormatHandler } from './common/backgroundColorFormatHandler';
import { boldFormatHandler } from './segment/boldFormatHandler';
import { borderBoxFormatHandler } from './common/borderBoxFormatHandler';
import { borderColorFormatHandler } from './common/borderColorFormatHandler';
import { borderFormatHandler } from './common/borderFormatHandler';
import { boxShadowFormatHandler } from './common/boxShadowFormatHandler';
import { datasetFormatHandler } from './common/datasetFormatHandler';
import { dataValueFormatHandler } from './segment/dataValueFormatHandler';
import { directionFormatHandler } from './block/directionFormatHandler';
import { displayFormatHandler } from './block/displayFormatHandler';
import { dividerBorderColorFormatHandler } from './common/dividerBorderColorFormatHandler';
import { entityFormatHandler } from './entity/entityFormatHandler';
import { floatFormatHandler } from './common/floatFormatHandler';
import { fontFamilyFormatHandler } from './segment/fontFamilyFormatHandler';
import { fontSizeFormatHandler } from './segment/fontSizeFormatHandler';
import { fontVariantCapsFormatHandler } from './segment/fontVariantCapsFormatHandler';
import { getObjectKeys } from '../domUtils/getObjectKeys';
import { hiddenFormatHandler } from './segment/hiddenFormatHandler';
import { htmlAlignFormatHandler } from './block/htmlAlignFormatHandler';
import { idFormatHandler } from './common/idFormatHandler';
import { imageStateFormatHandler } from './segment/imageStateFormatHandler';
import { imageVerticalAlignFormatHandler } from './segment/imageVerticalAlignFormatHandler';
import { italicFormatHandler } from './segment/italicFormatHandler';
import { languageFormatHandler } from './segment/languageFormatHandler';
import { legacyTableBorderFormatHandler } from './table/legacyTableBorderFormatHandler';
import { letterSpacingFormatHandler } from './segment/letterSpacingFormatHandler';
import { lineHeightFormatHandler } from './block/lineHeightFormatHandler';
import { linkFormatHandler } from './segment/linkFormatHandler';
import { linkTitleFormatHandler } from './segment/linkTitleFormatHandler';
import { listItemAlignFormatHandler } from './list/listItemAlignFormatHandler';
import { listItemThreadFormatHandler } from './list/listItemThreadFormatHandler';
import { listLevelThreadFormatHandler } from './list/listLevelThreadFormatHandler';
import { listStyleFormatHandler } from './list/listStyleFormatHandler';
import { marginFormatHandler } from './block/marginFormatHandler';
import { noShadeFormatHandler } from './common/noShadeFormatHandler';
import { paddingFormatHandler } from './block/paddingFormatHandler';
import { roleFormatHandler } from './common/roleFormatHandler';
import { sizeFormatHandler } from './common/sizeFormatHandler';
import { strikeFormatHandler } from './segment/strikeFormatHandler';
import { spellCheckFormatHandler } from './segment/spellCheckFormatHandler';
import { superOrSubScriptFormatHandler } from './segment/superOrSubScriptFormatHandler';
import { tableLayoutFormatHandler } from './table/tableLayoutFormatHandler';
import { tableRowHeightFormatHandler } from './table/tableRowHeightFormatHandler';
import { tableSpacingFormatHandler } from './table/tableSpacingFormatHandler';
import { tableSummaryFormatHandler } from './table/tableSummaryFormatHandler';
import { textAlignFormatHandler } from './block/textAlignFormatHandler';
import { textColorFormatHandler } from './segment/textColorFormatHandler';
import { textColorOnTableCellFormatHandler } from './table/textColorOnTableCellFormatHandler';
import { textIndentFormatHandler } from './block/textIndentFormatHandler';
import { textOffsetFormatHandler } from './segment/textOffsetFormatHandler';
import { textFrameFormatHandler } from './segment/textFrameFormatHandler';
import { textTransformFormatHandler } from './segment/textTransformFormatHandler';
import { undeletableLinkFormatHandler } from './segment/undeletableLinkFormatHandler';
import { underlineFormatHandler } from './segment/underlineFormatHandler';
import { verticalAlignFormatHandler } from './common/verticalAlignFormatHandler';
import { whiteSpaceFormatHandler } from './block/whiteSpaceFormatHandler';
import { wordBreakFormatHandler } from './common/wordBreakFormatHandler';
import { overflowWrapFormatHandler } from './common/overflowWrapFormatHandler';
import { writingModeFormatHandler } from './block/writingModeFormatHandler';
import { rubyAlignFormatHandler } from './segment/rubyAlignFormatHandler';
import type { FormatHandler } from './FormatHandler';
import type {
    ContentModelFormatMap,
    FormatApplier,
    FormatAppliers,
    FormatHandlerTypeMap,
    FormatKey,
    FormatParser,
    FormatParsers,
} from 'roosterjs-content-model-types';

type FormatHandlers = {
    [Key in FormatKey]: FormatHandler<FormatHandlerTypeMap[Key]>;
};

const defaultFormatHandlerMap: FormatHandlers = {
    sectionColumns: sectionColumnsFormatHandler,
    fragmentation: fragmentationFormatHandler,
    lineBreak: lineBreakFormatHandler,
    hyphens: hyphensFormatHandler,
    textAutospace: textAutospaceFormatHandler,
    kerning: kerningFormatHandler,
    openType: openTypeFormatHandler,
    rubyAlign: rubyAlignFormatHandler,
    writingMode: writingModeFormatHandler,
    dividerBorderColor: dividerBorderColorFormatHandler,
    aria: ariaFormatHandler,
    backgroundColor: backgroundColorFormatHandler,
    bold: boldFormatHandler,
    border: borderFormatHandler,
    borderBox: borderBoxFormatHandler,
    borderColor: borderColorFormatHandler,
    boxShadow: boxShadowFormatHandler,
    dataset: datasetFormatHandler,
    dataValue: dataValueFormatHandler,
    direction: directionFormatHandler,
    display: displayFormatHandler,
    float: floatFormatHandler,
    fontFamily: fontFamilyFormatHandler,
    fontSize: fontSizeFormatHandler,
    fontVariantCaps: fontVariantCapsFormatHandler,
    hidden: hiddenFormatHandler,
    entity: entityFormatHandler,
    htmlAlign: htmlAlignFormatHandler,
    id: idFormatHandler,
    imageState: imageStateFormatHandler,
    imageVerticalAlign: imageVerticalAlignFormatHandler,
    italic: italicFormatHandler,
    language: languageFormatHandler,
    legacyTableBorder: legacyTableBorderFormatHandler,
    letterSpacing: letterSpacingFormatHandler,
    lineHeight: lineHeightFormatHandler,
    link: linkFormatHandler,
    linkTitle: linkTitleFormatHandler,
    listItemAlign: listItemAlignFormatHandler,
    listItemThread: listItemThreadFormatHandler,
    listLevelThread: listLevelThreadFormatHandler,
    listStyle: listStyleFormatHandler,
    margin: marginFormatHandler,
    noShade: noShadeFormatHandler,
    padding: paddingFormatHandler,
    role: roleFormatHandler,
    size: sizeFormatHandler,
    strike: strikeFormatHandler,
    spellCheck: spellCheckFormatHandler,
    superOrSubScript: superOrSubScriptFormatHandler,
    tableLayout: tableLayoutFormatHandler,
    tableRowHeight: tableRowHeightFormatHandler,
    tableSpacing: tableSpacingFormatHandler,
    tableSummary: tableSummaryFormatHandler,
    textAlign: textAlignFormatHandler,
    textColor: textColorFormatHandler,
    textColorOnTableCell: textColorOnTableCellFormatHandler,
    textIndent: textIndentFormatHandler,
    textOffset: textOffsetFormatHandler,
    textFrame: textFrameFormatHandler,
    textTransform: textTransformFormatHandler,
    undeletableLink: undeletableLinkFormatHandler,
    underline: underlineFormatHandler,
    verticalAlign: verticalAlignFormatHandler,
    whiteSpace: whiteSpaceFormatHandler,
    wordBreak: wordBreakFormatHandler,
    overflowWrap: overflowWrapFormatHandler,
};

const styleBasedSegmentFormats: (keyof FormatHandlerTypeMap)[] = [
    'hyphens',
    'lineBreak',
    'textAutospace',
    'rubyAlign',
    'language',
    'fontVariantCaps',
    'textTransform',
    'letterSpacing',
    'openType',
    'fontFamily',
    'fontSize',
    'kerning',
];

const sizeNeutralElementBasedSegmentFormats: (keyof FormatHandlerTypeMap)[] = [
    'strike',
    'underline',
    'italic',
    'bold',
    'spellCheck',
];

const elementBasedSegmentFormats: (keyof FormatHandlerTypeMap)[] = [
    ...sizeNeutralElementBasedSegmentFormats,
    'superOrSubScript',
];
const sharedBlockFormats: (keyof FormatHandlerTypeMap)[] = [
    'writingMode',
    'direction',
    'textAlign',
    'textIndent',
    'lineHeight',
    'whiteSpace',
    'wordBreak',
    'overflowWrap',
];
const sharedContainerFormats: (keyof FormatHandlerTypeMap)[] = [
    'backgroundColor',
    'margin',
    'padding',
    'border',
];

/**
 * @internal
 */
export const defaultFormatKeysPerCategory: {
    [key in keyof ContentModelFormatMap]: (keyof FormatHandlerTypeMap)[];
} = {
    sectionColumns: ['sectionColumns'],
    textFrame: ['textFrame'],
    block: sharedBlockFormats,
    listItemThread: ['listItemThread'],
    listLevelThread: ['listLevelThread'],
    listItemElement: [
        ...sharedBlockFormats,
        'listItemAlign',
        'margin',
        'listStyle',
        'fragmentation',
    ],
    listLevel: [
        'direction',
        'textAlign',
        'margin',
        'padding',
        'listStyle',
        'backgroundColor',
        'overflowWrap',
    ],
    styleBasedSegment: [
        'textOffset',
        ...styleBasedSegmentFormats,
        'textColor',
        'backgroundColor',
        'lineHeight',
        'hidden',
    ],
    elementBasedSegment: sizeNeutralElementBasedSegmentFormats,
    superOrSubScript: ['superOrSubScript'],
    segment: [
        'textOffset',
        ...styleBasedSegmentFormats,
        ...elementBasedSegmentFormats,
        'textColor',
        'backgroundColor',
        'lineHeight',
        'hidden',
        'textFrame',
    ],
    segmentOnBlock: [...styleBasedSegmentFormats, ...elementBasedSegmentFormats, 'textColor'],
    segmentOnTableCell: [
        ...styleBasedSegmentFormats,
        ...elementBasedSegmentFormats,
        'textColorOnTableCell',
    ],
    tableCell: [
        'writingMode',
        'border',
        'borderColor',
        'backgroundColor',
        'padding',
        'verticalAlign',
        'wordBreak',
        'overflowWrap',
        'whiteSpace',
        'textColor',
        'htmlAlign',
        'size',
    ],
    tableRow: ['backgroundColor', 'tableRowHeight', 'display', 'fragmentation'],
    tableColumn: ['size'],
    table: [
        'writingMode',
        'aria',
        'tableSummary',
        'id',
        'border',
        'backgroundColor',
        'display',
        'htmlAlign',
        'margin',
        'size',
        'tableLayout',
        'textColor',
        'direction',
        'role',
    ],
    tableBorder: ['borderBox', 'tableSpacing', 'legacyTableBorder'],
    tableCellBorder: ['borderBox'],
    image: [
        'id',
        'size',
        'margin',
        'padding',
        'borderBox',
        'border',
        'boxShadow',
        'display',
        'float',
        'imageVerticalAlign',
        'imageState',
    ],
    link: [
        'link',
        'textColor',
        'underline',
        'display',
        'margin',
        'padding',
        'backgroundColor',
        'border',
        'size',
        'textAlign',
        'undeletableLink',
    ],
    segmentUnderLink: ['textColor', 'linkTitle'],
    code: ['fontFamily', 'display'],
    data: ['dataValue'],
    dataset: ['dataset'],
    divider: [
        'noShade',
        'textColor',
        ...sharedBlockFormats,
        ...sharedContainerFormats,
        'dividerBorderColor',
        'borderBox',
        'display',
        'size',
        'htmlAlign',
    ],
    // Element semantics belong to the container, not the inherited block context or list item.
    container: [
        ...sharedContainerFormats,
        'htmlAlign',
        'size',
        'display',
        'float',
        'borderBox',
        'id',
        'role',
        'aria',
        'fragmentation',
    ],
    entity: ['entity'],
    general: [
        'hyphens',
        'lineBreak',
        'textAutospace',
        'textColor',
        'backgroundColor',
        'writingMode',
        'rubyAlign',
        'openType',
        'fontSize',
        'kerning',
    ], // General model still need to do color transformation in dark mode
};

/**
 * @internal
 */
export const defaultFormatParsers: FormatParsers = getObjectKeys(defaultFormatHandlerMap).reduce(
    (result, key) => {
        result[key] = defaultFormatHandlerMap[key].parse as FormatParser<any>;
        return result;
    },
    <FormatParsers>{}
);

/**
 * @internal
 */
export const defaultFormatAppliers: FormatAppliers = getObjectKeys(defaultFormatHandlerMap).reduce(
    (result, key) => {
        result[key] = defaultFormatHandlerMap[key].apply as FormatApplier<any>;
        return result;
    },
    <FormatAppliers>{}
);
