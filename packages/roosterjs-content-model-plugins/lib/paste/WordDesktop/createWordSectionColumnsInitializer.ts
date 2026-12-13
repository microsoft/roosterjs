import { sanitizeWordValue } from './createWordStyleLookup';
import {
    normalizeSectionColumnCount,
    normalizeSectionColumnGap,
} from 'roosterjs-content-model-dom';
import type {
    DOMCreator,
    DomToModelOptionForSanitizing,
    SectionColumnsFormat,
} from 'roosterjs-content-model-types';

type Options = Partial<
    Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>
>;
const properties = ['mso-columns', 'page', 'columns', 'column-count', 'column-gap', 'column-width'];

/**
 * @internal Recover only supplied top-level named equal-column records. Page
 * declarations need their own tokenized boundary: CSSOM drops custom properties
 * inside @page. Temporary custom properties retain declaration authority on an
 * ordinary style probe, never on output HTML.
 */
export function createWordSectionColumnsInitializer(
    html: string,
    options: Options,
    domCreator?: DOMCreator,
    fragment?: DocumentFragment
) {
    const inline = new WeakMap<HTMLElement, string>();
    fragment
        ?.querySelectorAll<HTMLElement>('div')
        .forEach(element => inline.set(element, element.getAttribute('style') || ''));
    const pages = new Map<string, { value: string; important: boolean }>();
    const rules: { selector: string; style: string }[] = [];
    const document = domCreator?.htmlToDOM(html);
    document?.querySelectorAll('style').forEach(node => {
        node.textContent = rewrite(node.textContent || '');
        for (const rule of topLevelRules(node.textContent)) {
            const name = /^@page\s+([a-z_][\w-]*)\s*$/i.exec(rule.header);
            if (!name || rule.nested) {
                continue;
            }
            const probe = document.createElement('div');
            probe.setAttribute('style', rule.body);
            const value = probe.style.getPropertyValue('--rooster-source-mso-columns');
            const important =
                probe.style.getPropertyPriority('--rooster-source-mso-columns') == 'important';
            if (
                Array.from(probe.style).indexOf('--rooster-source-mso-columns') >= 0 &&
                (!pages.get(name[1])?.important || important)
            ) {
                pages.set(name[1], { value, important });
            }
        }
        Array.from(node.sheet?.cssRules || []).forEach(rule => {
            if (rule.type == CSSRule.STYLE_RULE) {
                const style = rule as CSSStyleRule;
                rules.push({
                    selector: style.selectorText,
                    style: style.style.cssText.replace(/--rooster-source-/g, ''),
                });
            }
        });
    });

    return (element: HTMLElement) => {
        if (element.tagName != 'DIV' || !pages.size) {
            return undefined;
        }
        for (const attribute of ['class', 'id']) {
            const value = element.getAttribute(attribute);
            if (
                value !== null &&
                sanitizeWordValue(value, options.attributeSanitizers, attribute, 'div') !== value
            ) {
                return undefined;
            }
        }
        const raw =
            rules
                .filter(rule => element.matches(rule.selector))
                .map(rule => rule.style)
                .join(';') +
            ';' +
            (inline.get(element) ?? element.getAttribute('style') ?? '');
        const source = element.ownerDocument.createElement('div');
        source.setAttribute('style', rewrite(raw));
        const supplied = Array.from(source.style);
        const countSupplied =
            supplied.indexOf('--rooster-source-column-count') >= 0 ||
            supplied.indexOf('--rooster-source-columns') >= 0;
        const gapSupplied = supplied.indexOf('--rooster-source-column-gap') >= 0;
        const width = source.style.getPropertyValue('--rooster-source-column-width');
        if (width && !/^(auto|initial|unset)$/i.test(width.trim())) {
            return undefined;
        }
        const accepted = sanitizeWordValue(raw, options.attributeSanitizers, 'style', 'div');
        if (accepted === null) {
            return undefined;
        }
        source.setAttribute('style', rewrite(accepted));
        const page = sanitizeWordValue(
            source.style.getPropertyValue('--rooster-source-page').trim(),
            options.styleSanitizers,
            'page',
            'div'
        );
        const record = page && pages.get(page.trim());
        if (!record) {
            return undefined;
        }
        const metadata = sanitizeWordValue(
            'mso-columns:' + record.value,
            options.attributeSanitizers,
            'style',
            'style'
        );
        source.setAttribute('style', rewrite(metadata || ''));
        const value = sanitizeWordValue(
            source.style.getPropertyValue('--rooster-source-mso-columns'),
            options.styleSanitizers,
            'mso-columns',
            'div'
        );
        const match =
            value &&
            /^\s*([1-9]\d*)\s+even\s+((?:\d+(?:\.\d+)?|\.\d+)(?:pt|px|pc|in|cm|mm|q)|0)\s*$/i.exec(
                value
            );
        if (!match) {
            return undefined;
        }
        const count = normalizeSectionColumnCount(match[1]);
        const gap = normalizeSectionColumnGap(match[2]);
        if (count === undefined || gap === undefined) {
            return undefined;
        }
        const format: SectionColumnsFormat = {};
        if (!countSupplied) {
            format.columnCount = count;
        }
        if (!gapSupplied) {
            format.columnGap = gap;
        }
        return { target: element, format, style: accepted };
    };
}

function rewrite(style: string) {
    if (/--rooster-source-/i.test(style)) {
        return '';
    }
    const property = new RegExp('^(\\s*)(' + properties.join('|') + ')\\s*:', 'i');
    let result = '';
    let quote = '';
    let depth = 0;
    let declaration = true;
    for (let i = 0; i < style.length; i++) {
        const char = style[i];
        if (char == '\\') {
            result += char + (style[++i] || '');
        } else if (quote) {
            result += char;
            if (char == quote) {
                quote = '';
            }
        } else if (char == '"' || char == "'") {
            quote = char;
            result += char;
            declaration = false;
        } else if (char == '/' && style[i + 1] == '*') {
            const end = style.indexOf('*/', i + 2);
            if (end < 0) {
                return '';
            }
            result += ' ';
            i = end + 1;
        } else {
            const match = declaration && property.exec(style.slice(i));
            if (match) {
                result += match[1] + '--rooster-source-' + match[2].toLowerCase() + ':';
                i += match[0].length - 1;
                declaration = false;
                continue;
            }
            result += char;
            if (char == '{') {
                depth++;
                declaration = true;
            } else if (char == '}') {
                if (--depth < 0) {
                    return '';
                }
                declaration = false;
            } else if (char == ';') {
                declaration = true;
            } else if (!/\s/.test(char)) {
                declaration = false;
            }
        }
    }
    return quote || depth != 0 ? '' : result;
}

function topLevelRules(css: string) {
    const result: { header: string; body: string; nested: boolean }[] = [];
    let start = 0;
    let body = 0;
    let depth = 0;
    let quote = '';
    let nested = false;
    let header = '';
    for (let i = 0; i < css.length; i++) {
        const char = css[i];
        if (char == '\\') {
            i++;
        } else if (quote) {
            if (char == quote) {
                quote = '';
            }
        } else if (char == '"' || char == "'") {
            quote = char;
        } else if (char == '{') {
            if (depth++ == 0) {
                header = css.slice(start, i).trim();
                body = i + 1;
                nested = false;
            } else {
                nested = true;
            }
        } else if (char == '}') {
            if (--depth == 0) {
                result.push({ header, body: css.slice(body, i), nested });
                start = i + 1;
            }
        } else if (char == ';' && depth == 0) {
            start = i + 1;
        }
    }
    return result;
}
