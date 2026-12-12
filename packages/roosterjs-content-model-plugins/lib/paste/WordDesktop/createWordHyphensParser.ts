import { createSuppliedFormatParser, normalizeHyphens } from 'roosterjs-content-model-dom';
import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type {
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Native no-auto permits supplied optional hyphens. It does not disable them.
 * Source authority is captured before General/list reconstruction changes owners.
 */
export function createWordHyphensParser(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    creator?: DOMCreator,
    defaults?: DomToModelOption
) {
    const native = createWordStyleLookup(html, 'mso-hyphenate', creator);
    const canonical = createWordStyleLookup(html, 'hyphens', creator);
    const document = creator?.htmlToDOM(html);
    const governing = new WeakSet<HTMLElement>();
    const initialized = new WeakSet<Node>();
    const hasCanonical = (element: HTMLElement) => {
        const probe = element.ownerDocument.createElement('span');
        probe.setAttribute('style', canonical(element));
        return !!probe.style.hyphens;
    };
    const bodyAuthority =
        !!document && (hasCanonical(document.documentElement) || hasCanonical(document.body));
    const initialize = (element: HTMLElement) => {
        const root = element.getRootNode();
        if (!initialized.has(root)) {
            initialized.add(root);
            const nodes = Array.from((root as ParentNode).querySelectorAll<HTMLElement>('*'));
            if (root.nodeType == 1) {
                nodes.unshift(root as HTMLElement);
            }
            for (const node of nodes) {
                if (
                    bodyAuthority ||
                    hasCanonical(node) ||
                    (node.parentElement && governing.has(node.parentElement))
                ) {
                    governing.add(node);
                }
            }
        }
    };
    const overridden =
        options.formatParserOverride?.hyphens !== undefined ||
        defaults?.formatParserOverride?.hyphens !== undefined;
    if (!overridden) {
        options.formatParserOverride = {
            ...options.formatParserOverride,
            hyphens: createSuppliedFormatParser(
                {
                    get styleSanitizers() {
                        return options.styleSanitizers || {};
                    },
                    get attributeSanitizers() {
                        return options.attributeSanitizers || {};
                    },
                },
                'hyphens',
                'hyphens',
                style => style.hyphens,
                (style, value) => {
                    style.removeProperty('hyphens');
                    if (value) {
                        style.hyphens = value;
                    }
                },
                normalizeHyphens,
                undefined,
                {
                    style: native,
                    fallback: (element, raw) => {
                        if (!/^(P|H[1-6])$/.test(element.tagName) || governing.has(element)) {
                            return;
                        }
                        const value = getWordStyle(element, raw, 'mso-hyphenate');
                        return value &&
                            sanitizeWordValue(
                                value,
                                options.styleSanitizers,
                                'mso-hyphenate',
                                element.tagName.toLowerCase()
                            )
                                ?.trim()
                                .toLowerCase() == 'none'
                            ? 'manual'
                            : undefined;
                    },
                }
            ),
        };
    }
    return initialize;
}
