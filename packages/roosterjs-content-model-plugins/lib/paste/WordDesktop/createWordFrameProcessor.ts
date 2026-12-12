import {
    addBlock,
    cloneModel,
    createContentModelDocument,
    formatContainerProcessor,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelBlockGroup,
    DomToModelContext,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    ElementProcessorMap,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

type Options = DomToModelOption &
    Partial<
        Pick<
            DomToModelOptionForSanitizing,
            'attributeSanitizers' | 'styleSanitizers' | 'additionalDisallowedTags'
        >
    >;

/**
 * @internal Recognize the qualified paragraph-owned fallback, never an ordinary data table.
 */
export function createWordFrameProcessor(
    options: Options,
    defaults: DomToModelOption | undefined,
    owned: Readonly<Partial<ElementProcessorMap>>
) {
    const callerProcessors = { ...defaults?.processorOverride, ...options.processorOverride };
    return (
        group: ContentModelBlockGroup,
        element: HTMLElement,
        context: DomToModelContext
    ): boolean => {
        if (
            element.tagName != 'DIV' ||
            element.closest('table') ||
            element.parentElement?.closest('[contenteditable="false"]')
        ) {
            return false;
        }
        const table = onlyElement(element);
        const section = table && onlyElement(table);
        const row = section?.tagName == 'TBODY' ? onlyElement(section) : section;
        const cell = row && onlyElement(row);
        if (
            table?.tagName != 'TABLE' ||
            row?.tagName != 'TR' ||
            cell?.tagName != 'TD' ||
            (section != row && section?.tagName != 'TBODY') ||
            !attributes(element, ['style']) ||
            !attributes(table, [
                'width',
                'align',
                'cellspacing',
                'cellpadding',
                'hspace',
                'vspace',
            ]) ||
            !attributes(row, []) ||
            (section != row && !attributes(section!, [])) ||
            !attributes(cell, ['align', 'valign', 'style', 'colspan', 'rowspan']) ||
            !['colspan', 'rowspan'].every(
                name => !cell.hasAttribute(name) || cell.getAttribute(name) == '1'
            ) ||
            !['cellspacing', 'cellpadding', 'hspace', 'vspace'].every(
                name => table.getAttribute(name) == '0'
            ) ||
            table.getAttribute('align')?.toLowerCase() != 'left' ||
            cell.getAttribute('align')?.toLowerCase() != 'left' ||
            cell.getAttribute('valign')?.toLowerCase() != 'top' ||
            !positive(table.getAttribute('width') || '') ||
            !zeroPadding(cell.getAttribute('style') || '')
        ) {
            return false;
        }
        const raw = element.getAttribute('style') || '';
        const accepted = sanitize(raw, options.attributeSanitizers, 'style', 'div');
        const declarations: Record<string, string> = {};
        for (const declaration of accepted.split(';')) {
            if (!declaration.trim()) {
                continue;
            }
            const match = /^\s*([\w-]+)\s*:\s*([^:;]+)\s*$/.exec(declaration);
            if (
                !match ||
                Object.prototype.hasOwnProperty.call(declarations, match[1].toLowerCase())
            ) {
                return false;
            }
            const name = match[1].toLowerCase();
            declarations[name] = sanitize(
                match[2].trim().toLowerCase(),
                options.styleSanitizers,
                name,
                'div'
            )
                .trim()
                .toLowerCase();
        }
        const required = {
            'mso-element': 'frame',
            'mso-element-frame-hspace': '0pt',
            'mso-element-frame-vspace': '0pt',
            'mso-element-wrap': 'around',
            'mso-element-anchor-vertical': 'paragraph',
            'mso-element-anchor-horizontal': 'column',
            'mso-element-left': 'left',
            'mso-element-top': '0pt',
        };
        if (
            Object.keys(declarations).length != 9 ||
            !Object.keys(required).every(
                name => declarations[name] == required[name as keyof typeof required]
            ) ||
            !/^\d+(?:\.\d+)?pt$/.test(declarations['mso-element-frame-width'] || '') ||
            !positive((declarations['mso-element-frame-width'] || '').slice(0, -2))
        ) {
            return false;
        }
        const nodes = [element, table, ...(section != row ? [section!] : []), row, cell];
        const keys = [
            'element',
            'child',
            '*',
            ...nodes.map(node => node.tagName.toLowerCase()),
            ...Array.from(cell.querySelectorAll('*')).map(node => node.tagName.toLowerCase()),
        ];
        if (
            keys.some(key => {
                const name = key as keyof ElementProcessorMap;
                return (
                    Object.prototype.hasOwnProperty.call(callerProcessors, name) ||
                    (Object.prototype.hasOwnProperty.call(options.processorOverride || {}, name) &&
                        options.processorOverride?.[name] !== owned[name])
                );
            })
        ) {
            return false;
        }
        if (
            nodes.some(
                node =>
                    options.additionalDisallowedTags?.indexOf(node.tagName.toLowerCase()) !== -1 &&
                    !!options.additionalDisallowedTags
            )
        ) {
            return true;
        }
        const source = createContentModelDocument();
        const target = element.ownerDocument.createElement('div');
        const previous = context.containerProjection;
        context.containerProjection = { sources: nodes.slice(1), target };
        try {
            context.elementProcessors.table?.(source, table as HTMLTableElement, context);
            const parsed = source.blocks.find(block => block.blockType == 'Table');
            if (
                !parsed ||
                parsed.blockType != 'Table' ||
                parsed.rows.length != 1 ||
                parsed.rows[0].cells.length != 1
            ) {
                source.blocks.forEach(block => addBlock(group, block));
                return true;
            }
            const parsedCell = parsed.rows[0].cells[0];
            target.style.display = 'flow-root';
            target.style.boxSizing = 'border-box';
            target.style.minWidth = 'min-content';
            if (parsed.format.width) {
                target.style.width = parsed.format.width;
            }
            if (parsed.format.htmlAlign == (parsed.format.direction == 'rtl' ? 'end' : 'start')) {
                target.style.float = 'left';
            }
            const textAlign = parsedCell.format.textAlign || parsedCell.format.htmlAlign;
            if (textAlign) {
                target.style.textAlign = textAlign;
            }
            for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
                const key = `padding${side}` as const;
                if (parsedCell.format[key]) {
                    target.style[key] = parsedCell.format[key]!;
                }
            }
            const destination = createContentModelDocument();
            formatContainerProcessor(destination, target, context);
            const container = destination.blocks[0];
            if (
                container?.blockType == 'BlockGroup' &&
                container.blockGroupType == 'FormatContainer'
            ) {
                container.blocks = cloneModel({
                    blockGroupType: 'Document',
                    blocks: parsedCell.blocks,
                }).blocks;
                addBlock(group, container);
            }
            return true;
        } finally {
            context.containerProjection = previous;
        }
    };
}

