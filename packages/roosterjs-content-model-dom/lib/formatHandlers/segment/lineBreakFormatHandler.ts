import { normalizeLineBreak, readLineBreak, writeLineBreak } from '../../domUtils/lineBreakValue';
import type { FormatHandler } from '../FormatHandler';
import type { LineBreakFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const lineBreakFormatHandler: FormatHandler<LineBreakFormat> = {
    parse: (format, element) => {
        const supplied = readLineBreak(element.style);
        const value = normalizeLineBreak(supplied == 'initial' ? 'auto' : supplied);
        if (value) {
            format.lineBreak = value;
        }
        // inherit/unset preserve supplied ancestry. Rollback needs origin/layer
        // information that the existing inliner does not retain.
    },
    apply: (format, element) => writeLineBreak(element.style, format.lineBreak),
};
