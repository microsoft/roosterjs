import { moveChildNodes } from 'roosterjs-content-model-dom';
import {
    AllowedTags,
    createSanitizedElement,
    DisallowedTags,
} from '../command/createModelFromHtml/sanitizeElement';
import type {
    DomToModelOptionForSanitizing,
    ElementProcessor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal Export for test only
 */
export const removeDisplayFlex: ValueSanitizer = value => {
    return value == 'flex' ? null : value;
};

const DefaultStyleSanitizers: Readonly<Record<string, ValueSanitizer>> = {
    position: false,
    display: removeDisplayFlex,
};

/**
 * @internal
 */
export function createPasteGeneralProcessor(
    options: DomToModelOptionForSanitizing,
    mapSource?: (source: HTMLElement, target: HTMLElement) => void
): ElementProcessor<HTMLElement> {
    const allowedTags = AllowedTags.concat(options.additionalAllowedTags);
    const disallowedTags = DisallowedTags.concat(options.additionalDisallowedTags);
    const styleSanitizers = Object.assign({}, DefaultStyleSanitizers, options.styleSanitizers);
    const attrSanitizers = options.attributeSanitizers;

    return (group, element, context) => {
        const tag = element.tagName.toLowerCase();
        const processor: ElementProcessor<HTMLElement> | undefined =
            disallowedTags.indexOf(tag) >= 0
                ? undefined // Explicit exclusions also apply to otherwise allowed tags.
                : allowedTags.indexOf(tag) >= 0
                ? (group, element, context) => {
                      const sanitizedElement = createSanitizedElement(
                          element.ownerDocument,
                          element.tagName,
                          element.attributes,
                          styleSanitizers,
                          attrSanitizers,
                          // The canonical handler resolves both entries together, then
                          // applies source/output policy once, including CSS-wide values.
                          [
                              'line-break',
                              '-webkit-line-break',
                              'hyphens',
                              'break-before',
                              'page-break-before',
                              'break-after',
                              'page-break-after',
                              'break-inside',
                              'page-break-inside',
                          ]
                      );

                      mapSource?.(element, sanitizedElement);
                      moveChildNodes(sanitizedElement, element);
                      context.defaultElementProcessors['*']?.(group, sanitizedElement, context);
                  }
                : context.defaultElementProcessors.span; // For other unknown tags, treat them as SPAN

        processor?.(group, element, context);
    };
}
