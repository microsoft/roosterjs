import { adjustListIndentation } from '../common/adjustIndentation';
import { splitSelectedParagraphByBr } from '../block/splitSelectedParagraphByBr';
import {
    copyFormat,
    createListItem,
    createListLevel,
    getOperationalBlocks,
    isBlockGroupOfType,
    ListFormats,
    ListFormatsToKeep,
    ListFormatsToMove,
    mutateBlock,
    normalizeContentModel,
    setParagraphNotImplicit,
    updateListMetadata,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelBlockFormat,
    ContentModelListLevel,
    ListMetadataFormat,
    ReadonlyContentModelBlock,
    ReadonlyContentModelBlockGroup,
    ReadonlyContentModelDocument,
    ReadonlyContentModelListItem,
    ReadonlyOperationalBlocks,
    ShallowMutableContentModelListItem,
} from 'roosterjs-content-model-types';

/**
 * Set a list type to content model. When all selected blocks already match, turn the list off
 * @param model the model document
 * @param listType the list type OL | UL
 * @param removeMargins true to remove margins, false to keep margins @default false
 */
export function setListType(
    model: ReadonlyContentModelDocument,
    listType: 'OL' | 'UL',
    removeMargins: boolean = false
) {
    const blocks = splitAndGetSelectedBlocks(model);
    const alreadyInExpectedType = blocks.every(({ block }) => isInExpectedType(block, listType));

    return updateBlocks(model, blocks, listType, removeMargins, item => {
        if (alreadyInExpectedType) {
            removeListLevel(item);
        } else {
            changeListType(item, listType);
        }
    });
}

/**
 * @internal
 * Make the selected blocks a list of the given type. List items that already match are left unchanged,
 * so unlike setListType, this never turns a list off
 * @param model the model document
 * @param listType the list type OL | UL
 * @param removeMargins true to remove margins, false to keep margins @default false
 */
export function ensureListType(
    model: ReadonlyContentModelDocument,
    listType: 'OL' | 'UL',
    removeMargins: boolean = false
) {
    const blocks = splitAndGetSelectedBlocks(model);

    return updateBlocks(model, blocks, listType, removeMargins, item => {
        if (!isInExpectedType(item, listType)) {
            changeListType(item, listType);
        }
    });
}

/**
 * @internal
 * Split the selected paragraphs at line breaks, then get the selected blocks. Content inside a list item is returned as that list item
 * @param model The model to process
 */
export function splitAndGetSelectedBlocks(model: ReadonlyContentModelDocument) {
    splitSelectedParagraphByBr(model);

    return getOperationalBlocks<ReadonlyContentModelListItem>(
        model,
        ['ListItem'],
        [] // Set stop types to be empty so we can find list items even cross the boundary of table, then we can always operation on the list item if any
    );
}

/**
 * @internal
 * Check if a selected block already has the given list type. Blocks that should be ignored count as matching
 * @param block The block to check
 * @param listType The expected list type
 */
export function isInExpectedType(block: ReadonlyContentModelBlock, listType: 'OL' | 'UL') {
    return isBlockGroupOfType<ReadonlyContentModelListItem>(block, 'ListItem')
        ? block.levels[block.levels.length - 1]?.listType == listType
        : shouldIgnoreBlock(block);
}

/**
 * @internal
 * Let the given list level use the default list style of its depth, and remove its custom marker if any,
 * since a custom marker is chosen for a list type and should not survive a change of the list type
 * @param level The list level to update
 */
export function setApplyListStyleFromLevel(level: ContentModelListLevel) {
    updateListMetadata(level, metadata => {
        const result: ListMetadataFormat = Object.assign({}, metadata, {
            applyListStyleFromLevel: true,
        });

        delete result.customMarkerStyle;

        return result;
    });
}

