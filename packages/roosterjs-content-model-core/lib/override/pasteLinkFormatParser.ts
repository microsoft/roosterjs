import { isUnsafeUrl } from 'roosterjs-content-model-dom';
import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    LinkFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteLinkFormatParser(
    options: DomToModelOptionForSanitizing,
    key: 'link' | 'linkTitle',
    parserOverride?: FormatParser<LinkFormat> | null
): FormatParser<LinkFormat> {
    return (format, element, context, defaultStyle) => {
        const title = element.getAttribute('title');
        const sanitizer = Object.prototype.hasOwnProperty.call(options.attributeSanitizers, 'title')
            ? options.attributeSanitizers.title
            : undefined;

        if (title !== null && (element.tagName == 'A' || format.href)) {
            let value =
                typeof sanitizer == 'function'
                    ? sanitizer(title, element.tagName)
                    : sanitizer === false
                    ? null
                    : title;

            // A descendant's title becomes link metadata, so honor its destination policy too.
            if (
                value !== null &&
                !isUnsafeUrl(value) &&
                element.tagName != 'A' &&
                typeof sanitizer == 'function'
            ) {
                value = sanitizer(value, 'A');
            }

            if (value !== null && isUnsafeUrl(value)) {
                value = null;
            }

            if (value !== title) {
                element = element.cloneNode(false) as HTMLElement;

                if (value === null) {
                    element.removeAttribute('title');
                } else {
                    element.setAttribute('title', value);
                }
            }
        }

        const parser =
            parserOverride === undefined ? context.defaultFormatParsers[key] : parserOverride;

        parser?.(format, element, context, defaultStyle);
    };
}
