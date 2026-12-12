import { parseFormat } from 'roosterjs-content-model-dom';
import type {
    ContentModelSegmentFormat,
    CssRule,
    DOMCreator,
    DomToModelContext,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Recover supplied BODY ancestry outside StartFragment through the same canonical
 * parser chain as fragment elements. No mso-line-break-override translation.
 */
export function createWordLineBreakInitializer(
    html: string,
    rules: CssRule[],
    creator?: DOMCreator
) {
    const doc = creator?.htmlToDOM(html);
    const initialized = new WeakSet<DomToModelContext>();
    for (let i = rules.length - 1; doc && i >= 0; i--) {
        for (const selector of rules[i].selectors) {
            if (selector.trim()) {
                for (const element of [doc.documentElement, doc.body]) {
                    if (element?.matches(selector)) {
                        element.setAttribute(
                            'style',
                            rules[i].text + (element.getAttribute('style') || '')
                        );
                    }
                }
            }
        }
    }
    return (context: DomToModelContext, element: HTMLElement) => {
        if (doc?.body && !initialized.has(context)) {
            initialized.add(context);
            if (element.tagName != 'BODY') {
                const format: ContentModelSegmentFormat = {};
                parseFormat(
                    doc.documentElement,
                    context.formatParsers.segmentOnBlock,
                    format,
                    context
                );
                parseFormat(doc.body, context.formatParsers.segmentOnBlock, format, context);
                if (format.lineBreak !== undefined) {
                    context.segmentFormat.lineBreak = format.lineBreak;
                }
            }
        }
    };
}
