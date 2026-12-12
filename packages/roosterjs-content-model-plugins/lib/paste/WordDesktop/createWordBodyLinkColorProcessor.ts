import { isElementOfType } from 'roosterjs-content-model-dom';
import type {
    DOMCreator,
    DomToModelOptionForSanitizing,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Preserve Word's supplied document hyperlink default, not visited-link state.
 */
export function createWordBodyLinkColorProcessor(
    html: string,
    options: Partial<
        Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>
    >,
    domCreator?: DOMCreator
) {
    let linkColor: string | undefined;

    return (element: HTMLElement) => {
        if (
            !isElementOfType(element, 'a') ||
            !element.getAttribute('href') ||
            element.style.color ||
            element.style.getPropertyValue('all') ||
            element.getAttribute('color')
        ) {
            return;
        }

        if (linkColor === undefined) {
            linkColor = domCreator?.htmlToDOM(html).body?.getAttribute('link') || '';
        }

        const source = sanitize(linkColor, options.attributeSanitizers, 'link', 'BODY');
        const declaration = element.ownerDocument.createElement('span').style;
        declaration.color = source;

        if (isColor(declaration.color)) {
            // Link processing bypasses the general element sanitizer. Read live policies
            // for each link, including changes installed by later beforePaste listeners.
            const color = sanitize(declaration.color, options.styleSanitizers, 'color', 'A');
            declaration.removeProperty('color');
            declaration.color = color;

            if (isColor(declaration.color)) {
                // CSSOM writes on the source would discard unrelated MSO declarations.
                element.setAttribute(
                    'style',
                    (element.getAttribute('style') || '') + ';color:' + declaration.color + ';'
                );
            }
        }
    };
}

function isColor(value: string): boolean {
    // BODY link supplies a resolved color, not a CSS inheritance/reset or variable.
    return (
        !!value &&
        !/^(?:inherit|initial|unset|revert|revert-layer)$/i.test(value) &&
        !/\b(?:currentcolor|var|env|attr|light-dark)\b/i.test(value)
    );
}

function sanitize(
    value: string,
    sanitizers: Readonly<Record<string, ValueSanitizer>> | undefined,
    name: string,
    tagName: string
): string {
    const sanitizer =
        sanitizers && Object.prototype.hasOwnProperty.call(sanitizers, name)
            ? sanitizers[name]
            : undefined;

    return !value || sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, tagName) || ''
        : value;
}
