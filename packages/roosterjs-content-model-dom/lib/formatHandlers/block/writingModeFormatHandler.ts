import type { FormatHandler } from '../FormatHandler';
import type { WritingModeFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const writingModeFormatHandler: FormatHandler<WritingModeFormat> = {
    parse: (format, element, _, defaultStyle) => {
        const value = element.style.writingMode || defaultStyle.writingMode;

        if (value == 'initial') {
            format.writingMode = 'horizontal-tb';
        } else if (
            value == 'horizontal-tb' ||
            value == 'vertical-rl' ||
            value == 'vertical-lr' ||
            value == 'sideways-rl' ||
            value == 'sideways-lr'
        ) {
            format.writingMode = value;
        }
    },
    apply: (format, element) => {
        // General scopes may retain a source element; the typed format is authoritative.
        element.style.writingMode = format.writingMode || '';
    },
};
