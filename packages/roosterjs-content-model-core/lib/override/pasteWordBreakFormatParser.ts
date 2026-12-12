import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    WordBreakFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteWordBreakFormatParser(
    options: DomToModelOptionForSanitizing
): FormatParser<WordBreakFormat> {
    return (format, element, context, defaultStyle) => {
        const sanitizer = Object.prototype.hasOwnProperty.call(
            options.styleSanitizers,
            'word-break'
        )
            ? options.styleSanitizers['word-break']
            : undefined;

        if (sanitizer !== false && typeof sanitizer != 'function') {
            context.defaultFormatParsers.wordBreak?.(format, element, context, defaultStyle);
        } else {
            const parsed: WordBreakFormat = {};
            context.defaultFormatParsers.wordBreak?.(parsed, element, context, defaultStyle);

            if (parsed.wordBreak && typeof sanitizer == 'function') {
                const source = element.ownerDocument.createElement(element.tagName);
                source.style.wordBreak =
                    sanitizer(parsed.wordBreak, element.tagName.toLowerCase()) || '';

                // Validate the replacement as one CSS value; never restore a rejected default.
                context.defaultFormatParsers.wordBreak?.(format, source, context, {});
            }
        }
    };
}
