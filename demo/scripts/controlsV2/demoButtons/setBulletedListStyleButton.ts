import { BulletListType, getFirstSelectedListItem } from 'roosterjs-content-model-dom';
import { setListType, setModelListStyle } from 'roosterjs-content-model-api';
import { showInputDialog } from 'roosterjs-react';
import type { IEditor, ListMetadataFormat } from 'roosterjs-content-model-types';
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

function applyBulletedListStyle(editor: IEditor, style: ListMetadataFormat) {
    editor.focus();
    editor.formatContentModel(
        (model, context) => {
            const listItem = getFirstSelectedListItem(model);
            const isInBulletList = listItem?.levels[listItem.levels.length - 1]?.listType == 'UL';
            let listTypeChanged = false;

            // Start a new bulleted list (or convert a numbered list) before applying the style
            if (!isInBulletList) {
                context.newPendingFormat = 'preserve';
                listTypeChanged = setListType(model, 'UL');
            }

            const styleApplied = setModelListStyle(model, style);

            return styleApplied || listTypeChanged;
        },
        {
            apiName: 'setBulletedListStyle',
        }
    );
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
                    applyBulletedListStyle(editor, { customBullet: bullet });
                }
            });
        } else {
            applyBulletedListStyle(editor, { unorderedStyleType: parseInt(key) });
        }
    },
};
