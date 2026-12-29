import { applyCustomMarker, CustomMarkerKey } from './customListMarker';
import { BulletListType } from 'roosterjs-content-model-dom';
import { setListWithStyles } from 'roosterjs-content-model-api';
import type { CustomMarkerStringKey } from './customListMarker';
import type { RibbonButton } from 'roosterjs-react';

const dropDownMenuItems = {
    [BulletListType.Disc]: 'Disc',
    [BulletListType.Dash]: 'Dash',
    [BulletListType.Square]: 'Square',
    [BulletListType.ShortArrow]: 'ShortArrow',
    [BulletListType.LongArrow]: 'LongArrow',
    [BulletListType.UnfilledArrow]: 'UnfilledArrow',
    [BulletListType.Hyphen]: 'Hyphen',
    [BulletListType.Circle]: 'Circle',
    [CustomMarkerKey]: 'Set custom marker',
};

export const setBulletedListStyleButton: RibbonButton<
    'ribbonButtonBulletedListStyle' | CustomMarkerStringKey
> = {
    key: 'ribbonButtonBulletedListStyle',
    dropDownMenu: { items: dropDownMenuItems },
    unlocalizedText: 'Set unordered list style',
    iconName: 'BulletedList',
    onClick: (editor, key, strings, uiUtilities) => {
        if (key == CustomMarkerKey) {
            applyCustomMarker(editor, 'UL', strings, uiUtilities);
        } else {
            setListWithStyles(
                editor,
                'UL',
                { unorderedStyleType: parseInt(key) },
                true /*removeMargins*/
            );
        }
    },
};
