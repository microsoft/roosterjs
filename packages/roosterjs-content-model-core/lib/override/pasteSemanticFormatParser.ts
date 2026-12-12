import type {
    AriaFormat,
    DomToModelOptionForSanitizing,
    FormatParser,
    RoleFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Apply the canonical attribute policy before parsing portable element semantics.
 */
export function createPasteSemanticFormatParser(
    options: DomToModelOptionForSanitizing,
    key: 'role' | 'aria',
    parserOverride?: FormatParser<RoleFormat & AriaFormat> | null
): FormatParser<RoleFormat & AriaFormat> {
    return (format, element, context, defaultStyle) => {
        let source = element;
        const attributes = key == 'role' ? ['role'] : ['aria-level', 'aria-describedby', 'title'];

        attributes.forEach(name => {
            const raw = source.getAttribute(name);
            const sanitizer = Object.prototype.hasOwnProperty.call(
                options.attributeSanitizers,
                name
            )
                ? options.attributeSanitizers[name]
                : undefined;

            if (raw !== null) {
                const value =
                    sanitizer === false
                        ? null
                        : typeof sanitizer == 'function'
                        ? sanitizer(raw, element.tagName)
                        : raw;

                if (value !== raw) {
                    if (source === element) {
                        source = element.cloneNode(false) as HTMLElement;
                    }
                    if (value === null) {
                        source.removeAttribute(name);
                    } else {
                        source.setAttribute(name, value);
                    }
                }
            }
        });

        const parser =
            parserOverride === undefined ? context.defaultFormatParsers[key] : parserOverride;
        parser?.(format, source, context, defaultStyle);
    };
}
