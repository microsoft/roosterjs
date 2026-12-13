import { pasteWhiteSpaceFormatParser } from './pasteWhiteSpaceFormatParser';
import type {
    DomToModelContext,
    DomToModelOptionForSanitizing,
    FormatParser,
    ValueSanitizer,
    WhiteSpaceFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal External literal-text admission is separate from trusted DOM hydration.
 * Authorize both the source and the actual generated span before setting the flag.
 */
export function createPastePreservedText(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<WhiteSpaceFormat> | null
): NonNullable<DomToModelContext['getPreservedText']> {
    return (node, context, requested) => {
        const owner = requested
            ? node.parentElement
            : node.parentElement?.closest<HTMLElement>('[data-rooster-preserve-spaces]');
        if (
            !owner ||
            parser === null ||
            (!requested &&
                (owner.tagName != 'SPAN' ||
                    owner.getAttribute('data-rooster-preserve-spaces') != 'true'))
        ) {
            return undefined;
        }
        for (
            let child = node.parentElement;
            child && child !== owner;
            child = child.parentElement
        ) {
            if (!/^(SPAN|B|I|U|S|STRIKE|EM|STRONG|A|CODE|SUB|SUP)$/.test(child.tagName)) {
                return undefined;
            }
        }
        const tag = owner.tagName.toLowerCase();
        const sourceStyle = owner.getAttribute('style') || '';
        const source = owner.ownerDocument.createElement(tag);
        const accepted = sanitize(sourceStyle, options.attributeSanitizers.style, tag);
        if (accepted === null || accepted !== sourceStyle) {
            return undefined;
        }
        source.setAttribute('style', accepted);
        if (
            source.style.whiteSpace &&
            sanitize(source.style.whiteSpace, options.styleSanitizers['white-space'], tag) !==
                source.style.whiteSpace
        ) {
            return undefined;
        }
        if (
            !requested &&
            sanitize('true', options.attributeSanitizers['data-rooster-preserve-spaces'], tag) !==
                'true'
        ) {
            return undefined;
        }
        const output = owner.ownerDocument.createElement('span');
        const style = sanitize('white-space:pre-wrap', options.attributeSanitizers.style, 'span');
        output.setAttribute('style', style || '');
        if (
            output.style.whiteSpace != 'pre-wrap' ||
            sanitize('pre-wrap', options.styleSanitizers['white-space'], 'span') !== 'pre-wrap' ||
            sanitize(
                'true',
                options.attributeSanitizers['data-rooster-preserve-spaces'],
                'span'
            ) !== 'true'
        ) {
            return undefined;
        }
        const format: WhiteSpaceFormat = {};
        (parser || pasteWhiteSpaceFormatParser)(format, output, context, {});
        return format.whiteSpace == 'pre-wrap' ? node.nodeValue || '' : undefined;
    };
}

function sanitize(value: string, sanitizer: ValueSanitizer | undefined, tag: string) {
    return sanitizer === false
        ? null
        : typeof sanitizer == 'function'
        ? sanitizer(value, tag)
        : value;
}
