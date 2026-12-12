import type {
    ContentModelSegmentFormat,
    DomToModelOptionForSanitizing,
    FormatParser,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Shared source/output policy boundary for supplied inherited scalar formats.
 * Each output owner is checked against the same candidate, not the preceding
 * owner's transformed value.
 */
export function createSuppliedFormatParser(
    options: Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>,
    key: 'lineBreak' | 'hyphens',
    property: string,
    read: (style: CSSStyleDeclaration) => string | undefined,
    write: (style: CSSStyleDeclaration, value?: string) => void,
    normalize: (value: string) => string | undefined,
    parser?: FormatParser<ContentModelSegmentFormat> | null,
    source?: {
        style: (element: HTMLElement) => string;
        fallback: (element: HTMLElement, acceptedStyle: string) => string | undefined;
    },
    alias?: {
        property: string;
        source: (style: CSSStyleDeclaration) => boolean;
        output: (style: CSSStyleDeclaration) => boolean;
    }
): FormatParser<ContentModelSegmentFormat> {
    return (format, element, context, defaultStyle) => {
        if (parser === null) {
            delete format[key];
            return;
        }
        const tag = element.tagName.toLowerCase();
        const probe = element.ownerDocument.createElement(tag);
        const attribute = options.attributeSanitizers.style;
        const raw = source?.style(element) ?? element.getAttribute('style') ?? '';
        const acceptedStyle = sanitize(raw, attribute, tag);
        probe.setAttribute('style', acceptedStyle);
        const supplied = read(probe.style);
        const fallback = !supplied && source?.fallback(element, acceptedStyle);
        let value = supplied || fallback;
        if (value) {
            value = sanitize(value, options.styleSanitizers[property], tag);
            if (alias?.source(probe.style)) {
                value = sanitize(value, options.styleSanitizers[alias.property], tag);
            }
            write(probe.style, value);
        }
        const keyword = read(probe.style)?.trim().toLowerCase();
        if (
            key == 'hyphens' &&
            !parser &&
            (!keyword || keyword == 'inherit' || keyword == 'unset')
        ) {
            // Inheritance carries the accepted scalar, not a new source declaration
            // to feed through non-idempotent source/output transformations again.
            return;
        }
        const parsed = { ...format };
        (parser || context.defaultFormatParsers[key])?.(parsed, probe, context, defaultStyle);
        const candidate = parsed[key];
        if (candidate) {
            let accepted: string | undefined;
            for (const owner of new Set([tag, 'span', key == 'hyphens' ? 'div' : 'li'])) {
                write(probe.style, candidate);
                probe.setAttribute('style', sanitize(probe.style.cssText, attribute, owner));
                let output = sanitize(
                    read(probe.style) || '',
                    options.styleSanitizers[property],
                    owner
                );
                if (alias?.output(probe.style)) {
                    output = sanitize(output, options.styleSanitizers[alias.property], owner);
                }
                const normalized = normalize(output);
                if (!normalized || (accepted && normalized !== accepted)) {
                    accepted = undefined;
                    break;
                }
                accepted = normalized;
            }
            Object.assign(parsed, { [key]: accepted });
        }
        if (key in parsed) {
            Object.assign(format, { [key]: parsed[key] });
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
