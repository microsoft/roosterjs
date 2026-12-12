import { adaptColor, getColor, getLightModeColor } from '../utils/color';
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
        const ownsUnderline =
            textDecoration?.indexOf('underline')! >= 0 ||
            (element.tagName == 'A' && format.underline && textDecoration != 'none');
        const color = element.style.textDecorationColor || defaultStyle.textDecorationColor;

        if (ownsUnderline && ((color && color != 'initial') || format.underlineColor)) {
            format.underlineColor =
                !color || /^(currentcolor|initial|unset|revert|revert-layer)$/i.test(color)
                    ? getColor(element, false, !!context.isDarkMode, context.darkColorHandler) ||
                      context.segmentFormat.textColor ||
                      'currentColor'
                    : color == 'inherit'
                    ? format.underlineColor || 'currentColor'
                    : getLightModeColor(color, !!context.isDarkMode, context.darkColorHandler);
        } else if (element.tagName == 'A' && textDecoration == 'none') {
            delete format.underlineColor;
        }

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
        let owner: HTMLElement | undefined;

        if (!!blockUnderline != !!format.underline) {
            if (format.underline) {
                const underline = wrapAllChildNodes(element, 'u');
                owner = underline;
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
        if (
            format.underline &&
            format.underlineColor &&
            (owner || format.underlineColor != context.implicitFormat.underlineColor)
        ) {
            (owner || element).style.textDecorationColor =
                adaptColor(
                    owner || element,
                    format.underlineColor,
                    'text',
                    !!context.isDarkMode,
                    context.darkColorHandler
                ) || '';
        }
    },
};
