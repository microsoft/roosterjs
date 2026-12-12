import { addBlock } from '../common/addBlock';
import { addSegment } from '../common/addSegment';
import { applyTableFormat } from './applyTableFormat';
import { createBr } from '../creators/createBr';
import { createListItem } from '../creators/createListItem';
import { createParagraph } from '../creators/createParagraph';
import { createSelectionMarker } from '../creators/createSelectionMarker';
import { createTableCell } from '../creators/createTableCell';
import { deleteSelection } from './deleteSelection';
import { EmptySegmentFormat } from '../../constants/EmptySegmentFormat';
import { getClosestAncestorBlockGroupIndex } from './getClosestAncestorBlockGroupIndex';
import { getObjectKeys } from '../..//domUtils/getObjectKeys';
import { mutateBlock } from '../common/mutate';
import { normalizeContentModel } from '../common/normalizeContentModel';
import { normalizeTable } from './normalizeTable';
import { transferFragmentationBoundaries } from '../block/transferFragmentationBoundaries';
import type {
    ContentModelBlock,
    ContentModelBlockFormat,
    ContentModelDivider,
    ContentModelDocument,
    ContentModelHyperLinkFormat,
    ContentModelListItem,
    ContentModelParagraph,
    ContentModelSegmentFormat,
    ContentModelTable,
    FormatContentModelContext,
    InsertPoint,
    MergeModelOption,
    ReadonlyContentModelBlock,
    ReadonlyContentModelBlockGroup,
    ReadonlyContentModelDocument,
    ReadonlyContentModelTable,
    ShallowMutableContentModelParagraph,
    ShallowMutableContentModelTable,
} from 'roosterjs-content-model-types';

const HeadingTags = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const KeysOfSegmentFormat = getObjectKeys(EmptySegmentFormat);

type MergeFormatTypes = 'mergeAll' | 'keepSourceEmphasisFormat' | 'preferSource' | 'preferTarget';

/**
 * Merge source model into target mode
 * @param target Target Content Model that will merge content into
 * @param source Source Content Model will be merged to target model
 * @param context Format context. When call this function inside formatContentModel, provide this context so that formatContentModel will do extra handling to the result
 * @param options More options, see MergeModelOption
 * @returns Insert point after merge, or null if there is no insert point
 */
