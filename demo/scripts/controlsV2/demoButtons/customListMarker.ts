import { showInputDialog } from 'roosterjs-react';
import { toggleListWithStyles } from 'roosterjs-content-model-api';
import type { IEditor } from 'roosterjs-content-model-types';
import type {
    CancelButtonStringKey,
    LocalizedStrings,
    OkButtonStringKey,
    UIUtilities,
} from 'roosterjs-react';

declare global {
    namespace Intl {
        interface Segmenter {
            segment(input: string): Iterable<unknown>;
        }

        // Intl.Segmenter is not part of the TypeScript lib used by this project
        const Segmenter:
            | (new (locale?: string, options?: { granularity: 'grapheme' }) => Segmenter)
            | undefined;
    }
}

/**
 * Key of the drop down item that applies a custom list marker
 */
export const CustomMarkerKey = 'ribbonButtonListStyleCustomMarker';

/**
 * Localizable string keys used by the custom marker dialog
 */
export type CustomMarkerStringKey =
    | typeof CustomMarkerKey
    | OkButtonStringKey
    | CancelButtonStringKey;

function getCharacterCount(value: string): number {
    return Intl.Segmenter
        ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value))
              .length
        : Array.from(value).length;
}

/**
 * Ask for a single character marker, then apply it to a list of the given type
 */
export function applyCustomMarker(
    editor: IEditor,
    listType: 'UL' | 'OL',
    strings: LocalizedStrings<CustomMarkerStringKey> | undefined,
    uiUtilities: UIUtilities
) {
    showInputDialog(
        uiUtilities,
        CustomMarkerKey,
        'Set custom marker',
        {
            marker: {
                labelKey: null,
                unlocalizedLabel: 'Marker character',
                initValue: '',
                autoFocus: true,
            },
        },
        strings
    ).then(values => {
        const marker = values?.marker.trim();

        if (marker && getCharacterCount(marker) == 1) {
            toggleListWithStyles(editor, listType, { customMarkerStyle: marker });
        }
    });
}
