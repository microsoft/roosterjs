import { isElementOfType } from 'roosterjs-content-model-dom';
import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    SizeFormat,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteTableRowHeightParser(
    options: DomToModelOptionForSanitizing
): FormatParser<Pick<SizeFormat, 'height'>> {
    return (format, element, context, defaultStyle) => {
        if (isElementOfType(element, 'tr')) {
            const source = element.ownerDocument.createElement('tr');
            const size: SizeFormat = {};

            source.style.height = element.style.height;
            source.setAttribute(
                'height',
                sanitizeHeight(element.getAttribute('height') || '', options.attributeSanitizers)
            );
            context.defaultFormatParsers.tableRowHeight?.(size, source, context, defaultStyle);

            // Resolve CSS precedence before sanitizing the destination, so rejection
            // cannot resurrect a lower-priority legacy height.
            source.style.height = '';
            source.style.height = sanitizeHeight(size.height || '', options.styleSanitizers);

            if (source.style.height) {
                format.height = source.style.height;
            }
        }
    };
}

function sanitizeHeight(value: string, sanitizers: Readonly<Record<string, ValueSanitizer>>) {
    const sanitizer = Object.prototype.hasOwnProperty.call(sanitizers, 'height')
        ? sanitizers.height
        : undefined;

    return !value || sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, 'tr') || ''
        : value;
}
