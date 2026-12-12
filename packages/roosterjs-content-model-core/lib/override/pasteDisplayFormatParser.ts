import type {
    DisplayFormat,
    DomToModelOptionForSanitizing,
    FormatParser,
    HiddenFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const pasteDisplayFormatParser: FormatParser<DisplayFormat> = (format, element) => {
    const display = element.style.display;

    if (display && display != 'flex') {
        format.display = display;
    }
};

/**
 * @internal
 */
export function createPasteDisplayFormatParser(
    options: DomToModelOptionForSanitizing
): FormatParser<DisplayFormat> {
    return (format, element, context, defaultStyle) =>
        pasteDisplayFormatParser(format, sanitizeDisplay(element, options), context, defaultStyle);
}

/**
 * @internal
 */
export function createPasteHiddenFormatParser(
    options: DomToModelOptionForSanitizing
): FormatParser<HiddenFormat> {
    return (format, element, context, defaultStyle) =>
        context.defaultFormatParsers.hidden?.(
            format,
            sanitizeDisplay(element, options),
            context,
            defaultStyle
        );
}

function sanitizeDisplay(element: HTMLElement, options: DomToModelOptionForSanitizing) {
    const value = element.style.display;
    const sanitizer = Object.prototype.hasOwnProperty.call(options.styleSanitizers, 'display')
        ? options.styleSanitizers.display
        : undefined;

    if (!value || (sanitizer !== false && typeof sanitizer != 'function')) {
        return element;
    }

    const source = element.ownerDocument.createElement(element.tagName);
    source.style.display =
        typeof sanitizer == 'function' ? sanitizer(value, element.tagName.toLowerCase()) || '' : '';

    return source;
}
