import { findListItemsInSameThread } from './findListItemsInSameThread';
import {
    getFirstSelectedListItem,
    mutateBlock,
    updateListMetadata,
} from 'roosterjs-content-model-dom';
import type { ReadonlyContentModelDocument } from 'roosterjs-content-model-types';

/**
 * Set a literal marker for the current bulleted list thread at the current nesting level.
 * @param model The model document
 * @param marker Literal marker text, including any desired spacing.
 * @returns Whether a bulleted list was found
 */
export function setModelCustomListStyle(model: ReadonlyContentModelDocument, marker: string) {
    const listItem = getFirstSelectedListItem(model);
    const levelIndex = listItem ? listItem.levels.length - 1 : -1;

    if (!listItem || listItem.levels[levelIndex]?.listType != 'UL') {
        return false;
    }

    const listStyleType =
        '"' +
        marker.replace(/["\\\n\r\f]/g, character => {
            return '\\' + character.charCodeAt(0).toString(16) + ' ';
        }) +
        '"';

    findListItemsInSameThread(model, listItem).forEach(item => {
        const mutableItem = mutateBlock(item);
        const level = mutableItem.levels[levelIndex];

        updateListMetadata(level, metadata => {
            const result = { ...metadata };

            delete result.unorderedStyleType;
            delete result.applyListStyleFromLevel;

            return result;
        });
        level.format.listStyleType = listStyleType;

        // A built-in string marker or imported LI style would otherwise override the list.
        if (mutableItem.levels.length == levelIndex + 1) {
            delete mutableItem.format.listStyleType;
        }
    });

    return true;
}
