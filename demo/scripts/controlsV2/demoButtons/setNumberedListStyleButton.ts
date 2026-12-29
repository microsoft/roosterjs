import { applyCustomMarker, CustomMarkerKey } from './customListMarker';
import { NumberingListType } from 'roosterjs-content-model-dom';
import { setListWithStyles } from 'roosterjs-content-model-api';
import type { CustomMarkerStringKey } from './customListMarker';
import type { RibbonButton } from 'roosterjs-react';

const dropDownMenuItems = {
    [NumberingListType.Decimal]: 'Decimal',
    [NumberingListType.DecimalDash]: 'DecimalDash',
    [NumberingListType.DecimalParenthesis]: 'DecimalParenthesis',
    [NumberingListType.DecimalDoubleParenthesis]: 'DecimalDoubleParenthesis',
    [NumberingListType.LowerAlpha]: 'LowerAlpha',
    [NumberingListType.LowerAlphaParenthesis]: 'LowerAlphaParenthesis',
    [NumberingListType.LowerAlphaDoubleParenthesis]: 'LowerAlphaDoubleParenthesis',
    [NumberingListType.LowerAlphaDash]: 'LowerAlphaDash',
    [NumberingListType.UpperAlpha]: 'UpperAlpha',
    [NumberingListType.UpperAlphaParenthesis]: 'UpperAlphaParenthesis',
    [NumberingListType.UpperAlphaDoubleParenthesis]: 'UpperAlphaDoubleParenthesis',
    [NumberingListType.UpperAlphaDash]: 'UpperAlphaDash',
    [NumberingListType.LowerRoman]: 'LowerRoman',
    [NumberingListType.LowerRomanParenthesis]: 'LowerRomanParenthesis',
    [NumberingListType.LowerRomanDoubleParenthesis]: 'LowerRomanDoubleParenthesis',
    [NumberingListType.LowerRomanDash]: 'LowerRomanDash',
    [NumberingListType.UpperRoman]: 'UpperRoman',
    [NumberingListType.UpperRomanParenthesis]: 'UpperRomanParenthesis',
    [NumberingListType.UpperRomanDoubleParenthesis]: 'UpperRomanDoubleParenthesis',
    [NumberingListType.UpperRomanDash]: 'UpperRomanDash',
    [CustomMarkerKey]: 'Set custom marker',
};

export const setNumberedListStyleButton: RibbonButton<
    'ribbonButtonNumberedListStyle' | CustomMarkerStringKey
> = {
    key: 'ribbonButtonNumberedListStyle',
    dropDownMenu: { items: dropDownMenuItems },
    unlocalizedText: 'Set ordered list style',
    iconName: 'NumberedList',
    onClick: (editor, key, strings, uiUtilities) => {
        if (key == CustomMarkerKey) {
            applyCustomMarker(editor, 'OL', strings, uiUtilities);
        } else {
            setListWithStyles(
                editor,
                'OL',
                { orderedStyleType: parseInt(key) },
                true /*removeMargins*/
            );
        }
    },
};
