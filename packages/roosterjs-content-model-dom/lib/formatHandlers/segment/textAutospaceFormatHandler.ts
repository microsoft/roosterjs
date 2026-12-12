import type { FormatHandler } from '../FormatHandler';
import type { TextAutospaceFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const textAutospaceFormatHandler: FormatHandler<TextAutospaceFormat> = {
    parse: (format, element) => {
        const value = element.style.getPropertyValue('text-autospace');
        if (value == 'normal' || value == 'no-autospace') {
            format.textAutospace = value;
        }
    },
    apply: (format, element) => {
        if (format.textAutospace) {
            // Explicit disabled values remain barriers after structural changes.
            element.style.setProperty('text-autospace', format.textAutospace);
        } else {
            element.style.removeProperty('text-autospace');
        }
    },
};
