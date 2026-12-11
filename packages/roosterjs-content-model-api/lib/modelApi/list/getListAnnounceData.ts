import { findListItemsInSameThread } from './findListItemsInSameThread';
import {
    getAutoListStyleType,
    getClosestAncestorBlockGroupIndex,
    getListMetadata,
    getOrderedListNumberStr,
} from 'roosterjs-content-model-dom';
import type {
    AnnounceData,
    ContentModelListItem,
    ReadonlyContentModelBlockGroup,
    ReadonlyContentModelListItem,
} from 'roosterjs-content-model-types';

/**
 * Get announce data for list item
 * @param path Content model path that include the list item
 * @returns Announce data of current list item if any, or null
 */
export function getListAnnounceData(path: ReadonlyContentModelBlockGroup[]): AnnounceData | null {
    const index = getClosestAncestorBlockGroupIndex(path, ['ListItem'], ['TableCell']);

    if (index >= 0) {
        const listItem = path[index] as ContentModelListItem;
        const level = listItem.levels[listItem.levels.length - 1];

        if (!level || level.format.displayForDummyItem) {
            return null;
        } else if (level.listType == 'OL') {
            const listNumber = getListNumber(path[path.length - 1], listItem);
            const metadata = getListMetadata(level);
            const listStyle = getAutoListStyleType(
                'OL',
                metadata ?? {},
                listItem.levels.length - 1,
                level.format.listStyleType
            );

            return listStyle === undefined
                ? null
                : {
                      defaultStrings: 'announceListItemNumbering',
                      formatStrings: [getOrderedListNumberStr(listStyle, listNumber)],
                  };
        } else {
            return {
                defaultStrings: 'announceListItemBullet',
            };
        }
    } else {
        return null;
    }
}

/**
 * @internal
 * Get the displayed number of a numbered list item within its thread
 * @param group The block group to search the list thread in
 * @param listItem The list item to get the number of
 */
export function getListNumber(
    group: ReadonlyContentModelBlockGroup,
    listItem: ReadonlyContentModelListItem
) {
    const items = findListItemsInSameThread(group, listItem);
    let listNumber = 0;

    for (let i = 0; i < items.length; i++) {
        const item = items[i];

        if (listNumber == 0 && item.levels.length == listItem.levels.length) {
            listNumber = item.levels[item.levels.length - 1]?.format.startNumberOverride ?? 1;
        }

        if (item == listItem) {
            // Found current item, so break and return
            break;
        } else if (item.levels.length < listItem.levels.length) {
            // Found upper level item, reset list number
            listNumber = 0;
        } else if (item.levels.length > listItem.levels.length) {
            // Found deeper level item, skip
            continue;
        } else if (!item.levels[item.levels.length - 1].format.displayForDummyItem) {
            // Save level, and is not dummy, number plus one
            listNumber++;
        }
    }
    return listNumber;
}
