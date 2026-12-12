import { isElementOfType } from '../../domUtils/isElementOfType';
import type { FormatHandler } from '../FormatHandler';
import type { LinkFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const linkTitleFormatHandler: FormatHandler<LinkFormat> = {
    parse: (format, element) => {
        if (isElementOfType(element, 'a') || format.href) {
            const title = element.getAttribute('title');

            if (title !== null) {
                format.anchorTitle = title;
            }
        }
    },
    apply: (format, element) => {
        if (
            isElementOfType(element, 'a') &&
            (format.href || format.name || format.anchorId) &&
            format.anchorTitle !== undefined
        ) {
            element.title = format.anchorTitle;
        }
    },
};
