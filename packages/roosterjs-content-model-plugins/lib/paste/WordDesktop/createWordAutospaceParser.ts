import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type {
    ContentModelSegmentFormat,
    DOMCreator,
    DomToModelContext,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    FormatParser,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Only the bare numeric-then-other native policy qualifies for enabled projection.
 * Other explicit native requests use a lossy disabled barrier, never category expansion.
 */
export function createWordAutospaceParser(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    domCreator?: DOMCreator,
    defaults?: DomToModelOption
): FormatParser<ContentModelSegmentFormat> & {
    initializeBody: (context: DomToModelContext, element: HTMLElement) => void;
} {
    const lookup = createWordStyleLookup(html, 'text-autospace', domCreator);
    const body = domCreator?.htmlToDOM(html)?.body;
    const initialized = new WeakSet<DomToModelContext>();
    const roots = new WeakMap<Node, { enabled: boolean; safe: boolean }>();
    const input = (element: HTMLElement) => {
        const tag = element.tagName.toLowerCase();
        const source = lookup(element);
        const raw = sanitizeWordValue(source, options.attributeSanitizers, 'style', tag) || '';
        const probe = element.ownerDocument.createElement('span');
        probe.setAttribute('style', raw);
        const canonical = probe.style.getPropertyValue('text-autospace');
        const value =
            canonical == 'normal' ||
            canonical == 'no-autospace' ||
            canonical == 'inherit' ||
            canonical == 'unset'
                ? canonical
                : getWordStyle(element, raw, 'text-autospace');
        return value === undefined
            ? getWordStyle(element, source, 'text-autospace') === undefined
                ? undefined
                : null
            : sanitizeWordValue(value, options.styleSanitizers, 'text-autospace', tag)
                  ?.trim()
                  .toLowerCase()
                  .replace(/\s+/g, ' ') ?? null;
    };
    const accept = (element: HTMLElement, value: string) =>
        sanitizeWordAutospaceOutput(element, value, options, [
            element.tagName.toLowerCase(),
            'span',
            'li',
        ]);
    const scope = (element: HTMLElement) => {
        const root = element.getRootNode();
        let result = roots.get(root);
        if (!result) {
            const elements = Array.from((root as ParentNode).querySelectorAll<HTMLElement>('*'));
            if (root.nodeType == 1) {
                elements.unshift(root as HTMLElement);
            }

            // Reconstruction can relocate independent source paragraphs. Admit a
            // native enabled scope only when every output scope can contain it.
            result = {
                enabled: elements.some(node => input(node) !== undefined),
                safe: elements.every(node => accept(node, 'no-autospace') == 'no-autospace'),
            };
            roots.set(root, result);
        }

        return result;
    };
    const parse: FormatParser<ContentModelSegmentFormat> = (format, element) => {
        if (
            options.formatParserOverride?.textAutospace !== undefined ||
            defaults?.formatParserOverride?.textAutospace !== undefined
        ) {
            return;
        }
        const value = input(element);
        let resolved: string | undefined;
        if (value == 'normal' || value == 'no-autospace') {
            resolved = value;
        } else if (value == 'ideograph-numeric ideograph-other') {
            resolved = scope(element).safe ? 'normal' : undefined;
        } else if (value !== undefined && value != 'inherit' && value != 'unset') {
            resolved = 'no-autospace';
        } else if (
            !format.textAutospace &&
            getWordStyle(element, lookup(element), 'mso-list') &&
            scope(element).enabled
        ) {
            // Rebuilt depth and marker style are not evidence of source ancestry.
            resolved = 'no-autospace';
        }
        if (resolved) {
            const accepted = accept(element, resolved);
            if (accepted) {
                format.textAutospace = accepted;
            }
        }
    };
    return Object.assign(parse, {
        initializeBody: (context: DomToModelContext, element: HTMLElement) => {
            if (body && !initialized.has(context)) {
                initialized.add(context);
                // BODY is outside StartFragment. Its native projection must also
                // be safe for the actual fragment, not just the parsed header.
                if (input(body) != 'ideograph-numeric ideograph-other' || scope(element).safe) {
                    parse(context.segmentFormat, body, context, {});
                }
            }
        },
    });
}

/**
 * @internal
 * Validate the actual generated owner after canonical marker parsing, too.
 */
export function sanitizeWordAutospaceOutput(
    element: HTMLElement,
    value: string,
    options: Partial<
        Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>
    >,
    tags: string[]
) {
    const source = element.ownerDocument.createElement('span');
    let result: string | null = value;
    for (const tag of new Set(tags)) {
        source.style.cssText = '';
        source.style.setProperty('text-autospace', result || '');
        const raw = sanitizeWordValue(
            source.style.cssText,
            options.attributeSanitizers,
            'style',
            tag
        );
        source.setAttribute('style', raw || '');
        result = source.style.getPropertyValue('text-autospace');
        result =
            result && sanitizeWordValue(result, options.styleSanitizers, 'text-autospace', tag);
    }
    return result == 'normal' || result == 'no-autospace' ? result : undefined;
}
