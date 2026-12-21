import type { FormatHandler } from '../FormatHandler';
import type { WordBreakFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const wordBreakFormatHandler: FormatHandler<WordBreakFormat> = {
    parse: (format, element, _, defaultStyle) => {
        const wordBreak = element.style.wordBreak || defaultStyle.wordBreak;

        if (wordBreak) {
            format.wordBreak = wordBreak;
        }

        const overflowWrap = element.style.overflowWrap || defaultStyle.overflowWrap;
        if (overflowWrap) {
            format.overflowWrap = overflowWrap;
        }
    },
    apply: (format, element) => {
        if (format.wordBreak) {
            element.style.wordBreak = format.wordBreak;
        }
        if (format.overflowWrap) {
            element.style.overflowWrap = format.overflowWrap;
        }
    },
};
