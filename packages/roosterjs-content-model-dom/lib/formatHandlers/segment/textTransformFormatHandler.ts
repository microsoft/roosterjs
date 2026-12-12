import type { FormatHandler } from '../FormatHandler';
import type { TextTransformFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const textTransformFormatHandler: FormatHandler<TextTransformFormat> = {
    parse: (format, element, _, defaultStyle) => {
        const value = element.style.textTransform || defaultStyle.textTransform;

        if (value == 'initial') {
            format.textTransform = 'none';
        } else if (value && /^(none|uppercase|lowercase|capitalize)$/.test(value)) {
            format.textTransform = value;
        }
    },
    apply: (format, element) => {
        if (format.textTransform) {
            element.style.textTransform = format.textTransform;
        }
    },
};
