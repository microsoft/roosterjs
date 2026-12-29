import { ensureListType } from '../../modelApi/list/setListType';
import { setModelListStyle } from '../../modelApi/list/setModelListStyle';
import type { IEditor, ListMetadataFormat } from 'roosterjs-content-model-types';

/**
 * Set a list with the given style on the selected blocks. Selected items of the other type are converted,
 * and a list that already has this type is restyled rather than turned off.
 * To use custom text as the marker of the list items, pass it as customMarkerStyle, for example
 * setListWithStyles(editor, 'UL', { customMarkerStyle: '★' }). On a numbered list, the marker replaces the numbers.
 * Changing the list type of an item clears its custom marker, unless this call sets a new one.
 * @param editor The editor to operate on
 * @param listType The type of list to set: 'UL' for bullets, 'OL' for numbering
 * @param style The list style to apply, either a preset list style or a custom marker
 * @param removeMargins true to remove margins from new list items, false to keep them @default false
 */
export function setListWithStyles(
    editor: IEditor,
    listType: 'UL' | 'OL',
    style: ListMetadataFormat,
    removeMargins: boolean = false
) {
    editor.focus();

    editor.formatContentModel(
        (model, context) => {
            context.newPendingFormat = 'preserve';

            const result = ensureListType(model, listType, removeMargins);

            setModelListStyle(model, { applyListStyleFromLevel: false, ...style });

            return result;
        },
        { apiName: 'setListWithStyles' }
    );
}
