import { wrapAllChildNodes } from '../../domUtils/moveChildNodes';
import type { FormatHandler } from '../FormatHandler';
import type { UnderlineFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const underlineFormatHandler: FormatHandler<UnderlineFormat> = {
    parse: (format, element, context, defaultStyle) => {
        const textDecoration = element.style.textDecoration || defaultStyle.textDecoration;

        if (textDecoration?.indexOf('underline')! >= 0) {
            format.underline = true;
        } else if (
            element.tagName == 'A' &&
            textDecoration == 'none' &&
            (format !== context.segmentFormat || !context.blockDecorator.format.underline)
        ) {
            // The link's own underline is independent of the heading decoration.
            format.underline = false;
        }
    },
    apply: (format, element, context) => {
        if (typeof format.underline === 'undefined') {
            return;
        }

        const blockUnderline = context.implicitFormat.underline;

        if (!!blockUnderline != !!format.underline) {
            if (format.underline && /^H[1-6]$/.test(element.tagName)) {
                // Keep the heading decoration through undo/redo. A wrapping U would be
                // parsed as segment formatting and lost across a link with no underline.
                element.style.textDecoration = 'underline';
            } else if (format.underline) {
                wrapAllChildNodes(element, 'u');
            } else {
                element.style.textDecoration = 'none';
            }
        }
    },
};
