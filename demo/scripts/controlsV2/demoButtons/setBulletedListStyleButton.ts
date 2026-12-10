import { BulletListType } from 'roosterjs-content-model-dom';
import { showInputDialog } from 'roosterjs-react';
import { toggleBullet } from 'roosterjs-content-model-api';
import type { CancelButtonStringKey, OkButtonStringKey, RibbonButton } from 'roosterjs-react';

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

const CustomBulletKey = 'ribbonButtonBulletedListStyleCustom';

const dropDownMenuItems = {
    [BulletListType.Disc]: 'Disc',
    [BulletListType.Dash]: 'Dash',
    [BulletListType.Square]: 'Square',
    [BulletListType.ShortArrow]: 'ShortArrow',
    [BulletListType.LongArrow]: 'LongArrow',
    [BulletListType.UnfilledArrow]: 'UnfilledArrow',
    [BulletListType.Hyphen]: 'Hyphen',
    [BulletListType.Circle]: 'Circle',
    [CustomBulletKey]: 'Set custom bullet',
};

function getCharacterCount(value: string): number {
    return Intl.Segmenter
        ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(value))
              .length
        : Array.from(value).length;
}

export const setBulletedListStyleButton: RibbonButton<
    | 'ribbonButtonBulletedListStyle'
    | typeof CustomBulletKey
    | OkButtonStringKey
    | CancelButtonStringKey
> = {
    key: 'ribbonButtonBulletedListStyle',
    dropDownMenu: { items: dropDownMenuItems },
    unlocalizedText: 'Set unordered list style',
    iconName: 'BulletedList',
    onClick: (editor, key, strings, uiUtilities) => {
        if (key == CustomBulletKey) {
            showInputDialog(
                uiUtilities,
                CustomBulletKey,
                'Set custom bullet',
                {
                    bullet: {
                        labelKey: null,
                        unlocalizedLabel: 'Bullet character',
                        initValue: '',
                        autoFocus: true,
                    },
                },
                strings
            ).then(values => {
                const bullet = values?.bullet.trim();

                if (bullet && getCharacterCount(bullet) == 1) {
                    toggleBullet(editor, false, { customBullet: bullet });
                }
            });
        } else {
            toggleBullet(editor, false, { unorderedStyleType: parseInt(key) });
        }
    },
};
