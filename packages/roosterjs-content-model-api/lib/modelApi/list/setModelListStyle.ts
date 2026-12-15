import { findListItemsInSameThread } from './findListItemsInSameThread';
import {
    getFirstSelectedListItem,
    mutateBlock,
    updateListMetadata,
} from 'roosterjs-content-model-dom';
import type {
    ListMetadataFormat,
    ReadonlyContentModelDocument,
    ReadonlyContentModelListItem,
} from 'roosterjs-content-model-types';

/**
 * Set style of list items with in same thread of current item
 * @param model The model document
 * @param style The style to set
 */
export function setModelListStyle(model: ReadonlyContentModelDocument, style: ListMetadataFormat) {
    const listItem = getFirstSelectedListItem(model);

    if (listItem) {
        const listItems = findListItemsInSameThread(model, listItem);

        applyListStyle(listItems, listItem.levels.length - 1, style);
    }
    return !!listItem;
}

/**
 * @internal
 * Merge the given style into the list metadata of the given level of each list item
 * @param listItems The list items to update
 * @param levelIndex The index of the list level to update
 * @param style The style to set
 */
export function applyListStyle(
    listItems: ReadonlyContentModelListItem[],
    levelIndex: number,
    style: ListMetadataFormat
) {
    listItems.forEach(listItem => {
        const level = mutateBlock(listItem).levels[levelIndex];

        if (level) {
            updateListMetadata(level, metadata => Object.assign({}, metadata, style));
        }
    });
}
