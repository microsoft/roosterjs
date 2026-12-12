import type { FormatHandler } from '../FormatHandler';
import type { FragmentationFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function getFragmentationKeys(tag: string): (keyof FragmentationFormat)[] {
    return tag == 'TR'
        ? ['breakInside']
        : !tag || /^(TABLE|THEAD|TBODY|TFOOT|TD|TH)$/.test(tag)
        ? []
        : ['breakBefore', 'breakAfter'];
}

/**
 * @internal
 */
export function normalizeFragmentation(
    value: string,
    inside: boolean = false
): FragmentationFormat['breakBefore'] {
    value = value.trim().toLowerCase();
    return value == 'auto' || value == 'avoid' || (!inside && value == 'page') ? value : undefined;
}

/**
 * @internal
 * CSSStyleDeclaration resolves aliases and declaration priority. Do not recover
 * a losing legacy declaration when the winning value is unsupported.
 */
export function readFragmentation(
    element: HTMLElement,
    key: keyof FragmentationFormat
): FragmentationFormat['breakBefore'] {
    const value = element.style[key]?.trim().toLowerCase() || '';
    if (value == 'inherit') {
        return element.parentElement
            ? readFragmentation(element.parentElement, key) ?? 'auto'
            : 'auto';
    }
    return value == 'initial' || value == 'unset'
        ? 'auto'
        : normalizeFragmentation(value, key == 'breakInside');
}

/**
 * @internal
 */
export const fragmentationFormatHandler: FormatHandler<FragmentationFormat> = {
    parse: (format, element) => {
        getFragmentationKeys(element.tagName).forEach(key => {
            const value = readFragmentation(element, key);
            if (value !== undefined) {
                if (key == 'breakInside') {
                    if (value != 'page') {
                        format.breakInside = value;
                    }
                } else {
                    format[key] = value;
                }
            }
        });
    },
    apply: (format, element) => {
        getFragmentationKeys(element.tagName).forEach(key => {
            const value = format[key];
            if (value !== undefined) {
                element.style[key] = value;
            }
        });
    },
};
