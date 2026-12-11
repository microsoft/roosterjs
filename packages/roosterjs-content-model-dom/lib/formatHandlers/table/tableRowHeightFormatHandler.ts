import { isElementOfType } from '../../domUtils/isElementOfType';
import { sizeFormatHandler } from '../common/sizeFormatHandler';
import type { FormatHandler } from '../FormatHandler';
import type { SizeFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const tableRowHeightFormatHandler: FormatHandler<Pick<SizeFormat, 'height'>> = {
    parse: (format, element, context, defaultStyle) => {
        if (isElementOfType(element, 'tr')) {
            const size: SizeFormat = {};

            sizeFormatHandler.parse(size, element, context, defaultStyle);

            if (size.height) {
                format.height = size.height;
            }
        }
    },
    apply: (format, element) => {
        if (format.height) {
            element.style.height = format.height;
        }
    },
};
