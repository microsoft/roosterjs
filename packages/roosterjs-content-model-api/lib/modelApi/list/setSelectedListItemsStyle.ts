import { applyListStyle } from './setModelListStyle';
import { getOperationalBlocks, isBlockGroupOfType } from 'roosterjs-content-model-dom';
import type {
    ListMetadataFormat,
    ReadonlyContentModelDocument,
    ReadonlyContentModelListItem,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Set style of all selected list items, across list threads, at the level of the first selected list item.
 * Unselected list items are not changed.
 * @param model The model document
 * @param style The style to set
 * @returns True if any list item is selected, otherwise false
 */
export function setSelectedListItemsStyle(
    model: ReadonlyContentModelDocument,
    style: ListMetadataFormat
) {
    const selectedListItems = getSelectedListItems(model);
    const firstListItem = selectedListItems[0];

    if (firstListItem) {
        applyListStyle(selectedListItems, firstListItem.levels.length - 1, style);
    }

    return !!firstListItem;
}

/**
 * @internal
 * Get the selected list items, without crossing table cell boundaries
 * @param model The model document
 */
export function getSelectedListItems(
    model: ReadonlyContentModelDocument
): ReadonlyContentModelListItem[] {
    const selectedListItems: ReadonlyContentModelListItem[] = [];

    getOperationalBlocks<ReadonlyContentModelListItem>(model, ['ListItem'], ['TableCell']).forEach(
        ({ block }) => {
            if (isBlockGroupOfType<ReadonlyContentModelListItem>(block, 'ListItem')) {
                selectedListItems.push(block);
            }
        }
    );

    return selectedListItems;
}
