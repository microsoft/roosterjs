import { setListType } from '../../modelApi/list/setListType';
import { setModelListStyle } from '../../modelApi/list/setModelListStyle';
import type { IEditor, ListMetadataFormat } from 'roosterjs-content-model-types';

/**
 * Create a list with the given style from the selected blocks. Selected items of the other type are converted,
 * and a list that already has this type is restyled rather than turned off.
 * @param editor The editor to operate on
 * @param listType The type of list to create: 'UL' for bullets, 'OL' for numbering
 * @param style The list style to apply
 * @param removeMargins true to remove margins from new list items, false to keep them @default false
 */
export function createListWithStyles(
    editor: IEditor,
    listType: 'UL' | 'OL',
    style: ListMetadataFormat,
    removeMargins: boolean = false
) {
    editor.focus();

    editor.formatContentModel(
        (model, context) => {
            context.newPendingFormat = 'preserve';

            const result = setListType(model, listType, removeMargins, false /*toggle*/);

            setModelListStyle(model, { applyListStyleFromLevel: false, ...style });

            return result;
        },
        { apiName: 'createListWithStyles' }
    );
}
