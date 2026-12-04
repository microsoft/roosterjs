import { setModelCustomListStyle } from '../../modelApi/list/setModelCustomListStyle';
import type { IEditor } from 'roosterjs-content-model-types';

/**
 * Set a literal marker for the current bulleted list thread at the current nesting level.
 * Numbered lists and paragraphs outside lists are unchanged. Nested markers are preserved.
 * Use setListStyle to replace the custom marker with a built-in list style.
 * @param editor The editor to operate on
 * @param marker Literal text, including emoji and any desired trailing spaces.
 * The caller must provide non-empty text without null characters.
 * This is not a CSS value; quotes and backslashes are escaped automatically.
 */
export function setCustomListStyle(editor: IEditor, marker: string) {
    editor.focus();

    editor.formatContentModel(model => setModelCustomListStyle(model, marker), {
        apiName: 'setCustomListStyle',
    });
}
