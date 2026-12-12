import type { FormatHandler } from '../FormatHandler';
import type { ImageVerticalAlignFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const imageVerticalAlignFormatHandler: FormatHandler<ImageVerticalAlignFormat> = {
    parse: (format, element) => {
        const verticalAlign = element.style.verticalAlign;

        if (verticalAlign) {
            format.verticalAlign = verticalAlign;
        } else {
            const align = element.getAttribute('align')?.toLowerCase();

            switch (align) {
                case 'top':
                case 'texttop':
                case 'middle':
                case 'center':
                case 'absmiddle':
                case 'bottom':
                case 'absbottom':
                case 'baseline':
                    format.imageAlign = align;
                    break;
            }
        }
    },
    apply: (format, element, context) => {
        if (format.verticalAlign) {
            element.style.verticalAlign = format.verticalAlign;
        } else if (format.imageAlign) {
            element.setAttribute('align', format.imageAlign);
        } else if ((context.experimentalFeatures?.indexOf('WordLikeStyles') ?? -1) >= 0) {
            element.style.verticalAlign = 'middle';
        }
    },
};
