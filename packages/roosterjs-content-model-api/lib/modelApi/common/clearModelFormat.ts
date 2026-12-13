import { adjustWordSelection } from '../selection/adjustWordSelection';
import {
    applyTableFormat,
    extractSelectedBlocks,
    hasSectionColumns,
    copyFormat,
    createFormatContainer,
    getClosestAncestorBlockGroupIndex,
    iterateSelections,
    mutateBlock,
    mutateSegments,
    transferFragmentationBoundaries,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelSegmentFormat,
    LineBreakValue,
    HyphensValue,
    ContentModelTable,
    ContentModelTableCellFormat,
    ReadonlyContentModelBlock,
    ReadonlyContentModelBlockGroup,
    ReadonlyContentModelDocument,
    ReadonlyContentModelFormatContainer,
    ReadonlyContentModelListItem,
    ReadonlySelectable,
    ReadonlyTableSelectionContext,
    ShallowMutableContentModelBlock,
    ShallowMutableContentModelFormatContainer,
    ShallowMutableContentModelSegment,
    ShallowMutableContentModelTable,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function clearModelFormat(
    model: ReadonlyContentModelDocument,
    blocksToClear: [ReadonlyContentModelBlockGroup[], ShallowMutableContentModelBlock][],
    segmentsToClear: ShallowMutableContentModelSegment[],
    tablesToClear: [ContentModelTable, boolean][],
    lineBreakDefault?: LineBreakValue,
    hyphensDefault?: HyphensValue,
    clearedColumnBlocks: Set<ReadonlyContentModelBlock> = new Set()
): boolean {
    let pendingStructureChange = false;
    const kerningResets = new Set<ShallowMutableContentModelSegment>();
    const selectedColumnBlocks = new Set<ReadonlyContentModelBlock>();

    iterateSelections(
        model,
        (path, tableContext, block, segments) => {
            const inheritedKerning = path.some(
                group =>
                    'format' in group &&
                    group.format &&
                    (('nativeKerningThresholdPt' in group.format &&
                        group.format.nativeKerningThresholdPt !== undefined) ||
                        ('fontKerning' in group.format && group.format.fontKerning !== undefined))
            );
            path.forEach(group => {
                if (
                    group.blockGroupType == 'General' &&
                    group.isSelected &&
                    group.format.rubyAlign
                ) {
                    delete mutateBlock(group).format.rubyAlign;
                }
                if (group.blockGroupType == 'General' && group.isSelected) {
                    const format = mutateBlock(group).format;
                    delete format.nativeLigatures;
                    delete format.nativeNumberForm;
                    delete format.nativeNumberSpacing;
                    delete format.nativeContextualAlternates;
                    delete format.nativeStylisticSets;
                    delete format.nativeKerningThresholdPt;
                    delete format.fontKerning;
                    delete format.fontFeatureSettings;
                    delete format.fontVariantLigatures;
                    delete format.fontVariantNumeric;
                    delete format.fontVariantAlternates;
                    delete format.fontVariationSettings;
                }
            });
            if (segments) {
                if (block?.blockType == 'Paragraph') {
                    const [, mutableSegments] = mutateSegments(block, segments);

                    mutableSegments.forEach(segment => {
                        if (
                            inheritedKerning ||
                            segment.format.nativeKerningThresholdPt !== undefined ||
                            segment.format.fontKerning !== undefined
                        ) {
                            kerningResets.add(segment);
                        }
                    });
                    segmentsToClear.push(...mutableSegments);
                } else if (
                    path[0].blockGroupType == 'ListItem' &&
                    segments.length == 1 &&
                    path[0].formatHolder == segments[0]
                ) {
                    segmentsToClear.push(mutateBlock(path[0]).formatHolder);
                }
            }

            if (block) {
                blocksToClear.push([path, mutateBlock(block)]);
            } else if (tableContext) {
                clearTableCellFormat(tableContext, tablesToClear);
                if (tableContext.isWholeTableSelected && hasColumnScope(path)) {
                    selectedColumnBlocks.add(tableContext.table);
                }
            }
        },
        {
            // When there is a default format to apply, we know how to handle segment format under list.
            // So no need to clear format of list number.
            // Otherwise, we will clear all format of selected text. And since they are under LI tag, we
            // also need to clear the format of LI (format holder) so that the format is really cleared
            includeListFormatHolder: model.format ? 'never' : 'anySegment',
        }
    );

    const marker = segmentsToClear[0];

    // 2. If selection is collapsed, add selection to whole word to clear if any
    if (
        blocksToClear.length == 1 &&
        isOnlySelectionMarkerSelected(blocksToClear[0][1]) &&
        blocksToClear.length == 1
    ) {
        segmentsToClear.splice(0, segmentsToClear.length, ...adjustWordSelection(model, marker));
        pendingStructureChange = clearListFormat(blocksToClear[0][0]) || pendingStructureChange;
    } else if (blocksToClear.length > 1 || blocksToClear.some(x => isWholeBlockSelected(x[1]))) {
        // 2. If a full block or multiple blocks are selected, clear block format
        for (let i = blocksToClear.length - 1; i >= 0; i--) {
            const [path, block] = blocksToClear[i];

            clearBlockFormat(path, block);
            pendingStructureChange = clearListFormat(path) || pendingStructureChange;
            if (hasColumnScope(path)) {
                selectedColumnBlocks.add(block);
                clearedColumnBlocks.add(block);
            } else if (!clearedColumnBlocks.has(block)) {
                clearContainerFormat(path, block);
            }
        }
    }
    if (selectedColumnBlocks.size) {
        extractSelectedBlocks(model, selectedColumnBlocks, container =>
            hasSectionColumns(container.format)
        );
    }

    // 3. Finally clear format for segments
    clearSegmentsFormat(
        segmentsToClear,
        model.format,
        kerningResets,
        lineBreakDefault,
        hyphensDefault
    );

    // 4. Clear format for table if any
    createTablesFormat(tablesToClear);

    return pendingStructureChange;
}

function hasColumnScope(path: ReadonlyContentModelBlockGroup[]) {
    const cell = path.findIndex(group => group.blockGroupType == 'TableCell');
    return (cell < 0 ? path : path.slice(0, cell)).some(
        group => group.blockGroupType == 'FormatContainer' && hasSectionColumns(group.format)
    );
}

function createTablesFormat(tablesToClear: [ContentModelTable, boolean][]) {
    tablesToClear.forEach(x => {
        const [table, isWholeTableSelected] = x;
        table.rows.forEach(row => {
            if (isWholeTableSelected || row.cells.every(cell => cell.isSelected)) {
                delete row.format.breakInside;
            }
        });
        if (isWholeTableSelected) {
            const format = table.format;

            table.format = {
                useBorderBox: format.useBorderBox,
                borderCollapse: format.borderCollapse,
            };
            copyFormat(table.format, format, [
                'title',
                'summary',
                'borderSeparate',
                'borderSpacing',
                'cellSpacing',
                'tableLayout',
            ]);
        }

        applyTableFormat(table, undefined /*newFormat*/, true);
    });
}

function clearSegmentsFormat(
    segmentsToClear: ShallowMutableContentModelSegment[],
    defaultSegmentFormat: Readonly<ContentModelSegmentFormat> | undefined,
    kerningResets: Set<ShallowMutableContentModelSegment>,
    lineBreakDefault?: LineBreakValue,
    hyphensDefault?: HyphensValue
) {
    segmentsToClear.forEach(x => {
        const spellCheck = x.format.spellCheck;
        const textAutospace = x.format.textAutospace;
        const lineBreak = x.format.lineBreak;
        const hyphens = x.format.hyphens;
        const lang = defaultSegmentFormat?.lang ?? (x.format.lang !== undefined ? '' : undefined);
        x.format = { ...(defaultSegmentFormat || {}) };
        if (lineBreak !== undefined) {
            x.format.lineBreak = lineBreakDefault ?? lineBreak;
        }
        if (hyphens !== undefined) {
            x.format.hyphens = hyphensDefault ?? hyphens;
        }
        if (textAutospace && !x.format.textAutospace) {
            x.format.textAutospace = 'no-autospace';
        }
        if (
            kerningResets.has(x) &&
            x.format.nativeKerningThresholdPt === undefined &&
            x.format.fontKerning === undefined
        ) {
            x.format.fontKerning = 'auto';
        }

        if (lang !== undefined) {
            x.format.lang = lang;
        }

        if (typeof spellCheck == 'boolean') {
            x.format.spellCheck = spellCheck;
        }

        if (x.link) {
            delete x.link.format.textColor;
            delete x.link.format.underlineStyle;
            delete x.link.format.underlineColor;
        }

        delete x.code;
    });
}

function clearTableCellFormat(
    tableContext: ReadonlyTableSelectionContext | undefined,
    tablesToClear: [ShallowMutableContentModelTable, boolean][]
) {
    if (tableContext) {
        const { table, colIndex, rowIndex, isWholeTableSelected } = tableContext;
        const cell = table.rows[rowIndex].cells[colIndex];

        if (cell.isSelected) {
            const mutableCell = mutateBlock(cell);

            mutableCell.isHeader = false;
            const newFormat: ContentModelTableCellFormat = {};
            copyFormat(newFormat, cell.format, [
                'useBorderBox',
                'verticalAlign',
                'height',
                'width',
                'borderTop',
                'borderBottom',
                'borderLeft',
                'borderRight',
            ]);
            mutableCell.format = newFormat;
        }

        if (!tablesToClear.find(x => x[0] == table)) {
            tablesToClear.push([mutateBlock(table), isWholeTableSelected]);
        }
    }
}

function clearContainerFormat(
    path: ReadonlyContentModelBlockGroup[],
    block: ShallowMutableContentModelBlock
) {
    const containerPathIndex = getClosestAncestorBlockGroupIndex(
        path,
        ['FormatContainer'],
        ['TableCell']
    );

    if (containerPathIndex >= 0 && containerPathIndex < path.length - 1) {
        const container = mutateBlock(
            path[containerPathIndex] as ReadonlyContentModelFormatContainer
        );
        const containerIndex = path[containerPathIndex + 1].blocks.indexOf(container);
        const blockIndex = container.blocks.indexOf(block);

        if (blockIndex >= 0 && containerIndex >= 0) {
            const newContainer: ShallowMutableContentModelFormatContainer = createFormatContainer(
                container.tagName,
                container.format
            );
            transferFragmentationBoundaries(container.format, newContainer.format, 'split');

            container.blocks.splice(blockIndex, 1);
            newContainer.blocks = container.blocks.splice(blockIndex);

            mutateBlock(path[containerPathIndex + 1]).blocks.splice(
                containerIndex + 1,
                0,
                block,
                newContainer
            );
            if (container.format.float || container.format.display == 'flow-root') {
                const parent = mutateBlock(path[containerPathIndex + 1]);
                if (newContainer.blocks.length == 0) {
                    parent.blocks.splice(parent.blocks.indexOf(newContainer), 1);
                }
                if (container.blocks.length == 0) {
                    parent.blocks.splice(parent.blocks.indexOf(container), 1);
                }
            }
        }
    }
}

function clearListFormat(path: ReadonlyContentModelBlockGroup[]) {
    const listItem = path[getClosestAncestorBlockGroupIndex(path, ['ListItem'], ['TableCell'])] as
        | ReadonlyContentModelListItem
        | undefined;

    if (listItem) {
        mutateBlock(listItem).levels = [];

        return true;
    } else {
        return false;
    }
}

function clearBlockFormat(
    path: ReadonlyContentModelBlockGroup[],
    block: ShallowMutableContentModelBlock
) {
    if (block.blockType == 'Divider') {
        const index = path[0].blocks.indexOf(block);

        if (index >= 0) {
            mutateBlock(path[0]).blocks.splice(index, 1);
        }
    } else if (block.blockType == 'Paragraph') {
        const inheritedWrapping = path.some(
            group =>
                group.blockGroupType == 'TableCell' &&
                group.format.overflowWrap &&
                group.format.overflowWrap != 'normal'
        );
        // Clearing a paragraph does not unwrap its cell; reset wrapping retained by that cell.
        block.format = inheritedWrapping ? { overflowWrap: 'normal' } : {};
        if (block.segmentFormat?.textAutospace) {
            block.segmentFormat = { ...block.segmentFormat };
            delete block.segmentFormat.textAutospace;
        }
        if (block.segmentFormat?.lineBreak) {
            block.segmentFormat = { ...block.segmentFormat };
            delete block.segmentFormat.lineBreak;
        }
        if (block.segmentFormat?.hyphens) {
            block.segmentFormat = { ...block.segmentFormat };
            delete block.segmentFormat.hyphens;
        }
        delete block.decorator;
    }
}

function isOnlySelectionMarkerSelected(block: ReadonlyContentModelBlock) {
    const segments = block.blockType == 'Paragraph' ? block.segments.filter(x => x.isSelected) : [];

    return segments.length == 1 && segments[0].segmentType == 'SelectionMarker';
}

function isWholeBlockSelected(block: ReadonlyContentModelBlock) {
    return (
        (block as ReadonlySelectable).isSelected ||
        (block.blockType == 'Paragraph' && block.segments.every(x => x.isSelected))
    );
}
