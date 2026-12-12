import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    TextTransformFormat,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteTextTransformFormatParser(
    options: DomToModelOptionForSanitizing
): FormatParser<TextTransformFormat> {
    return (format, element, context, defaultStyle) => {
        const source = element.ownerDocument.createElement(element.tagName);
        const tag = element.tagName.toLowerCase();
        const style = element.getAttribute('style') || '';
        const acceptedStyle = sanitize(style, options.attributeSanitizers, 'style', tag);

        source.setAttribute('style', acceptedStyle);
        let value = source.style.textTransform;

        if (!style) {
            value = defaultStyle.textTransform || '';
        }

        value = sanitize(value, options.styleSanitizers, 'text-transform', tag);

        // Inline presentation may be emitted on a span instead of its source block.
        if (value && tag != 'span') {
            source.style.cssText = '';
            source.style.textTransform = value;
            source.setAttribute(
                'style',
                sanitize(source.style.cssText, options.attributeSanitizers, 'style', 'span')
            );
            value = sanitize(
                source.style.textTransform,
                options.styleSanitizers,
                'text-transform',
                'span'
            );
        }

        source.style.cssText = '';
        source.style.textTransform = value;
        context.defaultFormatParsers.textTransform?.(format, source, context, {});
    };
}

function sanitize(
    value: string,
    sanitizers: Readonly<Record<string, ValueSanitizer>>,
    key: string,
    tag: string
): string {
    const sanitizer = Object.prototype.hasOwnProperty.call(sanitizers, key)
        ? sanitizers[key]
        : undefined;

    return !value || sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, tag) || ''
        : value;
}
