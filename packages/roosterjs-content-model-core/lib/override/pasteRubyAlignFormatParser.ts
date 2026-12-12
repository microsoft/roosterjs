import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    RubyAlignFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteRubyAlignFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<RubyAlignFormat> | null
): FormatParser<RubyAlignFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
            delete format.rubyAlign;
            return;
        }
        const tag = element.tagName.toLowerCase();
        const source = element.ownerDocument.createElement(element.tagName);
        const attribute = options.attributeSanitizers.style;
        const style = element.getAttribute('style') || '';
        source.setAttribute(
            'style',
            attribute === false
                ? ''
                : typeof attribute == 'function'
                ? attribute(style, tag) || ''
                : style
        );
        const parsed: RubyAlignFormat = { rubyAlign: format.rubyAlign };
        (parser || context.defaultFormatParsers.rubyAlign)?.(parsed, source, context, defaultStyle);
        source.style.cssText = '';
        source.style.setProperty('ruby-align', parsed.rubyAlign || '');
        if (typeof attribute == 'function') {
            source.setAttribute('style', attribute(source.style.cssText, tag) || '');
        } else if (attribute === false) {
            source.style.cssText = '';
        }
        const policy = options.styleSanitizers['ruby-align'];
        const value = source.style.getPropertyValue('ruby-align');
        source.style.cssText = '';
        source.style.setProperty(
            'ruby-align',
            !value || policy === false
                ? ''
                : typeof policy == 'function'
                ? policy(value, tag) || ''
                : value
        );
        delete format.rubyAlign;
        context.defaultFormatParsers.rubyAlign?.(format, source, context, {});
    };
}
