import { isElementOfType } from '../../domUtils/isElementOfType';
import { isUnsafeUrl } from '../../domUtils/isUnsafeUrl';
import { linkTitleFormatHandler } from './linkTitleFormatHandler';
import type { FormatHandler } from '../FormatHandler';
import type { LinkFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const linkFormatHandler: FormatHandler<LinkFormat> = {
    parse: (format, element, context, defaultStyle) => {
        if (isElementOfType(element, 'a')) {
            const name = element.name;
            const href = element.getAttribute('href'); // Use getAttribute to get original HREF but not the resolved absolute url
            const target = element.target;
            const rel = element.rel;
            const id = element.id;
            const className = element.className;

            if (name) {
                format.name = name;
            }

            if (href && !isUnsafeUrl(href)) {
                format.href = href;
            }

            if (target) {
                format.target = target;
            }

            if (id) {
                format.anchorId = id;
            }

            if (rel) {
                format.relationship = rel;
            }

            if (className) {
                format.anchorClass = className;
            }
        }

        linkTitleFormatHandler.parse(format, element, context, defaultStyle);
    },
    apply: (format, element, context) => {
        if (isElementOfType(element, 'a') && (format.href || format.name || format.anchorId)) {
            if (format.href && !isUnsafeUrl(format.href)) {
                element.href = format.href;
            }

            if (format.name) {
                element.name = format.name;
            }

            if (format.target) {
                element.target = format.target;
            }

            if (format.anchorId) {
                element.id = format.anchorId;
            }

            if (format.anchorClass) {
                element.className = format.anchorClass;
            }

            linkTitleFormatHandler.apply(format, element, context);

            if (format.relationship) {
                element.rel = format.relationship;
            }
        }
    },
};
