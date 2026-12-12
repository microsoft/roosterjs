import { createSanitizedElement } from '../command/createModelFromHtml/sanitizeElement';
import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    TextFrameFormat,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteTextFrameFormatParser(
    options: DomToModelOptionForSanitizing,
    parserOverride?: FormatParser<TextFrameFormat> | null
): FormatParser<TextFrameFormat> {
    return (format, element, context, defaultStyle) => {
        const source = element.ownerDocument.createElement(element.tagName);
        source.style.cssText = element.style.cssText;

        for (const tag of element.tagName == 'SPAN'
            ? ['span']
            : [element.tagName.toLowerCase(), 'span']) {
            source.style.cssText = sanitize(
                source.style.cssText,
                Object.prototype.hasOwnProperty.call(options.attributeSanitizers, 'style')
                    ? options.attributeSanitizers.style
                    : undefined,
                tag
            );
            const declaredProperties = new Set(
                source.style.cssText.split(';').map(pair => pair.split(':', 1)[0].trim())
            );
            const sanitized = createSanitizedElement(
                element.ownerDocument,
                tag,
                source.attributes,
                options.styleSanitizers,
                options.attributeSanitizers
            );
            source.style.cssText = sanitized.style.cssText;
            // Expanded longhands must obey policy even when supplied through a shorthand.
            for (const property of [
                'border-top-width',
                'border-top-style',
                'border-top-color',
                'border-right-width',
                'border-right-style',
                'border-right-color',
                'border-bottom-width',
                'border-bottom-style',
                'border-bottom-color',
                'border-left-width',
                'border-left-style',
                'border-left-color',
                'padding-top',
                'padding-right',
                'padding-bottom',
                'padding-left',
            ]) {
                if (
                    !declaredProperties.has(property) &&
                    Object.prototype.hasOwnProperty.call(options.styleSanitizers, property)
                ) {
                    const value = sanitize(
                        source.style.getPropertyValue(property),
                        options.styleSanitizers[property],
                        tag
                    );
                    source.style.removeProperty(property);
                    source.style.setProperty(property, value);
                }
            }
        }

        const parser =
            parserOverride === undefined ? context.defaultFormatParsers.textFrame : parserOverride;
        parser?.(format, source, context, defaultStyle);
    };
}

function sanitize(value: string, sanitizer: ValueSanitizer | undefined, tag: string): string {
    return !value || sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, tag) || ''
        : value;
}
