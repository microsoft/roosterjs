import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    TextAutospaceFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteTextAutospaceFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<TextAutospaceFormat> | null
): FormatParser<TextAutospaceFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
            delete format.textAutospace;
            return;
        }
        const tag = element.tagName.toLowerCase();
        const source = element.ownerDocument.createElement(tag);
        const attribute = options.attributeSanitizers.style;
        const raw = element.getAttribute('style') || '';
        source.setAttribute(
            'style',
            attribute === false
                ? ''
                : typeof attribute == 'function'
                ? attribute(raw, tag) || ''
                : raw
        );
        const parsed = { ...format };
        (parser || context.defaultFormatParsers.textAutospace)?.(
            parsed,
            source,
            context,
            defaultStyle
        );
        if (parsed.textAutospace) {
            for (const owner of new Set([tag, 'span'])) {
                source.style.cssText = '';
                source.style.setProperty('text-autospace', parsed.textAutospace || '');
                const style = source.style.cssText;
                source.setAttribute(
                    'style',
                    attribute === false
                        ? ''
                        : typeof attribute == 'function'
                        ? attribute(style, owner) || ''
                        : style
                );
                const property = options.styleSanitizers['text-autospace'];
                const value = source.style.getPropertyValue('text-autospace');
                const result =
                    property === false
                        ? ''
                        : typeof property == 'function' && value
                        ? property(value, owner)
                        : value;
                parsed.textAutospace =
                    result == 'normal' || result == 'no-autospace' ? result : undefined;
            }
        }
        if ('textAutospace' in parsed) {
            format.textAutospace = parsed.textAutospace;
        }
    };
}
