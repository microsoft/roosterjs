import { isUnsafeUrl } from 'roosterjs-content-model-dom';
import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    LanguageFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteLanguageFormatParser(
    options: DomToModelOptionForSanitizing
): FormatParser<LanguageFormat> {
    return (format, element, context) => {
        let value = element.getAttribute('lang');
        const tag = element.tagName.toLowerCase();
        const sanitizer = Object.prototype.hasOwnProperty.call(options.attributeSanitizers, 'lang')
            ? options.attributeSanitizers.lang
            : undefined;

        if (value !== null && sanitizer !== false) {
            value = typeof sanitizer == 'function' ? sanitizer(value, tag) : value;

            // Modeled run language is emitted on a span, even when inherited from a block.
            if (
                value !== null &&
                !isUnsafeUrl(value) &&
                tag != 'span' &&
                typeof sanitizer == 'function'
            ) {
                value = sanitizer(value, 'span');
            }

            if (value !== null && !isUnsafeUrl(value)) {
                const source = element.ownerDocument.createElement('span');
                source.setAttribute('lang', value);
                context.defaultFormatParsers.language?.(format, source, context, {});
            }
        }
    };
}