export function mergeModel(
    target: ReadonlyContentModelDocument,
    source: ContentModelDocument,
    context?: FormatContentModelContext,
    options?: MergeModelOption
): InsertPoint | null {
    const insertPosition =
        options?.insertPosition ?? deleteSelection(target, [], context).insertPoint;

    const { addParagraphAfterMergedContent, mergeFormat, mergeParagraphAfterList, mergeTable } =
        options || {};

    if (mergeParagraphAfterList && insertPosition && source.blocks[0]?.blockType == 'Paragraph') {
        moveParagraphAfterListIntoList(insertPosition);
    }

    // Capture before the trailing paragraph is added to source below
    const sourceBlockCount = source.blocks.length;

    if (addParagraphAfterMergedContent && !mergeTable) {
        const { paragraph, marker } = insertPosition || {};
        const newPara = createParagraph(false /* isImplicit */, paragraph?.format, marker?.format);
        addBlock(source, newPara);
    }

    if (insertPosition) {
        const initialParagraph = insertPosition.paragraph;
        const initialFormat = { ...initialParagraph.format };
        const markerIndex = initialParagraph.segments.indexOf(insertPosition.marker);
        const hasPrefix = initialParagraph.segments
            .slice(0, markerIndex)
            .some(
                segment => segment.segmentType != 'SelectionMarker' && segment.segmentType != 'Br'
            );
        const hasSuffix = initialParagraph.segments
            .slice(markerIndex + 1)
            .some(
                segment => segment.segmentType != 'SelectionMarker' && segment.segmentType != 'Br'
            );
        if (mergeFormat && mergeFormat != 'none') {
            const newFormat: ContentModelSegmentFormat = {
                ...(target.format || {}),
                ...(options?.preserveParagraphDecorator
                    ? {
                          ...insertPosition.paragraph.decorator?.format,
                          ...insertPosition.paragraph.segmentFormat,
                      }
                    : undefined),
                ...insertPosition.marker.format,
            };

            applyDefaultFormat(source, newFormat, mergeFormat, options?.preserveParagraphDecorator);
        }

        let previousSourceParagraph: ShallowMutableContentModelParagraph | undefined;
        let previousSourceAfter: ContentModelBlockFormat['breakAfter'];
        for (let i = 0; i < source.blocks.length; i++) {
            const block = source.blocks[i];

            switch (block.blockType) {
                case 'Paragraph':
                    mergeParagraph(insertPosition, block, i == 0, context, options);
                    break;

                case 'Divider':
                    insertDivider(insertPosition, block, sourceBlockCount == 1);
                    break;

                case 'Entity':
                    insertBlock(insertPosition, block);
                    context?.newEntities.push(block);
                    break;

                case 'Table':
                    if (source.blocks.length == 1 && mergeTable) {
                        mergeTables(insertPosition, block, source);
                    } else {
                        insertBlock(insertPosition, block);
                    }
                    break;

                case 'BlockGroup':
                    switch (block.blockGroupType) {
                        case 'General':
                        case 'FormatContainer':
                            insertBlock(insertPosition, block);
                            break;
                        case 'ListItem':
                            mergeList(insertPosition, block);
                            break;
                    }
                    break;
            }
            if (previousSourceParagraph && previousSourceParagraph != insertPosition.paragraph) {
                delete previousSourceParagraph.format.breakAfter;
                if (previousSourceAfter !== undefined) {
                    previousSourceParagraph.format.breakAfter = previousSourceAfter;
                }
            }
            previousSourceParagraph =
                block.blockType == 'Paragraph' ? insertPosition.paragraph : undefined;
            previousSourceAfter =
                block.blockType == 'Paragraph' ? block.format.breakAfter : undefined;
        }
        if (hasPrefix) {
            delete initialParagraph.format.breakBefore;
            if (initialFormat.breakBefore !== undefined) {
                initialParagraph.format.breakBefore = initialFormat.breakBefore;
            }
        }
        if (hasSuffix || (hasPrefix && sourceBlockCount == 1)) {
            transferFragmentationBoundaries(insertPosition.paragraph.format, initialFormat, 'join');
        }
    }

    normalizeContentModel(target);

    return insertPosition;
}

function moveParagraphAfterListIntoList(insertPosition: InsertPoint) {
    const { paragraph, path } = insertPosition;
    const parent = path[0];
    const paragraphIndex = parent.blocks.indexOf(paragraph);
    const previousBlock = parent.blocks[paragraphIndex - 1];

    if (
        paragraph.segments.every(
            segment => segment.segmentType == 'SelectionMarker' || segment.segmentType == 'Br'
        ) &&
        previousBlock?.blockType == 'BlockGroup' &&
        previousBlock.blockGroupType == 'ListItem'
    ) {
        const newListItem = createListItem(previousBlock.levels, previousBlock.formatHolder.format);
        const paragraphAfterList = createParagraph(false, paragraph.format);

        addBlock(newListItem, paragraph);
        paragraphAfterList.segments.push(createBr());
        mutateBlock(parent).blocks.splice(paragraphIndex, 1, newListItem, paragraphAfterList);
        path.unshift(newListItem);
    }
}

