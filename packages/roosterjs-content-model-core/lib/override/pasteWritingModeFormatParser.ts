import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    WritingModeFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteWritingModeFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<WritingModeFormat> | null
): FormatParser<WritingModeFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
            delete format.writingMode;
            return;
        }

        const tag = element.tagName.toLowerCase();
        const source = element.ownerDocument.createElement(element.tagName);
        const style = element.getAttribute('style') || '';
        const attributePolicy = options.attributeSanitizers.style;

        source.setAttribute(
            'style',
            attributePolicy === false
                ? ''
                : typeof attributePolicy == 'function'
                ? attributePolicy(style, tag) || ''
                : style
        );
        const parsed: WritingModeFormat = { writingMode: format.writingMode };
        (parser || context.defaultFormatParsers.writingMode)?.(
            parsed,
            source,
            context,
            attributePolicy === undefined ? defaultStyle : {}
        );

        source.style.cssText = '';
        source.style.writingMode = parsed.writingMode || '';
        // Inherited formats also need to obey the policy of their emitted carrier.
        if (typeof attributePolicy == 'function') {
            source.setAttribute('style', attributePolicy(source.style.cssText, tag) || '');
        } else if (attributePolicy === false) {
            source.style.cssText = '';
        }

        const policy = options.styleSanitizers['writing-mode'];
        const value = source.style.writingMode;
        source.style.cssText = '';
        source.style.writingMode =
            !value || policy === false
                ? ''
                : typeof policy == 'function'
                ? policy(value, tag) || ''
                : value;
        delete format.writingMode;
        context.defaultFormatParsers.writingMode?.(format, source, context, {});
    };
}
