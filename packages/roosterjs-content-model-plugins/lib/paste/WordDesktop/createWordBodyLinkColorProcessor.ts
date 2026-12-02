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
                    const declaration = element.ownerDocument.createElement('span').style;
                    declaration.color = color;

                    if (typeof styleSanitizer == 'function' && declaration.color) {
                        const newColor = styleSanitizer(declaration.color, element.tagName);
                        declaration.removeProperty('color');

                        if (newColor) {
                            declaration.color = newColor;
                        }
                    }

                    if (declaration.color) {
                        // A CSSOM write on the source element would discard unknown MSO declarations.
                        element.setAttribute(
                            'style',
                            (element.getAttribute('style') || '') +
                                ';color:' +
                                declaration.color +
                                ';'
                        );
                    }
                }
            }
        }
    };
}
