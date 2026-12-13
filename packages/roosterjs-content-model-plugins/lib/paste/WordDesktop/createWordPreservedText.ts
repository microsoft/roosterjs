import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import {
    isEntityElement,
    isEntityDelimiter,
    isBlockEntityContainer,
} from 'roosterjs-content-model-dom';
import type {
    DomToModelContext,
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    ElementProcessor,
} from 'roosterjs-content-model-types';

const inlineTags = /^(SPAN|B|I|U|S|STRIKE|EM|STRONG|A|CODE|SUB|SUP)$/;
const nativeTabs = /(?:^|;)\s*(?:mso-tab-[\w-]+|tab-stops|tab-interval)\s*:/i;

/**
 * @internal The first native logical-space subset deliberately uses ASCII/pre-wrap,
 * not NBSP browser simulation. Never infer ownership from a clipped inline fragment.
 */
export function createWordPreservedText(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    defaults?: DomToModelOption,
    fragment?: DocumentFragment,
    domCreator?: DOMCreator
) {
    const inline = new WeakMap<HTMLElement, string>();
    fragment?.querySelectorAll<HTMLElement>('span').forEach(element => {
        inline.set(element, element.getAttribute('style') || '');
    });
    const fragmentHtml = /<!--StartFragment-->([\s\S]*?)<!--EndFragment-->/i.exec(html)?.[1];
    const complete =
        !!fragmentHtml &&
        /^\s*<(p|div|section|table)(?:\s[^<>]*)?>[\s\S]*<\/\1>\s*$/i.test(fragmentHtml);
    let sourceAllowed: boolean | undefined;
    const allowsSource = () => {
        if (sourceAllowed === undefined) {
            sourceAllowed = false;
            const source = domCreator?.htmlToDOM(html);
            if (!source) {
                return false;
            }
            const walker = source.createTreeWalker(source, NodeFilter.SHOW_COMMENT);
            const boundaries: Node[] = [];
            while (walker.nextNode()) {
                if (
                    /^(StartFragment|EndFragment)$/i.test(
                        walker.currentNode.nodeValue?.trim() || ''
                    )
                ) {
                    boundaries.push(walker.currentNode);
                }
            }
            if (
                boundaries.length != 2 ||
                boundaries[0].parentNode !== boundaries[1].parentNode ||
                Array.from(source.querySelectorAll('style')).some(style =>
                    nativeTabs.test((style.textContent || '').replace(/{/g, ';'))
                )
            ) {
                return false;
            }
            const rawStyles = createWordStyleLookup(html, 'white-space', domCreator);
            for (let owner = boundaries[0].parentElement; owner; owner = owner.parentElement) {
                const whiteSpace = getWordStyle(owner, rawStyles(owner), 'white-space');
                if (
                    !safe(owner, false, true) ||
                    (whiteSpace && !/^(normal|pre-wrap)$/i.test(whiteSpace.trim()))
                ) {
                    return false;
                }
            }
            sourceAllowed = true;
        }
        return sourceAllowed;
    };
    let active = false;
    const ownsText = () =>
        ['#text', 'textWithSelection', 'span', 'child'].some(key => {
            const name = key as '#text' | 'textWithSelection' | 'span' | 'child';
            return (
                (options.processorOverride?.[name] === undefined
                    ? defaults?.processorOverride?.[name]
                    : options.processorOverride[name]) !== undefined
            );
        });

    const qualifies = (node: Text) => {
        const owner = node.parentElement;
        if (
            !complete ||
            ownsText() ||
            !owner ||
            owner.tagName != 'SPAN' ||
            !owner.textContent ||
            !/^[ \u00a0]+$/.test(owner.textContent) ||
            Array.from(owner.childNodes).some(child => child.nodeType != Node.TEXT_NODE)
        ) {
            return false;
        }
        const raw = inline.get(owner);
        const native = raw && getWordStyle(owner, raw, 'mso-spacerun');
        if (
            !raw ||
            !native ||
            !hasDeclaration(raw) ||
            !allowsSource() ||
            sanitizeWordValue(raw, options.attributeSanitizers, 'style', 'span') !== raw ||
            sanitizeWordValue(native, options.styleSanitizers, 'mso-spacerun', 'span') !== native
        ) {
            return false;
        }
        let paragraph: HTMLElement | null = owner;
        while (paragraph && paragraph.tagName != 'P') {
            if (!safe(paragraph, paragraph === owner)) {
                return false;
            }
            paragraph = paragraph.parentElement;
        }
        if (!paragraph || !safe(paragraph, false, true)) {
            return false;
        }
        for (let ancestor = paragraph.parentElement; ancestor; ancestor = ancestor.parentElement) {
            if (!safe(ancestor, false, true)) {
                return false;
            }
        }
        return hasNeighbor(owner, paragraph, true) && hasNeighbor(owner, paragraph, false);
    };

    const wrap = (processor: ElementProcessor<HTMLElement>): ElementProcessor<HTMLElement> => (
        group,
        element,
        context
    ) => {
        if (active) {
            processor(group, element, context);
            return;
        }
        active = true;
        const previous = context.getPreservedText;
        const resolve: NonNullable<DomToModelContext['getPreservedText']> = (
            node,
            local,
            requested
        ) => {
            if (qualifies(node)) {
                return previous?.(node, local, true)?.replace(/\u00a0/g, ' ');
            }
            return previous?.(node, local, requested);
        };
        context.getPreservedText = resolve;
        try {
            processor(group, element, context);
        } finally {
            context.getPreservedText = previous;
            active = false;
        }
    };
    return { wrap, ownsText };
}

function hasDeclaration(raw: string) {
    // A bounded inline scalar grammar avoids recovering a token from comments,
    // quoted values, duplicate declarations or malformed native CSS.
    return (
        !/[{}"'()\/\\]/.test(raw) &&
        raw.split(';').filter(part => /^\s*mso-spacerun\s*:/i.test(part)).length == 1 &&
        /(?:^|;)\s*mso-spacerun\s*:\s*yes\s*(?:;|$)/i.test(raw)
    );
}

function safe(element: HTMLElement, owner: boolean, block: boolean = false) {
    const raw = element.getAttribute('style') || '';
    const style = element.style;
    return (
        (block || inlineTags.test(element.tagName)) &&
        !element.hasAttribute('hidden') &&
        !element.hasAttribute('contenteditable') &&
        element.getAttribute('aria-hidden') != 'true' &&
        !isEntityElement(element) &&
        !isEntityDelimiter(element) &&
        !isBlockEntityContainer(element) &&
        !/(?:^|;)\s*mso-hide\s*:/i.test(raw) &&
        !nativeTabs.test(raw) &&
        (owner || !/(?:^|;)\s*mso-spacerun\s*:/i.test(raw)) &&
        (!style.whiteSpace || style.whiteSpace == 'normal' || style.whiteSpace == 'pre-wrap') &&
        (!style.display || (block ? style.display != 'none' : style.display == 'inline')) &&
        (!style.visibility || style.visibility == 'visible') &&
        (!style.opacity || Number(style.opacity) !== 0) &&
        (!style.float || style.float == 'none') &&
        (!style.position || style.position == 'static') &&
        !style.width &&
        !style.height
    );
}

function hasNeighbor(owner: Node, paragraph: HTMLElement, before: boolean): boolean {
    let node: Node | null = owner;
    while (node && node !== paragraph) {
        const sibling: ChildNode | null = before ? node.previousSibling : node.nextSibling;
        if (!sibling) {
            node = node.parentNode;
            continue;
        }
        node = sibling;
        while (node instanceof HTMLElement) {
            if (!safe(node, false)) {
                return false;
            }
            node = before ? node.lastChild : node.firstChild;
        }
        return node?.nodeType == Node.TEXT_NODE && /\S/u.test(node.nodeValue || '');
    }
    return false;
}
