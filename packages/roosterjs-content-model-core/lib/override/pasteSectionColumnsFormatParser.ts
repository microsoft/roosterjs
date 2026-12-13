import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    SectionColumnsFormat,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal Native candidates and supplied CSS use the same effective canonical parser.
 */
export function createPasteSectionColumnsFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<SectionColumnsFormat> | null
): FormatParser<SectionColumnsFormat> {
    return (format, element, context, defaultStyle) => {
        delete format.columnCount;
        delete format.columnGap;
        if (parser === null) {
            return;
        }
        const projected =
            context.sectionColumnsProjection?.target === element
                ? context.sectionColumnsProjection
                : undefined;
        const supplied = !!(
            element.style.columns ||
            element.style.columnCount ||
            element.style.columnWidth ||
            element.style.columnGap
        );
        if (!supplied && !projected && parser === undefined) {
            return;
        }
        const tag = element.tagName.toLowerCase();
        const source = element.cloneNode(false) as HTMLElement;
        source.setAttribute(
            'style',
            projected?.style ??
                sanitize(
                    element.getAttribute('style') || '',
                    Object.prototype.hasOwnProperty.call(options.attributeSanitizers, 'style')
                        ? options.attributeSanitizers.style
                        : undefined,
                    tag
                )
        );
        for (const property of ['columns', 'column-width', 'column-count', 'column-gap']) {
            const value = source.style.getPropertyValue(property);
            const policy = Object.prototype.hasOwnProperty.call(options.styleSanitizers, property)
                ? options.styleSanitizers[property]
                : undefined;
            if (value || policy === false) {
                source.style.setProperty(property, '');
                source.style.setProperty(property, sanitize(value, policy, tag));
            }
        }
        if (projected) {
            if (projected.format.columnCount !== undefined) {
                source.style.columnCount = String(projected.format.columnCount);
            }
            if (projected.format.columnGap !== undefined) {
                source.style.columnGap = projected.format.columnGap;
            }
        }
        (parser === undefined ? context.defaultFormatParsers.sectionColumns : parser)?.(
            format,
            source,
            context,
            defaultStyle
        );
    };
}

function sanitize(value: string, policy: ValueSanitizer | undefined, tag: string) {
    return policy === false ? '' : typeof policy == 'function' ? policy(value, tag) || '' : value;
}
