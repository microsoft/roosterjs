import type {
    DirectionFormat,
    DomToModelOptionForSanitizing,
    FormatParser,
    TextAlignFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Keep ordinary alignment parsing unchanged while sanitizing supplied last-line CSS.
 */
export function createPasteTextAlignFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<DirectionFormat & TextAlignFormat> | null
): FormatParser<DirectionFormat & TextAlignFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
            return;
        }

        const tag = element.tagName.toLowerCase();
        const style = element.getAttribute('style') || '';
        const attributePolicy = options.attributeSanitizers.style;
        const accepted =
            attributePolicy === false
                ? ''
                : typeof attributePolicy == 'function'
                ? attributePolicy(style, tag) || ''
                : style;
        const probe = element.ownerDocument.createElement('span');
        probe.setAttribute('style', accepted);
        const value = probe.style.textAlignLast || (!style ? defaultStyle.textAlignLast : '');
        const policy = options.styleSanitizers['text-align-last'];
        probe.style.textAlignLast = '';
        probe.style.textAlignLast =
            !value || policy === false
                ? ''
                : typeof policy == 'function'
                ? policy(value, tag) || ''
                : value;

        // The original parent determines flex alignment handling.
        const last = probe.style.textAlignLast;
        const previous = format.textAlignLast;
        (parser || context.defaultFormatParsers.textAlign)?.(
            format,
            element,
            context,
            defaultStyle
        );
        if (parser === undefined) {
            if (last) {
                format.textAlignLast = last;
            } else if (previous === undefined) {
                delete format.textAlignLast;
            } else {
                format.textAlignLast = previous;
            }
        }
    };
}
