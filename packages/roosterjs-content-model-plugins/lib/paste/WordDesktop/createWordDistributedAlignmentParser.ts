import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type {
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    FormatParser,
    TextAlignFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Project Word's final-line distribution onto standard CSS. Other justification
 * modes do not imply this behavior; supplied standard last-line CSS has authority.
 */
export function createWordDistributedAlignmentParser(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    domCreator?: DOMCreator,
    defaultOptions?: DomToModelOption
): FormatParser<TextAlignFormat> {
    const lookup = createWordStyleLookup(html, 'text-justify', domCreator);

    return (format, element) => {
        if (
            format.textAlign != 'justify' ||
            options.formatParserOverride?.textAlign !== undefined ||
            defaultOptions?.formatParserOverride?.textAlign !== undefined
        ) {
            return;
        }

        const raw = lookup(element);
        const source = element.ownerDocument.createElement('span');
        source.setAttribute('style', raw);

        if (source.style.textAlignLast || source.style.getPropertyValue('all')) {
            return;
        }

        const tag = element.tagName.toLowerCase();
        const accepted = sanitizeWordValue(raw, options.attributeSanitizers, 'style', tag);
        source.setAttribute('style', accepted || '');
        if (source.style.textAlignLast || source.style.getPropertyValue('all')) {
            return;
        }
        const native = getWordStyle(element, accepted || '', 'text-justify');
        const value = native
            ? sanitizeWordValue(native, options.styleSanitizers, 'text-justify', tag)
            : null;

        if (value?.trim().toLowerCase() != 'distribute-all-lines') {
            return;
        }

        source.setAttribute(
            'style',
            sanitizeWordValue(
                'text-align-last:justify',
                options.attributeSanitizers,
                'style',
                tag
            ) || ''
        );
        const projected = source.style.textAlignLast;
        source.style.textAlignLast = '';
        source.style.textAlignLast = projected
            ? sanitizeWordValue(projected, options.styleSanitizers, 'text-align-last', tag) || ''
            : '';

        if (source.style.textAlignLast) {
            format.textAlignLast = source.style.textAlignLast;
        }
    };
}
