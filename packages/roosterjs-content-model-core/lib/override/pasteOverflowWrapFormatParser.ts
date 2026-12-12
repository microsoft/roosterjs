import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    OverflowWrapFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Both spellings describe one property; neither spelling can bypass a paste policy.
 */
export function createPasteOverflowWrapFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<OverflowWrapFormat> | null
): FormatParser<OverflowWrapFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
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
        const parsed: OverflowWrapFormat = { overflowWrap: format.overflowWrap };
        (parser || context.defaultFormatParsers.overflowWrap)?.(
            parsed,
            source,
            context,
            attributePolicy === undefined ? defaultStyle : {}
        );

        source.style.cssText = '';
        source.style.overflowWrap = parsed.overflowWrap || '';
        // Check the emitted declaration too, including values inherited from BODY/containers.
        if (typeof attributePolicy == 'function') {
            source.setAttribute('style', attributePolicy(source.style.cssText, tag) || '');
        } else if (attributePolicy === false) {
            source.style.cssText = '';
        }

        let value = source.style.overflowWrap;
        for (const property of ['word-wrap', 'overflow-wrap']) {
            const policy = options.styleSanitizers[property];
            value =
                !value || policy === false
                    ? ''
                    : typeof policy == 'function'
                    ? policy(value, tag) || ''
                    : value;
        }

        source.style.cssText = '';
        source.style.overflowWrap = value;
        delete format.overflowWrap;
        context.defaultFormatParsers.overflowWrap?.(format, source, context, {});
    };
}
