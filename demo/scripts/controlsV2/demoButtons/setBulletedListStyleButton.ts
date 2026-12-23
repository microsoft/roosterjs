import { BulletListType } from 'roosterjs-content-model-dom';
import { createListWithStyles } from 'roosterjs-content-model-api';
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
};

export const setBulletedListStyleButton: RibbonButton<'ribbonButtonBulletedListStyle'> = {
    key: 'ribbonButtonBulletedListStyle',
    dropDownMenu: { items: dropDownMenuItems },
    unlocalizedText: 'Set unordered list style',
    iconName: 'BulletedList',
    onClick: (editor, key) => {
        createListWithStyles(
            editor,
            'UL',
            { unorderedStyleType: parseInt(key) },
            true /*removeMargins*/
        );
    },
};
