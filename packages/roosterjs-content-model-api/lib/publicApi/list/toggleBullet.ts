import { findListItemsInSameThread } from '../../modelApi/list/findListItemsInSameThread';
import { setListType, shouldIgnoreBlock } from '../../modelApi/list/setListType';
import {
    getOperationalBlocks,
    isBlockGroupOfType,
    mutateBlock,
    updateListMetadata,
} from 'roosterjs-content-model-dom';
import type {
    FormatContentModelContext,
    IEditor,
    ListMetadataFormat,
    ReadonlyContentModelDocument,
    ReadonlyContentModelListItem,
} from 'roosterjs-content-model-types';

/**
 * Toggle bullet list type
 * - When there are some blocks not in bullet list, set all blocks to the given type
 * - When all blocks are already in bullet list, turn off / outdent their list type
 * - When style is supplied, ensure bullets exist and style every selected list thread without toggling off
 * @param editor The editor to operate on
 * @param removeMargins true to remove margins, false to keep margins @default false
 * @param style Optional list style to apply instead of toggling bullets off. Unselected items in the same list threads are also styled.
 */
export function toggleBullet(
    editor: IEditor,
    removeMargins: boolean = false,
    style?: ListMetadataFormat
) {
    editor.focus();

    editor.formatContentModel(
        (model, context) => {
            if (style !== undefined) {
                return applyBulletedListStyle(model, context, style, removeMargins);
            }

            context.newPendingFormat = 'preserve';

            return setListType(model, 'UL', removeMargins);
        },
        {
            apiName: 'toggleBullet',
        }
    );
}

function applyBulletedListStyle(
    model: ReadonlyContentModelDocument,
    context: FormatContentModelContext,
    style: ListMetadataFormat,
    removeMargins: boolean
) {
    const selectedBlocks = getOperationalBlocks<ReadonlyContentModelListItem>(
        model,
        ['ListItem'],
        []
    );
    const hasListItem = selectedBlocks.some(({ block }) => isBlockGroupOfType(block, 'ListItem'));
    const isInBulletList =
        hasListItem &&
        selectedBlocks.every(({ block }) =>
            isBlockGroupOfType<ReadonlyContentModelListItem>(block, 'ListItem')
                ? block.levels[block.levels.length - 1]?.listType == 'UL'
                : shouldIgnoreBlock(block)
        );
    let listTypeChanged = false;

    if (!isInBulletList) {
        context.newPendingFormat = 'preserve';
        listTypeChanged = setListType(model, 'UL', removeMargins);
    }

    const levelsToStyle = new Map<ReadonlyContentModelListItem, Set<number>>();

    getOperationalBlocks<ReadonlyContentModelListItem>(model, ['ListItem'], []).forEach(
        ({ block }) => {
            if (isBlockGroupOfType<ReadonlyContentModelListItem>(block, 'ListItem')) {
                const levelIndex = block.levels.length - 1;

                if (!levelsToStyle.get(block)?.has(levelIndex)) {
                    findListItemsInSameThread(model, block).forEach(item => {
                        const levels = levelsToStyle.get(item) || new Set<number>();
                        levels.add(levelIndex);
                        levelsToStyle.set(item, levels);
                    });
                }
            }
        }
    );

    levelsToStyle.forEach((indices, item) => {
        const levels = mutateBlock(item).levels;

        indices.forEach(index => {
            const level = levels[index];

            if (level) {
                updateListMetadata(level, metadata => {
                    const result: ListMetadataFormat = { ...metadata, ...style };

                    if (style.customBullet !== undefined) {
                        delete result.unorderedStyleType;
                    } else if (style.unorderedStyleType !== undefined) {
                        delete result.customBullet;
                    }

                    return result;
                });
            }
        });
    });

    return levelsToStyle.size > 0 || listTypeChanged;
}
