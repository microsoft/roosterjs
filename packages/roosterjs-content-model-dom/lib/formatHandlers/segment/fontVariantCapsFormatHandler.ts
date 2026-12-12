import type { FormatHandler } from '../FormatHandler';
import type { FontVariantCapsFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const fontVariantCapsFormatHandler: FormatHandler<FontVariantCapsFormat> = {
    parse: (format, element, _, defaultStyle) => {
        const value = element.style.fontVariantCaps || defaultStyle.fontVariantCaps;

        if (value == 'initial') {
            format.fontVariantCaps = 'normal';
        } else if (
            value &&
            /^(normal|small-caps|all-small-caps|petite-caps|all-petite-caps|unicase|titling-caps)$/.test(
                value
            )
        ) {
            format.fontVariantCaps = value;
        }
    },
    apply: (format, element) => {
        if (format.fontVariantCaps) {
            element.style.fontVariantCaps = format.fontVariantCaps;
        }
    },
};