function mergeParagraph(
    markerPosition: InsertPoint,
    newPara: ContentModelParagraph,
    mergeToCurrentParagraph: boolean,
    context?: FormatContentModelContext,
    option?: MergeModelOption
) {
    const { paragraph, marker } = markerPosition;
    const newParagraph = mergeToCurrentParagraph
        ? paragraph
        : splitParagraph(markerPosition, newPara.format);
    const segmentIndex = newParagraph.segments.indexOf(marker);

    if (option?.mergeFormat == 'none' && mergeToCurrentParagraph) {
        newParagraph.segments.forEach(segment => {
            segment.format = { ...(newParagraph.segmentFormat || {}), ...segment.format };
        });
        delete newParagraph.segmentFormat;
    }
    if (segmentIndex >= 0) {
        for (let i = 0; i < newPara.segments.length; i++) {
            const segment = newPara.segments[i];

            newParagraph.segments.splice(segmentIndex + i, 0, segment);

            if (context) {
                if (segment.segmentType == 'Entity') {
                    context.newEntities.push(segment);
                }

                if (segment.segmentType == 'Image') {
                    context.newImages.push(segment);
                }
            }
        }
    }

    if (!mergeToCurrentParagraph) {
        // A complete source paragraph owns its line-box strut independently of its text runs.
        if (newPara.segmentFormat) {
            newParagraph.segmentFormat = { ...newPara.segmentFormat };
        } else {
            delete newParagraph.segmentFormat;
        }
    }

    if (newPara.decorator) {
        newParagraph.decorator = { ...newPara.decorator };
        if (HeadingTags.indexOf(newParagraph.decorator.tagName) > -1) {
            const sourceKeys: (keyof ContentModelSegmentFormat)[] = getObjectKeys(
                newParagraph.decorator.format
            );
            const segmentDecoratorKeys: (keyof ContentModelSegmentFormat)[] = getObjectKeys(
                newParagraph.segmentFormat || {}
            );

            sourceKeys.forEach(key => {
                if (segmentDecoratorKeys.indexOf(key) > -1) {
                    delete newParagraph.segmentFormat?.[key];
                }
            });
        }
    }

    if (!mergeToCurrentParagraph) {
        newParagraph.format = newPara.format;
    } else {
        newParagraph.format = {
            ...newParagraph.format,
            ...newPara.format,
        };
    }
}

function mergeTables(
    markerPosition: InsertPoint,
    newTable: ContentModelTable,
    source: ContentModelDocument
) {
    const { tableContext, marker } = markerPosition;

    if (tableContext && source.blocks.length == 1 && source.blocks[0] == newTable) {
        const { table: readonlyTable, colIndex, rowIndex } = tableContext;
        const table = mutateBlock(readonlyTable);

        const newTableColCount = newTable.rows[0]?.cells.length || 0;
        const newTableRowCount = newTable.rows.length;

        const lastTargetColIndex = getTargetColIndex(table, rowIndex, colIndex, newTableColCount);
        const extraColsNeeded = lastTargetColIndex - table.rows[0].cells.length;

        newTable.rows.forEach(row => {
            row.cells.forEach(cell => {
                cell.spanAbove = false;
            });
        });

        if (extraColsNeeded > 0) {
            const currentColCount = table.rows[0].cells.length;
            for (let col = 0; col < extraColsNeeded; col++) {
                const newColIndex = currentColCount + col;
                for (let k = 0; k < table.rows.length; k++) {
                    const leftCell = table.rows[k]?.cells[newColIndex - 1];
                    table.rows[k].cells[newColIndex] = createTableCell(
                        false /*spanLeft*/,
                        leftCell?.spanAbove,
                        leftCell?.isHeader,
                        leftCell?.format
                    );
                }
            }
        }

        const lastTargetRowIndex = getTargetRowIndex(table, rowIndex, newTableRowCount, colIndex);
        const extraRowsNeeded = lastTargetRowIndex - table.rows.length;

        if (extraRowsNeeded > 0) {
            const currentRowCount = table.rows.length;
            const colCount = table.rows[0]?.cells.length || 0;
            for (let row = 0; row < extraRowsNeeded; row++) {
                const newRowIndex = currentRowCount + row;
                table.rows[newRowIndex] = {
                    cells: [],
                    format: {},
                    height: 0,
                };
                for (let k = 0; k < colCount; k++) {
                    const aboveCell = table.rows[newRowIndex - 1]?.cells[k];
                    table.rows[newRowIndex].cells[k] = createTableCell(
                        aboveCell?.spanLeft,
                        false /*spanAbove*/,
                        false /*isHeader*/,
                        aboveCell?.format
                    );
                }
            }
        }

        const logicalRowOffsets: number[] = [];
        let logicalRowCount = 0;
        for (let i = 0; i < newTableRowCount; i++) {
            logicalRowOffsets[i] = logicalRowCount;
            const row = newTable.rows[i];
            if (row && row.cells.some(cell => !cell.spanAbove)) {
                logicalRowCount++;
            }
        }

        for (let i = 0; i < newTable.rows.length; i++) {
            const sourceRow = newTable.rows[i];
            const targetRowIndex = getTargetRowIndex(
                table,
                rowIndex,
                logicalRowOffsets[i],
                colIndex
            );

            const logicalColOffsets: number[] = [];
            let logicalColCount = 0;
            for (let j = 0; j < sourceRow.cells.length; j++) {
                logicalColOffsets[j] = logicalColCount;
                if (!sourceRow.cells[j]?.spanLeft) {
                    logicalColCount++;
                }
            }

            for (let j = 0; j < newTable.rows[i].cells.length; j++) {
                const newCell = sourceRow.cells[j];

                const targetColIndex = getTargetColIndex(
                    table,
                    targetRowIndex,
                    colIndex,
                    logicalColOffsets[j]
                );

                const oldCell = table.rows[targetRowIndex]?.cells[targetColIndex];

                table.rows[targetRowIndex].cells[targetColIndex] = newCell;

                if (i == 0 && j == 0) {
                    const newMarker = createSelectionMarker(marker.format);
                    const newPara = addSegment(newCell, newMarker);

                    if (markerPosition.path[0] == oldCell) {
                        // Update insert point to match the change result
                        markerPosition.path[0] = newCell;
                        markerPosition.marker = newMarker;
                        markerPosition.paragraph = newPara;
                    }
                }
            }
        }

        normalizeTable(table, markerPosition.marker.format);
        applyTableFormat(table, undefined /*newFormat*/, true /*keepCellShade*/);
    } else if (!mergeTableAfterPreviousTable(markerPosition, newTable)) {
        insertBlock(markerPosition, newTable);
    }
}

