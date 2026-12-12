import { getBrClear } from 'roosterjs-content-model-dom';
import type {
    DomToModelOptionForSanitizing,
    ElementProcessor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteBrProcessor(
    options: DomToModelOptionForSanitizing
): ElementProcessor<HTMLBRElement> {
    return (group, element, context) => {
        const source = element.ownerDocument.createElement('br');
        source.style.clear = element.style.clear;
        source.setAttribute(
            'clear',
            sanitizeClear(element.getAttribute('clear') || '', options.attributeSanitizers)
        );

        // Resolve precedence before destination sanitization, so rejected CSS cannot
        // resurrect the lower-priority attribute. Sanitize translated values as CSS too.
        const clear = getBrClear(source);
        const sanitized = element.ownerDocument.createElement('br');
        sanitized.style.clear = sanitizeClear(clear || '', options.styleSanitizers);

        context.defaultElementProcessors.br?.(group, sanitized, context);
    };
}

function sanitizeClear(
    value: string,
    sanitizers: Readonly<Record<string, ValueSanitizer>>
): string {
    const sanitizer = Object.prototype.hasOwnProperty.call(sanitizers, 'clear')
        ? sanitizers.clear
        : undefined;

    return !value || sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, 'br') || ''
        : value;
}
