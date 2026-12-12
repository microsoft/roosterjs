import {
    getLineBreakProperty,
    normalizeLineBreak,
    readLineBreak,
    writeLineBreak,
} from 'roosterjs-content-model-dom';
import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    LineBreakFormat,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Both spellings share canonical policy authority. A canonical callback receives
 * the exact legacy scalar, never a fictitious standard equivalent.
 */
export function createPasteLineBreakFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<LineBreakFormat> | null
): FormatParser<LineBreakFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
            delete format.lineBreak;
            return;
        }
        const tag = element.tagName.toLowerCase();
        const source = element.ownerDocument.createElement(tag);
        const attribute = options.attributeSanitizers.style;
        source.setAttribute('style', sanitize(element.getAttribute('style') || '', attribute, tag));
        const property = getLineBreakProperty(source.style);
        if (property) {
            let value = sanitize(
                source.style.getPropertyValue(property),
                options.styleSanitizers['line-break'],
                tag
            );
            if (property == '-webkit-line-break') {
                value = sanitize(value, options.styleSanitizers[property], tag);
            }
            writeLineBreak(source.style);
            source.style.setProperty(
                value == 'after-white-space' ? '-webkit-line-break' : 'line-break',
                value
            );
        }
        const parsed = { ...format };
        (parser || context.defaultFormatParsers.lineBreak)?.(parsed, source, context, defaultStyle);
        if (parsed.lineBreak) {
            const candidate = parsed.lineBreak;
            let accepted: typeof candidate | undefined;
            for (const owner of new Set([tag, 'span', 'li'])) {
                writeLineBreak(source.style, candidate);
                source.setAttribute('style', sanitize(source.style.cssText, attribute, owner));
                let value = readLineBreak(source.style) || '';
                value = sanitize(value, options.styleSanitizers['line-break'], owner);
                if (readLineBreak(source.style) == 'after-white-space') {
                    value = sanitize(value, options.styleSanitizers['-webkit-line-break'], owner);
                }
                const output = normalizeLineBreak(value);
                if (!output || (accepted && output !== accepted)) {
                    accepted = undefined;
                    break;
                }
                accepted = output;
            }
            parsed.lineBreak = accepted;
        }
        if ('lineBreak' in parsed) {
            format.lineBreak = parsed.lineBreak;
        }
    };
}

function sanitize(value: string, sanitizer: ValueSanitizer | undefined, tag: string) {
    return sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, tag) || ''
        : value;
}