function mergeTableAfterPreviousTable(
    markerPosition: InsertPoint,
    newTable: ContentModelTable
): boolean {
    const { marker, paragraph, path } = markerPosition;
    const parent = path[0];
    const paragraphIndex = parent.blocks.indexOf(paragraph);
    const previousBlock = parent.blocks[paragraphIndex - 1];

    if (
        paragraphIndex > 0 &&
        paragraph.segments.indexOf(marker) == 0 &&
        previousBlock?.blockType == 'Table' &&
        !previousBlock.rows.some(row => row.group?.tagName == 'tfoot') &&
        !newTable.rows.some(row => row.group?.tagName == 'thead') &&
        previousBlock.rows[0]?.cells.length > 0 &&
        newTable.rows[0]?.cells.length > 0
    ) {
        const table = mutateBlock(previousBlock);
        const columnCount = Math.max(
            ...table.rows.map(row => row.cells.length),
            ...newTable.rows.map(row => row.cells.length)
        );

        extendTableRows(table, columnCount);
        extendTableRows(newTable, columnCount);

        table.rows.push(...newTable.rows);

        return true;
    }

    return false;
}

function extendTableRows(table: ShallowMutableContentModelTable, columnCount: number) {
    table.rows.forEach(row => {
        const currentColumnCount = row.cells.length;
        const lastCell = row.cells[currentColumnCount - 1];

        if (lastCell) {
            for (let col = currentColumnCount; col < columnCount; col++) {
                const spanCell = createTableCell(
                    true /* spanLeft */,
                    false /* spanAbove */,
                    lastCell.isHeader,
                    lastCell.format,
                    lastCell.dataset
                );

                row.cells.push(spanCell);
            }
        }
    });
}

function mergeList(markerPosition: InsertPoint, newList: ContentModelListItem) {
    splitParagraph(markerPosition, newList.format);

    const { path, paragraph } = markerPosition;

    const listItemIndex = getClosestAncestorBlockGroupIndex(path, ['ListItem'], ['TableCell']);
    const listItem = path[listItemIndex] as ContentModelListItem;
    const listParent = path[listItemIndex + 1]; // It is ok here when index is -1, that means there is no list and we just insert a new paragraph and use path[0] as its parent
    const blockIndex = listParent.blocks.indexOf(listItem || paragraph);

    if (blockIndex >= 0) {
        mutateBlock(listParent).blocks.splice(blockIndex, 0, newList);
    }

    if (listItem) {
        listItem?.levels.forEach((level, i) => {
            newList.levels[i] = { ...level };
        });
    }
}

