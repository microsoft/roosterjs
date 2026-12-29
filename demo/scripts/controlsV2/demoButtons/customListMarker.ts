import { setListWithStyles } from 'roosterjs-content-model-api';
import { showInputDialog } from 'roosterjs-react';
import type { IEditor } from 'roosterjs-content-model-types';
import type {
    CancelButtonStringKey,
    LocalizedStrings,
    OkButtonStringKey,
    UIUtilities,
} from 'roosterjs-react';

type GraphemeSegmenterConstructor = new (
    locales: string | undefined,
    options: { granularity: 'grapheme' }
) => { segment(input: string): Iterable<unknown> };

/**
 * Key of the drop down item and the dialog title that set a custom list marker
 */
export const CustomMarkerKey = 'ribbonButtonListStyleCustomMarker';

/**
 * Key of the label of the marker input in the custom marker dialog
 */
export const CustomMarkerLabelKey = 'ribbonButtonListStyleCustomMarkerLabel';

/**
 * Localizable string keys used by the custom marker dialog
 */
export type CustomMarkerStringKey =
    | typeof CustomMarkerKey
    | typeof CustomMarkerLabelKey
    | OkButtonStringKey
    | CancelButtonStringKey;

// Count what a user sees as characters, so an emoji such as ❤️ counts as one
function getCharacterCount(value: string): number {
    // Intl.Segmenter is not part of the TypeScript lib used by the demo, and older browsers don't have it
    const Segmenter = (Intl as { Segmenter?: GraphemeSegmenterConstructor }).Segmenter;

    return Segmenter
        ? Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(value)).length
        : Array.from(value).length;
}

/**
 * Ask for a single character, then set a list of the given type that uses it as the marker
 * @param editor The editor to operate on
 * @param listType The type of list to set
 * @param strings Localized strings of the dialog
 * @param uiUtilities UI utilities to render the dialog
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
                labelKey: CustomMarkerLabelKey,
                unlocalizedLabel: 'Marker character',
                initValue: '',
                autoFocus: true,
            },
        },
        strings
    ).then(values => {
        const marker = values?.marker.trim();

        if (marker && getCharacterCount(marker) == 1) {
            setListWithStyles(
                editor,
                listType,
                { customMarkerStyle: marker },
                true /*removeMargins*/
            );
        }
    });
}
