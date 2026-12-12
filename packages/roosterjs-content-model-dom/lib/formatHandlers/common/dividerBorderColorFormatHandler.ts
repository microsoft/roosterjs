import { adaptColor, getLightModeColor } from '../utils/color';
import { extractBorderValues } from '../../domUtils/style/borderValues';
import type { BorderFormat, DividerBorderColorFormat } from 'roosterjs-content-model-types';
import type { FormatHandler } from '../FormatHandler';

const keys: (keyof DividerBorderColorFormat)[] = [
    'borderTopColor',
    'borderRightColor',
    'borderBottomColor',
    'borderLeftColor',
];

/**
 * @internal
 */
export const dividerBorderColorFormatHandler: FormatHandler<
    DividerBorderColorFormat & BorderFormat
> = {
    parse: (format, element, context) => {
        keys.forEach(key => {
            const value = element.style[key];
            const border = key.replace('Color', '') as keyof BorderFormat;
            if (value && !element.style[border]) {
                format[key] = getLightModeColor(
                    value,
                    !!context.isDarkMode,
                    context.darkColorHandler
                );
            }
        });
    },
    apply: (format, element, context) => {
        keys.forEach(key => {
            const border = format[key.replace('Color', '') as keyof BorderFormat];
            if (format[key] && !(border && extractBorderValues(border).color)) {
                element.style[key] =
                    adaptColor(
                        element,
                        format[key],
                        'border',
                        !!context.isDarkMode,
                        context.darkColorHandler
                    ) || '';
            }
        });
    },
};
