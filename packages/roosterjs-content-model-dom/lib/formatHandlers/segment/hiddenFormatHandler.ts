import type { FormatHandler } from '../FormatHandler';
import type { HiddenFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const hiddenFormatHandler: FormatHandler<HiddenFormat> = {
    parse: (format, element) => {
        // Flattening must not let a child's display:inline reveal a hidden ancestor.
        if (element.style.display == 'none') {
            format.isHidden = true;
        }
    },
    apply: (format, element) => {
        if (format.isHidden) {
            element.style.display = 'none';
        }
    },
};
