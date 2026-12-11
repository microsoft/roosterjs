import { applyListStyle } from './setModelListStyle';
import { getOperationalBlocks, isBlockGroupOfType, mutateBlock } from 'roosterjs-content-model-dom';
import type {
    ListMetadataFormat,
    ReadonlyContentModelBlockGroup,
    ReadonlyContentModelDocument,
    ReadonlyContentModelListItem,
    ReadonlyOperationalBlocks,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Set style of selected list items, across list threads, that have exactly the given number of list levels.
 * Deeper selected list items keep their own levels. When their parent list item is also selected, their
 * ancestor level is synced with the parent so they stay in the parent's list.
 * Unselected list items are not changed.
 * @param model The model document
 * @param style The style to set
 * @param levelCount Number of list levels of the list items to style
 * @returns True if any list item with the given number of levels is selected, otherwise false
 */
export function setSelectedListItemsStyle(
    model: ReadonlyContentModelDocument,
    style: ListMetadataFormat,
    levelCount: number
) {
    return setSelectedListItemsStyleFromBlocks(
        getOperationalBlocks<ReadonlyContentModelListItem>(model, ['ListItem'], []),
        style,
        levelCount
    );
}

/**
 * @internal
 * Style selected list items using operational blocks collected without stop types.
 * The collection must reflect the current model structure.
 * @param selectedBlocks The selected operational blocks
 * @param style The style to set
 * @param levelCount Number of list levels of the list items to style
 * @returns True if any list item with the given number of levels is selected, otherwise false
 */
export function setSelectedListItemsStyleFromBlocks(
    selectedBlocks: readonly ReadonlyOperationalBlocks<ReadonlyContentModelListItem>[],
    style: ListMetadataFormat,
    levelCount: number
) {
    const targetItems: ReadonlyContentModelListItem[] = [];
    const nestedItems: [ReadonlyContentModelListItem, ReadonlyContentModelListItem][] = [];
    let parentItem: ReadonlyContentModelListItem | undefined;
    let parentGroup: ReadonlyContentModelBlockGroup | undefined;

    selectedBlocks.forEach(({ block, parent }) => {
        if (!isBlockGroupOfType<ReadonlyContentModelListItem>(block, 'ListItem')) {
            parentItem = undefined;
        } else if (block.levels.length == levelCount) {
            targetItems.push(block);
            parentItem = block;
            parentGroup = parent;
        } else if (block.levels.length > levelCount && parentItem && parent == parentGroup) {
            nestedItems.push([block, parentItem]);
        } else if (block.levels.length < levelCount) {
            parentItem = undefined;
        }
    });

    applyListStyle(targetItems, levelCount - 1, style);

    nestedItems.forEach(([item, parent]) => {
        const parentLevel = parent.levels[levelCount - 1];
        const level = mutateBlock(item).levels[levelCount - 1];

        level.listType = parentLevel.listType;
        syncValue(level.dataset, parentLevel.dataset, 'editingInfo');
        syncValue(level.format, parentLevel.format, 'listStyleType');
    });

    return targetItems.length > 0;
}

function syncValue<T extends {}, K extends keyof T>(target: T, source: Readonly<T>, key: K) {
    if (source[key] === undefined) {
        delete target[key];
    } else {
        target[key] = source[key];
    }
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