function splitParagraph(markerPosition: InsertPoint, newParaFormat: ContentModelBlockFormat) {
    const { paragraph, marker, path } = markerPosition;
    const segmentIndex = paragraph.segments.indexOf(marker);
    const paraIndex = path[0].blocks.indexOf(paragraph);
    const newParagraph: ShallowMutableContentModelParagraph = createParagraph(
        false /*isImplicit*/,
        { ...paragraph.format, ...newParaFormat },
        paragraph.segmentFormat
    );
    transferFragmentationBoundaries(paragraph.format, newParagraph.format, 'split');

    if (segmentIndex >= 0) {
        newParagraph.segments = paragraph.segments.splice(segmentIndex);
    }

    if (paraIndex >= 0) {
        mutateBlock(path[0]).blocks.splice(paraIndex + 1, 0, newParagraph);
    }

    const listItemIndex = getClosestAncestorBlockGroupIndex(
        path,
        ['ListItem'],
        ['FormatContainer', 'TableCell']
    );
    const listItem = path[listItemIndex] as ContentModelListItem;

    if (listItem) {
        const listParent = listItemIndex >= 0 ? path[listItemIndex + 1] : null;
        const blockIndex = listParent ? listParent.blocks.indexOf(listItem) : -1;

        if (blockIndex >= 0 && listParent) {
            const newListItem = createListItem(listItem.levels, listItem.formatHolder.format);

            if (paraIndex >= 0) {
                newListItem.blocks = listItem.blocks.splice(paraIndex + 1);
            }

            if (blockIndex >= 0) {
                mutateBlock(listParent).blocks.splice(blockIndex + 1, 0, newListItem);
            }

            path[listItemIndex] = newListItem;
        }
    }

    markerPosition.paragraph = newParagraph;

    return newParagraph;
}

function insertDivider(
    markerPosition: InsertPoint,
    divider: ContentModelDivider,
    isStandaloneDivider: boolean
) {
    const { path } = markerPosition;
    const listItemIndex = isStandaloneDivider
        ? getClosestAncestorBlockGroupIndex(path, ['ListItem'], ['TableCell'])
        : -1;
    const listItem = path[listItemIndex];
    const listParent = path[listItemIndex + 1];
    const blockIndex =
        listItem && listParent ? listParent.blocks.indexOf(listItem as ContentModelListItem) : -1;

    if (blockIndex >= 0) {
        // Insert before the list item so the list is split without splitting the item content
        mutateBlock(listParent).blocks.splice(blockIndex, 0, divider);
    } else {
        // Mixed source content must keep its order, so insert at the marker
        insertBlock(markerPosition, divider);
    }
}

function insertBlock(markerPosition: InsertPoint, block: ContentModelBlock) {
    const { path } = markerPosition;
    const newParaFormat = block.blockType !== 'Paragraph' ? {} : block.format;
    const newPara = splitParagraph(markerPosition, newParaFormat);
    const blockIndex = path[0].blocks.indexOf(newPara);

    if (blockIndex >= 0) {
        mutateBlock(path[0]).blocks.splice(blockIndex, 0, block);
    }
}

