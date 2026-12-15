import { getListNumber } from '../../modelApi/list/getListAnnounceData';
import { isInExpectedType, setListType, shouldIgnoreBlock } from '../../modelApi/list/setListType';
import { setModelListStyle } from '../../modelApi/list/setModelListStyle';
import {
    getSelectedListItems,
    setSelectedListItemsStyle,
    setSelectedListItemsStyleFromBlocks,
} from '../../modelApi/list/setSelectedListItemsStyle';
import {
    getOperationalBlocks,
    getSelectedSegments,
    isBlockGroupOfType,
    mutateBlock,
} from 'roosterjs-content-model-dom';
import type {
    IEditor,
    ListMetadataFormat,
    ReadonlyContentModelDocument,
    ReadonlyContentModelListItem,
    ReadonlyOperationalBlocks,
} from 'roosterjs-content-model-types';

/**
 * Ensure selected blocks are lists of the given type, then style them.
 * @param editor The editor to operate on
 * @param listType The type of list to create: 'UL' for bullets, 'OL' for numbering
 * @param style The list style to apply
 * @param removeMargins true to remove margins when creating lists, false to keep margins @default false
 */
export function toggleListWithStyles(
    editor: IEditor,
    listType: 'UL' | 'OL',
    style: ListMetadataFormat,
    removeMargins: boolean = false
) {
    editor.focus();

    editor.formatContentModel(
        (model, context) => {
            const selectedSegments = getSelectedSegments(model, false /*includingFormatHolder*/);
            const isCollapsed =
                selectedSegments.length == 1 &&
                selectedSegments[0].segmentType == 'SelectionMarker';
            const selectedBlocks = getOperationalBlocks<ReadonlyContentModelListItem>(
                model,
                ['ListItem'],
                []
            );
            const levelCount = getTargetLevelCount(selectedBlocks);
            const listTypeChanged =
                !isSelectionInListType(selectedBlocks, listType, levelCount) &&
                setListType(model, listType, removeMargins, false /*toggle*/, levelCount);

            if (listTypeChanged) {
                context.newPendingFormat = 'preserve';

                if (listType == 'OL' && !isCollapsed) {
                    continueSelectedListNumbering(model, levelCount);
                }
            }

            const styleApplied = isCollapsed
                ? setModelListStyle(model, style)
                : listTypeChanged
                ? setSelectedListItemsStyle(model, style, levelCount)
                : setSelectedListItemsStyleFromBlocks(selectedBlocks, style, levelCount);

            return styleApplied || listTypeChanged;
        },
        {
            apiName: 'toggleListWithStyles',
        }
    );
}

function getTargetLevelCount(
    selectedBlocks: readonly ReadonlyOperationalBlocks<ReadonlyContentModelListItem>[]
) {
    let result = 0;

    selectedBlocks.forEach(({ block, parent }) => {
        const levelCount = isBlockGroupOfType<ReadonlyContentModelListItem>(block, 'ListItem')
            ? block.levels.length
            : selectedBlocks.length == 1 ||
              !shouldIgnoreBlock(block) ||
              parent.blockGroupType == 'TableCell'
            ? 1
            : 0;

        if (levelCount > 0 && (result == 0 || levelCount < result)) {
            result = levelCount;
        }
    });

    return result;
}

function continueSelectedListNumbering(model: ReadonlyContentModelDocument, levelCount: number) {
    let previousItem: ReadonlyContentModelListItem | undefined;

    getSelectedListItems(model).forEach(item => {
        const level = item.levels[levelCount - 1];

        if (item.levels.length != levelCount || !level || level.format.displayForDummyItem) {
            return;
        }

        if (previousItem && level.format.startNumberOverride !== undefined) {
            mutateBlock(item).levels[levelCount - 1].format.startNumberOverride =
                getListNumber(model, previousItem) + 1;
        }

        previousItem = item;
    });
}

/**
 * Check whether the selection already contains a list of the given type and no other blocks need converting.
 * Selected list items deeper than the given level count are ignored.
 * An empty paragraph inside a table cell still needs converting.
 */
function isSelectionInListType(
    selectedBlocks: readonly ReadonlyOperationalBlocks<ReadonlyContentModelListItem>[],
    listType: 'UL' | 'OL',
    levelCount: number
) {
    const targetBlocks = selectedBlocks.filter(
        ({ block }) =>
            !isBlockGroupOfType<ReadonlyContentModelListItem>(block, 'ListItem') ||
            block.levels.length <= levelCount
    );

    return (
        targetBlocks.some(({ block }) => isBlockGroupOfType(block, 'ListItem')) &&
        targetBlocks.every(
            ({ block, parent }) =>
                (parent.blockGroupType != 'TableCell' || isBlockGroupOfType(block, 'ListItem')) &&
                isInExpectedType(block, listType)
        )
    );
}
