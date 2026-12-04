import { setCustomListStyle } from 'roosterjs-content-model-api';
import { showInputDialog } from 'roosterjs-react';
import type { RibbonButton } from 'roosterjs-react';

/**
 * @internal
 * "Set custom list style" button on the paragraph ribbon
 */
export const setCustomListStyleButton: RibbonButton<
    'ribbonButtonCustomListStyle' | 'customListStyleDialogMarker'
> = {
    key: 'ribbonButtonCustomListStyle',
    unlocalizedText: 'Set custom list style',
    iconName: 'BulletedList',
    isDisabled: formatState => !formatState.isBullet,
    onClick: (editor, _, strings, uiUtilities) => {
        showInputDialog(
            uiUtilities,
            'ribbonButtonCustomListStyle',
            'Set custom list style',
            {
                marker: {
                    labelKey: 'customListStyleDialogMarker',
                    unlocalizedLabel: 'Marker (include any trailing spaces)',
                    initValue: '\u2605 ',
                    autoFocus: true,
                },
            },
            strings
        ).then(result => {
            editor.focus();

            if (result) {
                if (!result.marker || result.marker.indexOf('\0') >= 0) {
                    alert('Enter non-empty marker text without null characters.');
                } else {
                    setCustomListStyle(editor, result.marker);
                }
            }
        });
    },
};