function updateBlocks(
    model: ReadonlyContentModelDocument,
    blocks: ReadonlyOperationalBlocks<ReadonlyContentModelListItem>[],
    listType: 'OL' | 'UL',
    removeMargins: boolean,
    updateListItem: (item: ReadonlyContentModelListItem) => void
) {
    let newListItems: ReadonlyContentModelListItem[] = [];

    blocks.forEach(({ block, parent }, blockIndex) => {
        if (isBlockGroupOfType<ReadonlyContentModelListItem>(block, 'ListItem')) {
            updateListItem(block);
        } else if (parent.blocks.indexOf(block) >= 0) {
            if (
                blocks.length == 1 ||
                !shouldIgnoreBlock(block) ||
                parent.blockGroupType == 'TableCell'
            ) {
                newListItems.push(
                    convertToListItem(block, parent, listType, removeMargins, blockIndex == 0)
                );
            } else {
                newListItems.forEach(x => (mutateBlock(x).levels[0].format.marginBottom = '0px'));
                newListItems = [];
            }
        }
    });

    normalizeContentModel(model);

    return blocks.length > 0;
}

function removeListLevel(item: ReadonlyContentModelListItem) {
    mutateBlock(item).levels.pop();

    if (item.blocks.length == 1) {
        setParagraphNotImplicit(item.blocks[0]);
    }

    // if the list item has margins or textAlign, we need to apply them to the block to preserve the indention and alignment
    item.blocks.forEach(x => {
        copyFormat<ContentModelBlockFormat>(x.format, item.format, ListFormats);
    });
}

function changeListType(item: ReadonlyContentModelListItem, listType: 'OL' | 'UL') {
    const { levels } = mutateBlock(item);
    const level = levels[levels.length - 1];

    if (level) {
        level.listType = listType;
        setApplyListStyleFromLevel(level);
    } else if (item.blocks.length == 1) {
        setParagraphNotImplicit(item.blocks[0]);
    }
}

function convertToListItem(
    block: ReadonlyContentModelBlock,
    parent: ReadonlyContentModelBlockGroup,
    listType: 'OL' | 'UL',
    removeMargins: boolean,
    isFirstSelectedBlock: boolean
): ReadonlyContentModelListItem {
    const index = parent.blocks.indexOf(block);
    const prevBlock = parent.blocks[index - 1];
    const continueNumbering =
        parent.blockGroupType == 'TableCell' ||
        !isFirstSelectedBlock ||
        (isBlockGroupOfType<ReadonlyContentModelListItem>(prevBlock, 'ListItem') &&
            prevBlock.levels[0]?.listType == 'OL');
    const level = createListLevel(listType, {
        startNumberOverride: continueNumbering ? undefined : 1,
        direction: block.format.direction,
        textAlign: block.format.textAlign,
        marginBottom: removeMargins ? '0px' : undefined,
        marginTop: removeMargins ? '0px' : undefined,
    });

    setApplyListStyleFromLevel(level);

    const segmentFormat = (block.blockType == 'Paragraph' && block.segments[0]?.format) || {};
    const newListItem: ShallowMutableContentModelListItem = createListItem(
        [level],
        // For list bullet, we only want to carry over these formats from segments:
        {
            fontFamily: segmentFormat.fontFamily,
            fontSize: segmentFormat.fontSize,
            textColor: segmentFormat.textColor,
        }
    );

    if (removeMargins) {
        newListItem.format.marginBottom = '0px';
        newListItem.format.marginTop = '0px';
    }

    setParagraphNotImplicit(block);

    const mutableBlock = mutateBlock(block);

    newListItem.blocks.push(mutableBlock);

    adjustListIndentation(newListItem);

    copyFormat<ContentModelBlockFormat>(
        newListItem.format,
        mutableBlock.format,
        ListFormatsToMove,
        true /*deleteOriginalFormat*/
    );
    copyFormat<ContentModelBlockFormat>(newListItem.format, mutableBlock.format, ListFormatsToKeep);

    mutateBlock(parent).blocks.splice(index, 1, newListItem);

    return newListItem;
}

/**
 * Check if a block should be ignored when deciding whether selected blocks are already in the expected list type
 * @param block The block to check
 */
function shouldIgnoreBlock(block: ReadonlyContentModelBlock) {
    switch (block.blockType) {
        case 'Table':
            return false;
        case 'Paragraph':
            return block.segments.every(
                x => x.segmentType == 'Br' || x.segmentType == 'SelectionMarker'
            );
        default:
            return true;
    }
}
