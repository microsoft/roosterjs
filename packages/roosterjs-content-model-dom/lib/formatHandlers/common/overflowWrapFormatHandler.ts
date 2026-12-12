import type { FormatHandler } from '../FormatHandler';
import type { OverflowWrapFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const overflowWrapFormatHandler: FormatHandler<OverflowWrapFormat> = {
    parse: (format, element, _, defaultStyle) => {
        // CSSStyleDeclaration resolves alias order and !important before we read the value.
        const value =
            element.style.overflowWrap || defaultStyle.overflowWrap || defaultStyle.wordWrap;

        if (value == 'normal' || value == 'break-word' || value == 'anywhere') {
            format.overflowWrap = value;
        } else if (value == 'initial') {
            format.overflowWrap = 'normal';
        }
        // inherit/unset/revert retain the inherited model value, not destination defaults.
    },
    apply: (format, element) => {
        if (format.overflowWrap) {
            element.style.overflowWrap = format.overflowWrap;
        }
    },
};
