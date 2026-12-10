import { findListItemsInSameThread } from './findListItemsInSameThread';
import {
    getFirstSelectedListItem,
    mutateBlock,
    updateListMetadata,
} from 'roosterjs-content-model-dom';
import type {
    ListMetadataFormat,
    ReadonlyContentModelDocument,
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
        const levelIndex = listItem.levels.length - 1;

        listItems.forEach(listItem => {
            const level = mutateBlock(listItem).levels[levelIndex];

            if (level) {
                updateListMetadata(level, metadata => {
                    const result: ListMetadataFormat = Object.assign({}, metadata, style);

                    // The latest chosen style wins over the custom marker. A custom marker keeps
                    // orderedStyleType so it can still be used after the marker is replaced
                    if (style.customMarkerStyle !== undefined) {
                        delete result.unorderedStyleType;
                    } else if (
                        style.unorderedStyleType !== undefined ||
                        style.orderedStyleType !== undefined
                    ) {
                        delete result.customMarkerStyle;
                    }

                    return result;
                });
            }
        });
    }
    return !!listItem;
}
