import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    KerningFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Untrusted creation/paste imports CSS, never editor provenance metadata.
 */
export function createPasteKerningFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<KerningFormat> | null
): FormatParser<KerningFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
            delete format.fontKerning;
            delete format.nativeKerningThresholdPt;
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
        const parsed = { ...format };
        (parser || context.defaultFormatParsers.kerning)?.(parsed, source, context, defaultStyle);
        if (parsed.fontKerning !== undefined) {
            const canonical = parsed.fontKerning;
            for (const owner of new Set([tag, 'span'])) {
                source.style.cssText = '';
                source.style.fontKerning = parsed.fontKerning || '';
                if (attribute === false) {
                    source.style.cssText = '';
                } else if (typeof attribute == 'function') {
                    source.setAttribute('style', attribute(source.style.cssText, owner) || '');
                }
                const policy = options.styleSanitizers['font-kerning'];
                const value = source.style.fontKerning;
                source.style.fontKerning = '';
                source.style.fontKerning =
                    policy === false
                        ? ''
                        : typeof policy == 'function' && value
                        ? policy(value, owner) || ''
                        : value;
                parsed.fontKerning = /^(auto|normal|none)$/.test(source.style.fontKerning)
                    ? (source.style.fontKerning as KerningFormat['fontKerning'])
                    : undefined;
            }
            if (parsed.fontKerning !== canonical) {
                delete parsed.nativeKerningThresholdPt;
            }
        }
        if ('fontKerning' in parsed) {
            format.fontKerning = parsed.fontKerning;
        }
        if ('nativeKerningThresholdPt' in parsed) {
            format.nativeKerningThresholdPt = parsed.nativeKerningThresholdPt;
        }
    };
}
