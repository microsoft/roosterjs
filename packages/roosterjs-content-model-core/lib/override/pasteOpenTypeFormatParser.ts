import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    OpenTypeFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteOpenTypeFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<OpenTypeFormat> | null
): FormatParser<OpenTypeFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
            delete format.nativeLigatures;
            delete format.nativeNumberForm;
            delete format.nativeNumberSpacing;
            delete format.nativeContextualAlternates;
            delete format.nativeStylisticSets;
            delete format.fontFeatureSettings;
            delete format.fontVariantLigatures;
            delete format.fontVariantNumeric;
            delete format.fontVariantAlternates;
            delete format.fontVariationSettings;
            return;
        }
        const source = element.ownerDocument.createElement(element.tagName);
        const tag = element.tagName.toLowerCase();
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
        const parsed: OpenTypeFormat = { ...format };
        (parser || context.defaultFormatParsers.openType)?.(parsed, source, context, defaultStyle);
        for (const [key, property] of [
            ['fontFeatureSettings', 'font-feature-settings'],
            ['fontVariantLigatures', 'font-variant-ligatures'],
            ['fontVariantNumeric', 'font-variant-numeric'],
            ['fontVariantAlternates', 'font-variant-alternates'],
            ['fontVariationSettings', 'font-variation-settings'],
        ] as const) {
            source.style.cssText = '';
            source.style[key] = parsed[key] || '';
            for (const owner of [tag, 'span']) {
                if (attribute === false) {
                    source.style.cssText = '';
                } else if (typeof attribute == 'function') {
                    source.setAttribute('style', attribute(source.style.cssText, owner) || '');
                }
                const policy = options.styleSanitizers[property];
                const value = source.style[key];
                source.style[key] = '';
                source.style[key] =
                    policy === false
                        ? ''
                        : typeof policy == 'function' && value
                        ? policy(value, owner) || ''
                        : value;
            }
            delete format[key];
            if (source.style[key]) {
                format[key] = source.style[key];
            }
        }
    };
}
