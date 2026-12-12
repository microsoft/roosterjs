import { wrapAllChildNodes } from '../../domUtils/moveChildNodes';
import type { FormatHandler } from '../FormatHandler';
import type { UnderlineFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const underlineFormatHandler: FormatHandler<UnderlineFormat> = {
    parse: (format, element, context, defaultStyle) => {
        const textDecoration =
            element.style.textDecorationLine ||
            element.style.textDecoration ||
            defaultStyle.textDecoration;
        const style = element.style.textDecorationStyle;

        if (textDecoration?.indexOf('underline')! >= 0) {
            format.underline = true;
        } else if (element.tagName == 'A' && textDecoration == 'none') {
            format.underline = false;
        }

        if (
            textDecoration?.indexOf('underline')! >= 0 &&
            (style == 'solid' ||
                style == 'double' ||
                style == 'dotted' ||
                style == 'dashed' ||
                style == 'wavy')
        ) {
            if (style != 'solid' || format.underlineStyle) {
                format.underlineStyle = style;
            }
        }
    },
    apply: (format, element, context) => {
        if (typeof format.underline === 'undefined') {
            return;
        }

        const blockUnderline = context.implicitFormat.underline;

        if (!!blockUnderline != !!format.underline) {
            if (format.underline) {
                const underline = wrapAllChildNodes(element, 'u');
                if (format.underlineStyle && format.underlineStyle != 'solid') {
                    underline.style.textDecorationStyle = format.underlineStyle;
                }
            } else {
                element.style.textDecoration = 'none';
            }
        } else if (
            format.underline &&
            format.underlineStyle &&
            format.underlineStyle != (context.implicitFormat.underlineStyle || 'solid')
        ) {
            element.style.textDecorationStyle = format.underlineStyle;
        }
    },
};
