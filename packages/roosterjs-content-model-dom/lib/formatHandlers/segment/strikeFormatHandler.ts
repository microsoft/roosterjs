import { adaptColor, getColor, getLightModeColor } from '../utils/color';
import { wrapAllChildNodes } from '../../domUtils/moveChildNodes';
import type { FormatHandler } from '../FormatHandler';
import type { StrikeFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const strikeFormatHandler: FormatHandler<StrikeFormat> = {
    parse: (format, element, context, defaultStyle) => {
        const textDecoration =
            element.style.textDecorationLine ||
            element.style.textDecoration ||
            defaultStyle.textDecoration;

        if (textDecoration?.indexOf('line-through')! >= 0) {
            format.strikethrough = true;
            const style = element.style.textDecorationStyle || 'solid';
            if (/^(solid|double|dotted|dashed|wavy)$/.test(style)) {
                if (style != 'solid' || format.strikethroughStyle) {
                    format.strikethroughStyle = style as StrikeFormat['strikethroughStyle'];
                }
            }
            const color = element.style.textDecorationColor || defaultStyle.textDecorationColor;
            if ((color && color != 'initial') || format.strikethroughColor) {
                format.strikethroughColor =
                    !color || /^(currentcolor|initial|unset|revert|revert-layer)$/i.test(color)
                        ? getColor(
                              element,
                              false,
                              !!context.isDarkMode,
                              context.darkColorHandler
                          ) ||
                          context.segmentFormat.textColor ||
                          'currentColor'
                        : color == 'inherit'
                        ? format.strikethroughColor || 'currentColor'
                        : getLightModeColor(color, !!context.isDarkMode, context.darkColorHandler);
            }
        }
    },
    apply: (format, element, context) => {
        if (format.strikethrough) {
            const strike = wrapAllChildNodes(element, 's');
            if (format.strikethroughStyle && format.strikethroughStyle != 'solid') {
                strike.style.textDecorationStyle = format.strikethroughStyle;
            }
            if (format.strikethroughColor) {
                strike.style.textDecorationColor =
                    adaptColor(
                        strike,
                        format.strikethroughColor,
                        'text',
                        !!context.isDarkMode,
                        context.darkColorHandler
                    ) || '';
            }
        }
    },
};
