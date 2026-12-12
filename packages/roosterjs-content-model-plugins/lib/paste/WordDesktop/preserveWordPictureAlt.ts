import { addParser } from '../utils/addParser';
import { isElementOfType, isNodeOfType } from 'roosterjs-content-model-dom';
import { sanitizeWordValue } from './createWordStyleLookup';
import type { BeforePasteEvent, DOMCreator } from 'roosterjs-content-model-types';

/**
 * @internal
 * Associate emitted alt with the raster of an ordinary Word selected-picture paste.
 * The HTML resource is not a substitute for the clipboard raster.
 */
export function preserveWordPictureAlt(event: BeforePasteEvent, domCreator: DOMCreator) {
    const { clipboardData, pasteType, fragment, domToModelOption } = event;
    const { text, imageDataUri, types, html } = clipboardData;
    const target = fragment.firstChild;

    if (
        (pasteType != 'normal' && pasteType != 'mergeFormat') ||
        text ||
        !imageDataUri ||
        !html ||
        !types.includes('text/html') ||
        !types.includes('image/png') ||
        types.includes('text/plain') ||
        !target ||
        fragment.childNodes.length != 1 ||
        !isNodeOfType(target, 'ELEMENT_NODE') ||
        !isElementOfType(target, 'img') ||
        target.getAttribute('src') != imageDataUri ||
        target.hasAttribute('alt')
    ) {
        return;
    }

    const body = domCreator.htmlToDOM(html)?.body;
    const images = body?.querySelectorAll('img');
    const source = images?.length == 1 ? images[0] : undefined;

    if (
        !body ||
        !source ||
        !source.getAttribute('src')?.trim() ||
        body.textContent?.trim() ||
        Array.from(body.querySelectorAll<HTMLElement>('*')).some(
            element =>
                (element != source &&
                    (!['DIV', 'P', 'SPAN'].includes(element.tagName) ||
                        !element.contains(source))) ||
                element.hasAttribute('hidden') ||
                element.style.display == 'none' ||
                element.style.visibility == 'hidden'
        )
    ) {
        return;
    }

    const alt = source.getAttribute('alt');

    if (alt !== null) {
        // Defer policy evaluation until parsing, after all beforePaste handlers have run.
        // The existing image processor/renderer preserve literal and explicitly empty alt.
        addParser(domToModelOption, 'image', (_format, element) => {
            if (element == target && !element.hasAttribute('alt')) {
                const value = sanitizeWordValue(
                    alt,
                    domToModelOption.attributeSanitizers,
                    'alt',
                    'IMG'
                );

                if (
                    value !== null &&
                    (value !== '' || typeof domToModelOption.attributeSanitizers.alt != 'function')
                ) {
                    element.setAttribute('alt', value);
                }
            }
        });
    }
}
