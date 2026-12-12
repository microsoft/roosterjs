import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type { DOMCreator, DomToModelOptionForSanitizing } from 'roosterjs-content-model-types';

/**
 * @internal
 * Recover Word's legacy ruby aliases before CSSOM discards them. Only CJK
 * justification opportunities have a qualified modern projection.
 */
export function createWordRubyAlignmentProcessor(
    html: string,
    options: Partial<
        Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>
    >,
    domCreator?: DOMCreator
) {
    const lookup = createWordStyleLookup(html, 'ruby-align', domCreator);
    return (element: HTMLElement) => {
        const raw = lookup(element);
        const tag = element.tagName.toLowerCase();
        const accepted = sanitizeWordValue(raw, options.attributeSanitizers, 'style', tag) || '';
        const value = getWordStyle(element, accepted, 'ruby-align')?.trim().toLowerCase();
        const projected =
            value == 'distribute-letter'
                ? 'space-between'
                : value == 'distribute-space'
                ? 'space-around'
                : value == 'left'
                ? 'start'
                : '';
        if (!projected) {
            return;
        }
        const rubies =
            element.tagName == 'RUBY' ? [element] : Array.from(element.querySelectorAll('ruby'));
        if (
            !rubies.length ||
            !rubies.every(ruby => {
                const clone = ruby.cloneNode(true) as HTMLElement;
                clone.querySelectorAll('rp').forEach(rp => rp.remove());
                return (
                    !!clone.querySelector('rt') &&
                    /^[\u3041-\u3096\u30a1-\u30fa\u3400-\u4dbf\u4e00-\u9fff]+$/.test(
                        clone.textContent || ''
                    )
                );
            })
        ) {
            return;
        }
        // Feed canonical formatting through the normal sanitizer/parser pipeline,
        // never apply a native fallback after that policy has rejected it.
        element.style.setProperty('ruby-align', projected);
    };
}
