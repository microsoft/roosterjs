import { getStyles } from '../utils/getStyles';
import type { DOMCreator, ValueSanitizer } from 'roosterjs-content-model-types';

/**
 * @internal
 * Recover native scalar declarations lost by CSSOM using the shared inliner's source order.
 */
export function createWordStyleLookup(html: string, property: string, domCreator?: DOMCreator) {
    let rules: { selector: string; value: string }[] | undefined;

    return (element: HTMLElement) => {
        if (!rules) {
            rules = [];
            const doc = domCreator?.htmlToDOM(html);

            doc?.querySelectorAll('style').forEach(style => {
                style.textContent = (style.textContent || '').replace(
                    new RegExp('(^|[;{])(\\s*)' + property + '\\s*:', 'gi'),
                    '$1$2--rooster-native:'
                );
                if (style.sheet) {
                    Array.from(style.sheet.cssRules).forEach(rule => {
                        if (rule.type == CSSRule.STYLE_RULE) {
                            const css = rule as CSSStyleRule;
                            const value = css.style.getPropertyValue('--rooster-native');
                            if (value) {
                                rules?.push({ selector: css.selectorText, value });
                            }
                        }
                    });
                }
            });
        }
        let inheritedStyle = '';
        rules.forEach(rule => {
            if (element.matches(rule.selector)) {
                inheritedStyle += property + ':' + rule.value + ';';
            }
        });
        return inheritedStyle + (element.getAttribute('style') || '');
    };
}

/**
 * @internal
 */
export function getWordStyle(element: HTMLElement, raw: string, property: string) {
    const source = element.ownerDocument.createElement('span');
    source.setAttribute('style', raw);
    const styles = getStyles(source);
    const key = Object.keys(styles).find(name => name.toLowerCase() == property);
    return key ? styles[key] : undefined;
}

/**
 * @internal
 */
export function sanitizeWordValue(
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