function applyDefaultFormat(
    group: ReadonlyContentModelBlockGroup,
    format: ContentModelSegmentFormat,
    applyDefaultFormatOption: MergeFormatTypes,
    preserveParagraphDecorator?: boolean
) {
    group.blocks.forEach(block => {
        mergeBlockFormat(applyDefaultFormatOption, block);

        switch (block.blockType) {
            case 'BlockGroup':
                if (block.blockGroupType == 'ListItem') {
                    mutateBlock(block).formatHolder.format = mergeSegmentFormat(
                        applyDefaultFormatOption,
                        format,
                        block.formatHolder.format
                    );
                }
                applyDefaultFormat(
                    block,
                    format,
                    applyDefaultFormatOption,
                    preserveParagraphDecorator
                );
                break;

            case 'Table':
                block.rows.forEach(row =>
                    row.cells.forEach(cell => {
                        applyDefaultFormat(
                            cell,
                            format,
                            applyDefaultFormatOption,
                            preserveParagraphDecorator
                        );
                    })
                );
                break;

            case 'Paragraph':
                const paragraphFormat = block.decorator?.format || {};
                const paragraph = mutateBlock(block);
                const paragraphTargetFormat =
                    applyDefaultFormatOption === 'keepSourceEmphasisFormat' &&
                    preserveParagraphDecorator
                        ? { ...format, ...paragraphFormat }
                        : format;

                if (paragraph.segmentFormat) {
                    paragraph.segmentFormat = mergeSegmentFormat(
                        applyDefaultFormatOption,
                        paragraphTargetFormat,
                        { ...paragraphFormat, ...paragraph.segmentFormat }
                    );
                }

                paragraph.segments.forEach(segment => {
                    if (segment.segmentType == 'General') {
                        applyDefaultFormat(
                            segment,
                            format,
                            applyDefaultFormatOption,
                            preserveParagraphDecorator
                        );
                    }

                    segment.format = mergeSegmentFormat(
                        applyDefaultFormatOption,
                        paragraphTargetFormat,
                        {
                            ...paragraphFormat,
                            ...segment.format,
                        }
                    );

                    if (segment.link) {
                        segment.link.format = mergeLinkFormat(
                            applyDefaultFormatOption,
                            format,
                            segment.link.format
                        );
                    }
                });

                if (
                    applyDefaultFormatOption === 'keepSourceEmphasisFormat' &&
                    !preserveParagraphDecorator
                ) {
                    delete paragraph.decorator;
                }
                break;
        }
    });
}

function mergeBlockFormat(applyDefaultFormatOption: string, block: ReadonlyContentModelBlock) {
    if (applyDefaultFormatOption == 'keepSourceEmphasisFormat' && block.format.backgroundColor) {
        delete mutateBlock(block).format.backgroundColor;
    }
}

/**
 * Hyperlink format type definition only contains backgroundColor and underline.
 * So create a minimum object with the styles supported in Hyperlink to be used in merge.
 */
function getSegmentFormatInLinkFormat(
    targetFormat: ContentModelSegmentFormat
): ContentModelSegmentFormat {
    const result: ContentModelHyperLinkFormat = {};
    if (targetFormat.backgroundColor) {
        result.backgroundColor = targetFormat.backgroundColor;
    }
    if (targetFormat.underline) {
        result.underline = targetFormat.underline;
        if (targetFormat.underlineStyle) {
            result.underlineStyle = targetFormat.underlineStyle;
        }
        if (targetFormat.underlineColor) {
            result.underlineColor = targetFormat.underlineColor;
        }
    }

    return result;
}

function mergeLinkFormat(
    applyDefaultFormatOption: MergeFormatTypes,
    targetFormat: ContentModelSegmentFormat,
    sourceFormat: ContentModelHyperLinkFormat
) {
    switch (applyDefaultFormatOption) {
        case 'mergeAll':
        case 'preferSource':
            return { ...getSegmentFormatInLinkFormat(targetFormat), ...sourceFormat };
        case 'keepSourceEmphasisFormat':
            return {
                // Hyperlink segment format contains other attributes such as LinkFormat
                // so we have to retain them
                ...getFormatWithoutSegmentFormat(sourceFormat),
                // Link format only have Text color, background color, Underline, but only
                // text color + background color should be merged from the target
                ...getSegmentFormatInLinkFormat(targetFormat),
                // Get the semantic format of the source
                ...getSemanticFormat(sourceFormat),
                // The text color of the hyperlink should not be merged and
                // we should always retain the source text color
                ...getHyperlinkTextColor(sourceFormat),
            };
        case 'preferTarget':
            return { ...sourceFormat, ...getSegmentFormatInLinkFormat(targetFormat) };
    }
}

