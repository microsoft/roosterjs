import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    TextOffsetFormat,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteTextOffsetFormatParser(
    options: DomToModelOptionForSanitizing,
    parserOverride?: FormatParser<TextOffsetFormat> | null
): FormatParser<TextOffsetFormat> {
    return (format, element, context, defaultStyle) => {
        const source = element.ownerDocument.createElement(element.tagName);
        const tag = element.tagName.toLowerCase();
        const style = element.getAttribute('style') || '';

        source.setAttribute('style', sanitize(style, options.attributeSanitizers, 'style', tag));
        if (!style) {
            source.style.position = defaultStyle.position || '';
            source.style.top = defaultStyle.top || '';
        }
        for (const property of ['position', 'top'] as const) {
            const value = sanitize(source.style[property], options.styleSanitizers, property, tag);
            source.style[property] = '';
            source.style[property] = value;
        }

        if (tag != 'span') {
            source.setAttribute(
                'style',
                sanitize(source.style.cssText, options.attributeSanitizers, 'style', 'span')
            );
            for (const property of ['position', 'top'] as const) {
                const value = sanitize(
                    source.style[property],
                    options.styleSanitizers,
                    property,
                    'span'
                );
                source.style[property] = '';
                source.style[property] = value;
            }
        }
        const parser =
            parserOverride === undefined ? context.defaultFormatParsers.textOffset : parserOverride;
        parser?.(format, source, context, {});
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
