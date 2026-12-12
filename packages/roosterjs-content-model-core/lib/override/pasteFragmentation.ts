import {
    applyFormat,
    createModelToDomContext,
    getFragmentationKeys,
    normalizeFragmentation,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelBlockFormat,
    ContentModelBlockGroup,
    ContentModelTableRowFormat,
    DomToModelOptionForSanitizing,
    ElementProcessor,
    FormatParser,
    FragmentationFormat,
    ReadonlyContentModelParagraph,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

const properties = {
    breakBefore: 'break-before',
    breakAfter: 'break-after',
    breakInside: 'break-inside',
};
const keys: (keyof FragmentationFormat)[] = ['breakBefore', 'breakAfter', 'breakInside'];

type Source = {
    tag: string;
    style: string;
    parent?: Source;
    declared: (keyof FragmentationFormat)[];
    accepted?: CSSStyleDeclaration;
    values: Partial<Record<keyof FragmentationFormat, string | null>>;
};

/**
 * @internal
 * Operation-local source ancestry and final-owner policy. Neither state nor
 * callbacks become inherited model formatting or survive a later render.
 */
export function createPasteFragmentation(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<FragmentationFormat> | null,
    child?: ElementProcessor<ParentNode>,
    sourceBody?: HTMLElement,
    getInsertParagraph?: () => ReadonlyContentModelParagraph | undefined
) {
    const sources = new WeakMap<Node, Source>();
    let depth = 0;

    function snapshot(element: HTMLElement, parent?: Source): Source {
        return {
            tag: element.tagName.toLowerCase(),
            style: element.getAttribute('style') || '',
            parent,
            declared: keys.filter(key => !!element.style[key]),
            values: {},
        };
    }

    function capture(node: ParentNode, parent?: Source) {
        let source = parent;
        if (node.nodeType == 1) {
            const element = node as HTMLElement;
            source = snapshot(element, parent);
            sources.set(element, source);
        }
        Array.from(node.children).forEach(element => capture(element, source));
    }

    function sanitize(value: string, sanitizer: ValueSanitizer | undefined, tag: string) {
        return sanitizer === false
            ? ''
            : typeof sanitizer == 'function'
            ? sanitizer(value, tag) || ''
            : value;
    }

    function pair(value: string, key: keyof FragmentationFormat, tag: string) {
        if (!value) {
            return undefined;
        }
        const property = properties[key];
        value =
            normalizeFragmentation(
                sanitize(value, options.styleSanitizers[property], tag),
                key == 'breakInside'
            ) || '';
        if (!value) {
            return undefined;
        }
        const legacy = sanitize(
            value == 'page' ? 'always' : value,
            options.styleSanitizers['page-' + property],
            tag
        )
            .trim()
            .toLowerCase();
        return legacy == 'auto' || legacy == 'avoid'
            ? legacy
            : legacy == 'always' && key != 'breakInside'
            ? 'page'
            : undefined;
    }

    function resolve(
        source: Source,
        key: keyof FragmentationFormat,
        doc: Document
    ): string | undefined {
        if (!(key in source.values)) {
            if (!source.accepted) {
                const probe = doc.createElement(source.tag);
                probe.setAttribute(
                    'style',
                    sanitize(source.style, options.attributeSanitizers.style, source.tag)
                );
                source.accepted = probe.style;
            }
            const supplied = source.accepted[key].trim().toLowerCase();
            let value: string | undefined;
            if (supplied == 'inherit') {
                value = source.parent ? resolve(source.parent, key, doc) : 'auto';
                // Absence on the immediate parent is initial; denied state is not.
                if (source.parent && source.parent.values[key] === '') {
                    value = 'auto';
                }
            } else {
                value =
                    supplied == 'initial' || supplied == 'unset'
                        ? 'auto'
                        : normalizeFragmentation(supplied, key == 'breakInside');
            }
            source.values[key] = value
                ? pair(value, key, source.tag) || null
                : supplied || source.declared.indexOf(key) >= 0
                ? null
                : '';
        }
        return source.values[key] || undefined;
    }

    const parse: FormatParser<FragmentationFormat> = (format, element, context, defaults) => {
        const ownerKeys = getFragmentationKeys(element.tagName);
        if (parser === null || !ownerKeys.length) {
            return;
        }
        const source = sources.get(element);
        const probe = element.ownerDocument.createElement(element.tagName);
        const values = ownerKeys.map(key =>
            source ? resolve(source, key, element.ownerDocument) : undefined
        );
        probe.style.cssText = source?.accepted?.cssText || '';
        keys.forEach(key => (probe.style[key] = ''));
        ownerKeys.forEach((key, index) => {
            const value = values[index];
            if (value) {
                probe.style[key] = value;
            }
        });
        (parser || context.defaultFormatParsers.fragmentation)?.(format, probe, context, defaults);
    };

    function finalize(group: ContentModelBlockGroup, doc: Document) {
        const context = createModelToDomContext();
        function owner(
            format: ContentModelTableRowFormat,
            tag: string,
            row: boolean = false,
            targetFormat?: ContentModelBlockFormat
        ) {
            const ownerKeys = getFragmentationKeys(tag.toUpperCase());
            if (!ownerKeys.some(key => format[key] !== undefined)) {
                return;
            }
            const probe = doc.createElement(tag);
            const outputFormat = { ...targetFormat, ...format };
            applyFormat(probe, context.formatAppliers.block, outputFormat, context);
            applyFormat(
                probe,
                row ? context.formatAppliers.tableRow : context.formatAppliers.container,
                outputFormat,
                context
            );
            probe.setAttribute(
                'style',
                sanitize(probe.style.cssText, options.attributeSanitizers.style, tag.toLowerCase())
            );
            ownerKeys.forEach(key => {
                const value =
                    format[key] === undefined
                        ? undefined
                        : pair(probe.style[key], key, tag.toLowerCase());
                delete format[key];
                if (value && (key != 'breakInside' || value != 'page')) {
                    Object.assign(format, { [key]: value });
                }
            });
        }
        const root = group;
        function visit(group: ContentModelBlockGroup) {
            group.blocks.forEach((block, index) => {
                if (block.blockType == 'Paragraph') {
                    const target = group == root && index == 0 ? getInsertParagraph?.() : undefined;
                    owner(
                        block.format,
                        block.decorator?.tagName || target?.decorator?.tagName || 'div',
                        false,
                        target?.format
                    );
                } else if (block.blockType == 'Table') {
                    block.rows.forEach(row => {
                        owner(row.format, 'tr', true);
                        row.cells.forEach(visit);
                    });
                } else if ('blocks' in block) {
                    if (block.blockGroupType == 'FormatContainer') {
                        owner(block.format, block.tagName);
                    } else if (block.blockGroupType == 'ListItem') {
                        owner(block.format as ContentModelBlockFormat, 'li');
                    }
                    visit(block);
                }
            });
        }
        visit(group);
    }

    const processChildren: ElementProcessor<ParentNode> = (group, element, context) => {
        if (depth++ == 0) {
            const body =
                sourceBody || (element.nodeName == 'BODY' ? (element as HTMLElement) : undefined);
            let parent = body?.parentElement ? snapshot(body.parentElement) : undefined;
            if (body && body !== element) {
                parent = snapshot(body, parent);
            }
            capture(element, parent);
        }
        try {
            (child || context.defaultElementProcessors.child)?.(group, element, context);
        } finally {
            if (--depth == 0 && element.ownerDocument) {
                finalize(group, element.ownerDocument);
            }
        }
    };

    return {
        parse,
        processChildren,
        mapSource: (source: HTMLElement, target: HTMLElement) => {
            const snapshot = sources.get(source);
            if (snapshot) {
                sources.set(target, snapshot);
            }
        },
    };
}
