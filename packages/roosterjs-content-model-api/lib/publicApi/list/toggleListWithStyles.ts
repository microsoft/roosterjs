import { setListType } from '../../modelApi/list/setListType';
import { setModelListStyle } from '../../modelApi/list/setModelListStyle';
import type { IEditor, ListMetadataFormat } from 'roosterjs-content-model-types';

/**
 * Ensure selected blocks are lists of the given type, then style the first selected list thread.
 * Existing lists of the given type are not toggled off. Unselected items in the same thread are also styled.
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
            const listTypeChanged = setListType(model, listType, removeMargins, false /*toggle*/);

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
