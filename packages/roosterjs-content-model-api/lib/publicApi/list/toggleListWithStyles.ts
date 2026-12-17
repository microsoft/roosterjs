import { isInExpectedType, setListType } from '../../modelApi/list/setListType';
import { setModelListStyle } from '../../modelApi/list/setModelListStyle';
import { splitSelectedParagraphByBr } from '../../modelApi/block/splitSelectedParagraphByBr';
import { getOperationalBlocks, isBlockGroupOfType } from 'roosterjs-content-model-dom';
import type {
    IEditor,
    ListMetadataFormat,
    ReadonlyContentModelListItem,
    ReadonlyOperationalBlocks,
} from 'roosterjs-content-model-types';

/**
 * Create or convert selected blocks to a list, then style the first selected list thread.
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
            let selectedBlocks = getOperationalBlocks<ReadonlyContentModelListItem>(
                model,
                ['ListItem'],
                []
            );
            let alreadyInList = isSelectionInListType(selectedBlocks, listType);

            if (selectedBlocks.length > 0 && !alreadyInList) {
                splitSelectedParagraphByBr(model);
                selectedBlocks = getOperationalBlocks<ReadonlyContentModelListItem>(
                    model,
                    ['ListItem'],
                    []
                );
                alreadyInList = isSelectionInListType(selectedBlocks, listType);
            }

            const listTypeChanged =
                selectedBlocks.length > 0 &&
                !alreadyInList &&
                setListType(model, listType, removeMargins);

            if (listTypeChanged) {
                context.newPendingFormat = 'preserve';
            }

            const styleApplied = setModelListStyle(model, style);

            return styleApplied || listTypeChanged;
        },
        {
            apiName: 'toggleListWithStyles',
        }
    );
}

function isSelectionInListType(
    selectedBlocks: readonly ReadonlyOperationalBlocks<ReadonlyContentModelListItem>[],
    listType: 'UL' | 'OL'
) {
    return (
        selectedBlocks.some(({ block }) => isBlockGroupOfType(block, 'ListItem')) &&
        selectedBlocks.every(({ block }) => isInExpectedType(block, listType))
    );
}
