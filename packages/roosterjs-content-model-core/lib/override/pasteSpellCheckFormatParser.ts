import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    SpellCheckFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteSpellCheckFormatParser(
    options: DomToModelOptionForSanitizing
): FormatParser<SpellCheckFormat> {
    return (format, element, context) => {
        const raw = element.getAttribute('spellcheck');
        const sanitizer = Object.prototype.hasOwnProperty.call(
            options.attributeSanitizers,
            'spellcheck'
        )
            ? options.attributeSanitizers.spellcheck
            : undefined;

        if (raw !== null && sanitizer !== false) {
            const value = typeof sanitizer == 'function' ? sanitizer(raw, element.tagName) : raw;

            if (value !== null) {
                const source = element.ownerDocument.createElement('span');
                source.setAttribute('spellcheck', value);
                context.defaultFormatParsers.spellCheck?.(format, source, context, {});
            }
        }
    };
}
