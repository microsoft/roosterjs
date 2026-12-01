import { setImageTextWrap } from 'roosterjs-content-model-api';
import type { RibbonButton } from 'roosterjs-react';

/**
 * @internal
 * "Inline with text" image text wrap button on the format ribbon
 */
export const imageTextWrapInlineButton: RibbonButton<'buttonNameImageTextWrapInline'> = {
    key: 'buttonNameImageTextWrapInline',
    unlocalizedText: 'Text wrap: In line with text',
    iconName: 'Photo2',
    isDisabled: formatState => !formatState.canAddImageAltText,
    onClick: editor => {
        setImageTextWrap(editor, 'inline');
    },
};

/**
 * @internal
 * "Square left" image text wrap button on the format ribbon
 */
export const imageTextWrapSquareLeftButton: RibbonButton<'buttonNameImageTextWrapSquareLeft'> = {
    key: 'buttonNameImageTextWrapSquareLeft',
    unlocalizedText: 'Text wrap: Square left',
    iconName: 'AlignLeft',
    isDisabled: formatState => !formatState.canAddImageAltText,
    onClick: editor => {
        setImageTextWrap(editor, 'squareLeft');
    },
};

/**
 * @internal
 * "Square right" image text wrap button on the format ribbon
 */
export const imageTextWrapSquareRightButton: RibbonButton<'buttonNameImageTextWrapSquareRight'> = {
    key: 'buttonNameImageTextWrapSquareRight',
    unlocalizedText: 'Text wrap: Square right',
    iconName: 'AlignRight',
    isDisabled: formatState => !formatState.canAddImageAltText,
    onClick: editor => {
        setImageTextWrap(editor, 'squareRight');
    },
};

/**
 * @internal
 * "Top and bottom" image text wrap button on the format ribbon
 */
export const imageTextWrapTopAndBottomButton: RibbonButton<'buttonNameImageTextWrapTopAndBottom'> = {
    key: 'buttonNameImageTextWrapTopAndBottom',
    unlocalizedText: 'Text wrap: Top and bottom',
    iconName: 'AlignCenter',
    isDisabled: formatState => !formatState.canAddImageAltText,
    onClick: editor => {
        setImageTextWrap(editor, 'topAndBottom');
    },
};
