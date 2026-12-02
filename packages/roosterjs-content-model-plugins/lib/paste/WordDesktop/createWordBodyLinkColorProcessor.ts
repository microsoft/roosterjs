import { isElementOfType } from 'roosterjs-content-model-dom';
import type { DomToModelOptionForSanitizing } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createWordBodyLinkColorProcessor(
    html: string,
    options: Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>
) {
    let linkColor: string | undefined;

    return (element: HTMLElement) => {
        if (
            !isElementOfType(element, 'a') ||
            !element.hasAttribute('href') ||
            element.style.color
        ) {
            return;
        }

        if (linkColor === undefined) {
            const document = element.ownerDocument.implementation.createHTMLDocument('');
            document.documentElement.innerHTML = html;
            linkColor = document.body.getAttribute('link') || '';
        }

        if (linkColor) {
            const sanitizers = options.attributeSanitizers;
            const sanitizer =
                sanitizers && Object.prototype.hasOwnProperty.call(sanitizers, 'link')
                    ? sanitizers.link
                    : undefined;
            const color =
                typeof sanitizer == 'function'
                    ? sanitizer(linkColor, 'BODY')
                    : sanitizer === false
                    ? null
                    : linkColor;

            if (color) {
                const styles = options.styleSanitizers;
                const styleSanitizer =
                    styles && Object.prototype.hasOwnProperty.call(styles, 'color')
                        ? styles.color
                        : undefined;

                // The existing hyperlink processor does not pass through the general sanitizer.
                if (styleSanitizer !== false) {
                    element.style.color = color;

                    if (typeof styleSanitizer == 'function' && element.style.color) {
                        const newColor = styleSanitizer(element.style.color, element.tagName);
                        element.style.removeProperty('color');

                        if (newColor) {
                            element.style.color = newColor;
                        }
                    }
                }
            }
        }
    };
}
