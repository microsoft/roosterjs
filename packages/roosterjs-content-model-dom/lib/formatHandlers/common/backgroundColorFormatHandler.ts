import { getColor, setColor } from '../utils/color';
import { shouldSetValue } from '../utils/shouldSetValue';
import { isElementOfType } from '../../domUtils/isElementOfType';
import type { BackgroundColorFormat, TextColorFormat } from 'roosterjs-content-model-types';
import type { FormatHandler } from '../FormatHandler';

/**
 * @internal
 */
export const backgroundColorFormatHandler: FormatHandler<
    BackgroundColorFormat & TextColorFormat
> = {
    parse: (format, element, context, defaultStyle) => {
        const backgroundColor =
            getColor(
                element,
                true /*isBackground*/,
                !!context.isDarkMode,
                context.darkColorHandler
            ) || defaultStyle.backgroundColor;

        if (
            (isElementOfType(element, 'hr') && backgroundColor == 'transparent') ||
            shouldSetValue(
                backgroundColor,
                'transparent',
                undefined /*existingValue*/,
                defaultStyle.backgroundColor
            )
        ) {
            format.backgroundColor = backgroundColor;
        }
    },
    apply: (format, element, context) => {
        if (format.backgroundColor) {
            setColor(
                element,
                format.backgroundColor,
                true /*isBackground*/,
                !!context.isDarkMode,
                context.darkColorHandler,
                format.textColor
            );
        }
    },
};
