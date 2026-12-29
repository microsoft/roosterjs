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
 * Set style of list items with in same thread of current item.
 * The newest choice wins: setting customMarkerStyle overrides the preset list styles, and setting a preset
 * (orderedStyleType, unorderedStyleType or applyListStyleFromLevel: true) clears the custom marker.
 * An empty customMarkerStyle removes the custom marker, so the list falls back to its stored preset style,
 * or to the default style of its depth if there is none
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
                updateListMetadata(level, metadata =>
                    mergeListStyle(level.listType, metadata, style)
                );
            }
        });
    }
    return !!listItem;
}

function mergeListStyle(
    listType: 'OL' | 'UL',
    metadata: ListMetadataFormat | null,
    style: ListMetadataFormat
): ListMetadataFormat {
    const result: ListMetadataFormat = Object.assign({}, metadata, style);

    if (style.customMarkerStyle === undefined) {
        if (isPresetStyle(style)) {
            delete result.customMarkerStyle;
        }
    } else if (!style.customMarkerStyle) {
        delete result.customMarkerStyle;

        const presetStyle = listType == 'OL' ? result.orderedStyleType : result.unorderedStyleType;

        if (presetStyle === undefined) {
            // Without a preset, the list needs the default style of its depth, otherwise the marker would stay rendered
            result.applyListStyleFromLevel = true;
        }
    }

    return result;
}

function isPresetStyle(style: ListMetadataFormat) {
    return (
        typeof style.orderedStyleType == 'number' ||
        typeof style.unorderedStyleType == 'number' ||
        style.applyListStyleFromLevel === true
    );
}
