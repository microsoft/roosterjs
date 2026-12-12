import { parseValueWithUnit } from '../utils/parseValueWithUnit';
import type { FormatHandler } from '../FormatHandler';
import type { TextOffsetFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const textOffsetFormatHandler: FormatHandler<TextOffsetFormat> = {
    parse: (format, element, _, defaultStyle) => {
        const position = element.style.position || defaultStyle.position;
        const top = element.style.top || defaultStyle.top || '';

        if (position == 'relative' && /^-?(?:\d+|\d*\.\d+)(?:px|pt|in)$/.test(top)) {
            // top is not inherited CSS, but ancestor paint displacement still affects descendants.
            format.textOffset =
                parseFloat(format.textOffset || '0') + parseValueWithUnit(top) + 'px';
        }
    },
    apply: (format, element) => {
        if (format.textOffset) {
            element.style.position = 'relative';
            element.style.top = format.textOffset;
        }
    },
};
