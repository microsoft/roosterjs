import {
    createWordStyleLookup,
    getWordStyle,
    sanitizeWordValue as sanitize,
} from './createWordStyleLookup';
import type {
    DOMCreator,
    DomToModelOptionForSanitizing,
    FormatParser,
    SpellCheckFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Recover Word's character proofing flag, which the browser drops from CSSOM.
 */
export function createWordProofingParser(
    html: string,
    options: Partial<
        Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>
    >,
    domCreator?: DOMCreator
): FormatParser<SpellCheckFormat> {
    const getRawStyles = createWordStyleLookup(html, 'mso-no-proof', domCreator);

    return (format, element) => {
        const standard = element.getAttribute('spellcheck')?.toLowerCase();

        // Explicit HTML remains authoritative even if its sanitizer rejects it.
        if (standard == '' || standard == 'true' || standard == 'false') {
            return;
        }

        const raw = getRawStyles(element);

        if (!raw) {
            return;
        }

        const style = sanitize(raw, options.attributeSanitizers, 'style', element.tagName);
        const value = getWordStyle(element, style ?? '', 'mso-no-proof');
        const native = value
            ? sanitize(value, options.styleSanitizers, 'mso-no-proof', element.tagName)
                  ?.trim()
                  .toLowerCase()
            : undefined;

        if (native == 'yes' || native == 'no') {
            const value = sanitize(
                String(native == 'no'),
                options.attributeSanitizers,
                'spellcheck',
                element.tagName
            )?.toLowerCase();

            if (value == '' || value == 'true' || value == 'false') {
                format.spellCheck = value != 'false';
            }
        }
    };
}
