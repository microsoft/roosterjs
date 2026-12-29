import { setModelListStyle } from '../../modelApi/list/setModelListStyle';
import type { IEditor, ListMetadataFormat } from 'roosterjs-content-model-types';

/**
 * Set style of list items with in same thread of current item.
 * The style can be a preset list style, or a custom marker such as { customMarkerStyle: '★' }.
 * Setting a custom marker overrides the preset list style, setting a preset list style clears the custom marker,
 * and an empty customMarkerStyle removes the custom marker
 * @param editor The editor to operate on
 * @param style The target list item style to set
 */
export function setListStyle(editor: IEditor, style: ListMetadataFormat) {
    editor.focus();

    editor.formatContentModel(
        model => {
            return setModelListStyle(model, style);
        },
        {
            apiName: 'setListStyle',
        }
    );
}
