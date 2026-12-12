import type {
    DomToModelOptionForSanitizing,
    FontVariantCapsFormat,
    FormatParser,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteFontVariantCapsFormatParser(
    options: DomToModelOptionForSanitizing
): FormatParser<FontVariantCapsFormat> {
    return (format, element, context, defaultStyle) => {
        const source = element.ownerDocument.createElement(element.tagName);
        const tag = element.tagName.toLowerCase();
        const style = element.getAttribute('style') || '';

        source.setAttribute('style', sanitize(style, options.attributeSanitizers, 'style', tag));

        // Word emits a shorthand. Resolve it through CSSOM, but only carry caps into the model.
        const variant = source.style.fontVariant;
        if (variant) {
            const accepted = sanitize(variant, options.styleSanitizers, 'font-variant', tag);
            source.style.fontVariant = '';
            source.style.fontVariant = accepted;
        }

        let value = source.style.fontVariantCaps;
        if (!style) {
            value = defaultStyle.fontVariantCaps || '';
        }
        value = sanitize(value, options.styleSanitizers, 'font-variant-caps', tag);

        // A block's run presentation is emitted on a span; honor its destination policy too.
        if (value && tag != 'span') {
            source.style.cssText = '';
            source.style.fontVariantCaps = value;
            source.setAttribute(
                'style',
                sanitize(source.style.cssText, options.attributeSanitizers, 'style', 'span')
            );
            value = sanitize(
                source.style.fontVariantCaps,
                options.styleSanitizers,
                'font-variant-caps',
                'span'
            );
        }

        source.style.cssText = '';
        source.style.fontVariantCaps = value;
        context.defaultFormatParsers.fontVariantCaps?.(format, source, context, {});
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
