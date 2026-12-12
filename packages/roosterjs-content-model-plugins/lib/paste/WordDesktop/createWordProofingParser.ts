import { getStyles } from '../utils/getStyles';
import type {
    DOMCreator,
    DomToModelOptionForSanitizing,
    FormatParser,
    SpellCheckFormat,
    ValueSanitizer,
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
    let rules: { selector: string; value: string }[] | undefined;

    return (format, element) => {
        const standard = element.getAttribute('spellcheck')?.toLowerCase();

        // Explicit HTML remains authoritative even if its sanitizer rejects it.
        if (standard == '' || standard == 'true' || standard == 'false') {
            return;
        }

        if (!rules) {
            rules = [];
            const doc = domCreator?.htmlToDOM(html);

            doc?.querySelectorAll('style').forEach(style => {
                style.textContent = (style.textContent || '').replace(
                    /(^|[;{])(\s*)mso-no-proof\s*:/gi,
                    '$1$2--rooster-no-proof:'
                );

                if (style.sheet) {
                    Array.from(style.sheet.cssRules).forEach(rule => {
                        if (rule.type == CSSRule.STYLE_RULE) {
                            const css = rule as CSSStyleRule;
                            const value = css.style.getPropertyValue('--rooster-no-proof');

                            if (value) {
                                rules?.push({ selector: css.selectorText, value });
                            }
                        }
                    });
                }
            });
        }

        // Match the shared inliner's source-order precedence, not a second CSS cascade.
        let inheritedStyle = '';
        rules.forEach(rule => {
            if (element.matches(rule.selector)) {
                inheritedStyle += 'mso-no-proof:' + rule.value + ';';
            }
        });

        const source = element.ownerDocument.createElement('span');
        const raw = inheritedStyle + (element.getAttribute('style') || '');

        if (!raw) {
            return;
        }

        const style = sanitize(raw, options.attributeSanitizers, 'style', element.tagName);
        source.setAttribute('style', style ?? '');
        const styles = getStyles(source);
        const key = Object.keys(styles).find(name => name.toLowerCase() == 'mso-no-proof');
        const native = key
            ? sanitize(styles[key], options.styleSanitizers, 'mso-no-proof', element.tagName)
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

function sanitize(
    value: string,
    sanitizers: Readonly<Record<string, ValueSanitizer>> | undefined,
    name: string,
    tagName: string
): string | null {
    const sanitizer =
        sanitizers && Object.prototype.hasOwnProperty.call(sanitizers, name)
            ? sanitizers[name]
            : undefined;

    return sanitizer === false
        ? null
        : typeof sanitizer == 'function'
        ? sanitizer(value, tagName)
        : value;
}
