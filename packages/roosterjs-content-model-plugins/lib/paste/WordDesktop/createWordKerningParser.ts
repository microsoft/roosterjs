import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type {
    ContentModelSegmentFormat,
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    DomToModelContext,
    FormatParser,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * FWriteCssFontKerning exports the unsigned hpsKern field divided by two.
 * The HTML importer's size clamp is not an exporter bound.
 */
export function createWordKerningParser(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    domCreator?: DOMCreator,
    defaults?: DomToModelOption,
    marker: boolean = false
): FormatParser<ContentModelSegmentFormat> & {
    initializeBody: (context: DomToModelContext) => void;
} {
    const lookup = createWordStyleLookup(html, 'mso-font-kerning', domCreator);
    const body = domCreator?.htmlToDOM(html)?.body;
    const bodyStyle = body?.getAttribute('style') || '';
    const initialized = new WeakSet<DomToModelContext>();
    const parse: FormatParser<ContentModelSegmentFormat> = (format, element) => {
        if (
            options.formatParserOverride?.kerning !== undefined ||
            defaults?.formatParserOverride?.kerning !== undefined
        ) {
            delete format.nativeKerningThresholdPt;
            return;
        }
        const tag = element.tagName.toLowerCase();
        const inheritedStandard = format.fontKerning;
        const inheritedThreshold = format.nativeKerningThresholdPt;
        const source = element.tagName == 'BODY' ? bodyStyle : lookup(element);
        const raw = sanitizeWordValue(source, options.attributeSanitizers, 'style', tag) || '';
        const input = getWordStyle(element, raw, 'mso-font-kerning');
        const value =
            input && sanitizeWordValue(input, options.styleSanitizers, 'mso-font-kerning', tag);
        const scalar = value?.trim().toLowerCase();
        if (scalar && /^(?:\d+(?:\.\d+)?|\.\d+)pt$/.test(scalar)) {
            const threshold = Number(scalar.slice(0, -2));
            if (
                Number.isFinite(threshold) &&
                threshold <= 32767.5 &&
                Number.isInteger(threshold * 2)
            ) {
                format.nativeKerningThresholdPt = threshold;
                delete format.fontKerning;
            }
        }
        // Recover explicit reset keywords before sanitization can remove them.
        const canonical = getWordStyle(element, raw, 'font-kerning')?.trim().toLowerCase();
        if (
            canonical &&
            /^(auto|normal|none|initial|revert|revert-layer|inherit|unset)$/.test(canonical)
        ) {
            const accepted = sanitizeWordValue(
                canonical,
                options.styleSanitizers,
                'font-kerning',
                tag
            );
            if (accepted == canonical) {
                delete format.nativeKerningThresholdPt;
                if (canonical != 'inherit' && canonical != 'unset') {
                    format.fontKerning =
                        canonical == 'normal' || canonical == 'none' ? canonical : 'auto';
                } else {
                    format.fontKerning = inheritedStandard;
                    if (inheritedStandard === undefined && inheritedThreshold !== undefined) {
                        format.nativeKerningThresholdPt = inheritedThreshold;
                    }
                }
            }
        }
        if (format.nativeKerningThresholdPt === undefined) {
            return;
        }
        const probe = element.ownerDocument.createElement('span');
        let safe = raw == source;
        // Validate both future branches independently. Never feed a transformed
        // whole style back through a non-idempotent sanitizer.
        for (const branch of format.nativeKerningThresholdPt == 0 ? ['none'] : ['none', 'normal']) {
            for (const owner of new Set([tag, marker ? 'li' : 'span'])) {
                probe.style.cssText = element.style.cssText;
                probe.style.fontKerning = branch;
                const output = probe.style.cssText;
                const whole = sanitizeWordValue(
                    output,
                    options.attributeSanitizers,
                    'style',
                    owner
                );
                const property = sanitizeWordValue(
                    branch,
                    options.styleSanitizers,
                    'font-kerning',
                    owner
                );
                safe = safe && whole == output && property == branch;
            }
        }
        if (!safe) {
            delete format.nativeKerningThresholdPt;
        }
    };
    return Object.assign(parse, {
        initializeBody: (context: DomToModelContext) => {
            if (body && !initialized.has(context)) {
                initialized.add(context);
                const format: ContentModelSegmentFormat = {};
                parse(format, body, context, {});
                if (
                    format.nativeKerningThresholdPt !== undefined ||
                    format.fontKerning !== undefined
                ) {
                    Object.assign(context.segmentFormat, format);
                    const raw =
                        sanitizeWordValue(
                            bodyStyle,
                            options.attributeSanitizers,
                            'style',
                            'body'
                        ) || '';
                    const probe = body.ownerDocument.createElement('span');
                    probe.setAttribute('style', raw);
                    const size = sanitizeWordValue(
                        probe.style.fontSize,
                        options.styleSanitizers,
                        'font-size',
                        'body'
                    );
                    probe.style.fontSize = size || '';
                    const parser =
                        options.formatParserOverride?.fontSize === undefined
                            ? defaults?.formatParserOverride?.fontSize === undefined
                                ? context.defaultFormatParsers.fontSize
                                : defaults.formatParserOverride.fontSize
                            : options.formatParserOverride.fontSize;
                    parser?.(context.segmentFormat, probe, context, {});
                }
            }
        },
    });
}