function onlyElement(parent: HTMLElement): HTMLElement | undefined {
    const children = Array.from(parent.childNodes).filter(
        node => node.nodeType != 8 && (node.nodeType != 3 || !!node.textContent?.trim())
    );
    return children.length == 1 && children[0].nodeType == 1
        ? (children[0] as HTMLElement)
        : undefined;
}

function attributes(element: HTMLElement, allowed: string[]) {
    return Array.from(element.attributes).every(
        attribute => allowed.indexOf(attribute.name.toLowerCase()) >= 0
    );
}

function positive(value: string) {
    return /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)) && Number(value) > 0;
}

function zeroPadding(style: string) {
    const declarations = style.split(';').filter(value => !!value.trim());
    return (
        declarations.length > 0 &&
        declarations.every(value =>
            /^\s*padding(?:-(?:top|right|bottom|left))?\s*:\s*0(?:pt|px)?\s*$/i.test(value)
        )
    );
}

function sanitize(
    value: string,
    policies: Record<string, ValueSanitizer> | undefined,
    key: string,
    tag: string
) {
    const policy =
        policies && Object.prototype.hasOwnProperty.call(policies, key) ? policies[key] : undefined;
    return policy === false ? '' : typeof policy == 'function' ? policy(value, tag) || '' : value;
}
