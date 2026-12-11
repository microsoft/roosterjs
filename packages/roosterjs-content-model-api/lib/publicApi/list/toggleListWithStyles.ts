import { getListNumber } from '../../modelApi/list/getListAnnounceData';
import { isInExpectedType, setListType } from '../../modelApi/list/setListType';
import { setModelListStyle } from '../../modelApi/list/setModelListStyle';
import {
    getSelectedListItems,
    setSelectedListItemsStyle,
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
} from 'roosterjs-content-model-types';

/**
 * Ensure selected blocks are lists of the given type, then style them.
 * Existing lists of the given type are not toggled off. With a collapsed selection, the whole thread is styled.
 * Otherwise all selected list items are styled, across list threads. When a range selection is converted to
 * numbering, selected lists that restart numbering keep their own thread but continue the previous numbering.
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
            const listTypeChanged =
                !isSelectionInListType(model, listType) &&
                setListType(model, listType, removeMargins, false /*toggle*/);

            if (listTypeChanged) {
                context.newPendingFormat = 'preserve';

                if (listType == 'OL' && !isCollapsed) {
                    continueSelectedListNumbering(model);
                }
            }

            const styleApplied = isCollapsed
                ? setModelListStyle(model, style)
                : setSelectedListItemsStyle(model, style);

            return styleApplied || listTypeChanged;
        },
        {
            apiName: 'toggleListWithStyles',
        }
    );
}

/**
 * Renumber selected numbered lists that restart after another selected item, so their numbering continues
 * from that item. They stay separate list threads.
 */
function continueSelectedListNumbering(model: ReadonlyContentModelDocument) {
    const listItems = getSelectedListItems(model);
    const levelLength = listItems[0]?.levels.length ?? 0;
    let previousItem: ReadonlyContentModelListItem | undefined;

    listItems.forEach(item => {
        const level = item.levels[levelLength - 1];

        if (item.levels.length != levelLength || !level || level.format.displayForDummyItem) {
            return;
        }

        if (previousItem && level.format.startNumberOverride !== undefined) {
            mutateBlock(item).levels[levelLength - 1].format.startNumberOverride =
                getListNumber(model, previousItem) + 1;
        }

        previousItem = item;
    });
}

/**
 * Check whether the selection already contains a list of the given type and no other blocks need converting.
 * An empty paragraph inside a table cell still needs converting.
 */
function isSelectionInListType(model: ReadonlyContentModelDocument, listType: 'UL' | 'OL') {
    const selectedBlocks = getOperationalBlocks<ReadonlyContentModelListItem>(
        model,
        ['ListItem'],
        []
    );

    return (
        selectedBlocks.some(({ block }) => isBlockGroupOfType(block, 'ListItem')) &&
        selectedBlocks.every(
            ({ block, parent }) =>
                (parent.blockGroupType != 'TableCell' || isBlockGroupOfType(block, 'ListItem')) &&
                isInExpectedType(block, listType)
        )
    );
}