function mergeSegmentFormat(
    applyDefaultFormatOption: MergeFormatTypes,
    targetFormat: ContentModelSegmentFormat,
    sourceFormat: ContentModelSegmentFormat
): ContentModelSegmentFormat {
    switch (applyDefaultFormatOption) {
        case 'mergeAll':
        case 'preferSource':
            return { ...targetFormat, ...sourceFormat };
        case 'preferTarget':
            return { ...sourceFormat, ...targetFormat };
        case 'keepSourceEmphasisFormat':
            return {
                ...getFormatWithoutSegmentFormat(sourceFormat),
                ...targetFormat,
                ...getSemanticFormat(sourceFormat),
            };
    }
}

function getSemanticFormat(segmentFormat: ContentModelSegmentFormat): ContentModelSegmentFormat {
    const result: ContentModelSegmentFormat = {};

    if (segmentFormat.lang !== undefined) {
        result.lang = segmentFormat.lang;
    }

    if (typeof segmentFormat.spellCheck == 'boolean') {
        result.spellCheck = segmentFormat.spellCheck;
    }

    if (segmentFormat.textTransform) {
        result.textTransform = segmentFormat.textTransform;
    }

    if (segmentFormat.fontVariantCaps) {
        result.fontVariantCaps = segmentFormat.fontVariantCaps;
    }

    if (segmentFormat.textOffset) {
        result.textOffset = segmentFormat.textOffset;
    }

    const { fontWeight, italic, underline, strikethrough } = segmentFormat;

    if (fontWeight && fontWeight != 'normal') {
        result.fontWeight = fontWeight;
    }
    if (italic) {
        result.italic = italic;
    }
    if (underline) {
        result.underline = underline;
        if (segmentFormat.underlineStyle) {
            result.underlineStyle = segmentFormat.underlineStyle;
        }
        if (segmentFormat.underlineColor) {
            result.underlineColor = segmentFormat.underlineColor;
        }
    }
    if (strikethrough) {
        result.strikethrough = strikethrough;
        if (segmentFormat.strikethroughStyle) {
            result.strikethroughStyle = segmentFormat.strikethroughStyle;
        }
        if (segmentFormat.strikethroughColor) {
            result.strikethroughColor = segmentFormat.strikethroughColor;
        }
    }

    return result;
}

/**
 * Segment format can also contain other type of metadata, for example in Images/Hyperlink,
 * we want to preserve these properties when merging format
 */
function getFormatWithoutSegmentFormat(
    sourceFormat: ContentModelSegmentFormat
): ContentModelSegmentFormat {
    const resultFormat = {
        ...sourceFormat,
    };
    KeysOfSegmentFormat.forEach(key => delete resultFormat[key]);
    return resultFormat;
}

function getHyperlinkTextColor(sourceFormat: ContentModelHyperLinkFormat) {
    const result: ContentModelHyperLinkFormat = {};
    if (sourceFormat.textColor) {
        result.textColor = sourceFormat.textColor;
    }

    return result;
}

function getTargetColIndex(
    table: ReadonlyContentModelTable,
    rowIndex: number,
    startColIndex: number,
    offset: number
): number {
    const row = table.rows[rowIndex];
    if (!row) {
        return startColIndex + offset;
    }

    if (offset === 0) {
        return startColIndex;
    }

    let targetColIndex = startColIndex;
    let logicalCellsToSkip = offset;

    while (logicalCellsToSkip > 0) {
        targetColIndex++;

        if (targetColIndex >= row.cells.length) {
            logicalCellsToSkip--;
        } else if (!row.cells[targetColIndex].spanLeft) {
            logicalCellsToSkip--;
        }
    }

    return targetColIndex;
}

function getTargetRowIndex(
    table: ReadonlyContentModelTable,
    startRowIndex: number,
    offset: number,
    colIndex: number
): number {
    if (offset === 0) {
        return startRowIndex;
    }

    let targetRowIndex = startRowIndex;
    let logicalRowsToSkip = offset;

    while (logicalRowsToSkip > 0) {
        targetRowIndex++;

        if (targetRowIndex >= table.rows.length) {
            logicalRowsToSkip--;
        } else if (!table.rows[targetRowIndex]?.cells[colIndex]?.spanAbove) {
            logicalRowsToSkip--;
        }
    }

    return targetRowIndex;
}
