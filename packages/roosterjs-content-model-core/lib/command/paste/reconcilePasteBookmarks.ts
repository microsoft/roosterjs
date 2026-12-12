import {
    areSameFormats,
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    deleteSelection,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelBlockGroup,
    ContentModelDocument,
    ContentModelEntity,
    ContentModelLink,
    IdFormat,
    LinkFormat,
    ReadonlyContentModelDocument,
} from 'roosterjs-content-model-types';

interface Target {
    id?: string;
    name?: string;
    update: (id: string | undefined, name: string | undefined) => void;
}

/**
 * @internal
 * Rebind only references to targets supplied by this paste, after policy conversion.
 */
export function reconcilePasteBookmarks(
    document: Document,
    destination: ReadonlyContentModelDocument,
    source: ContentModelDocument,
    customMerge: boolean
) {
    const targets: Target[] = [];
    const links: LinkFormat[] = [];
    const domLinks: HTMLElement[] = [];

    function idTarget(format: IdFormat) {
        if (format.id) {
            targets.push({ id: format.id, update: id => (format.id = id) });
        }
    }

    function elementTarget(element: HTMLElement, format?: IdFormat) {
        const name = element.tagName == 'A' ? element.getAttribute('name') || undefined : undefined;
        if (element.tagName == 'A' && element.hasAttribute('href')) {
            domLinks.push(element);
        }
        if (element.id || name) {
            targets.push({
                id: element.id || undefined,
                name,
                update: (id, name) => {
                    if (id) {
                        element.id = id;
                        if (format?.id) {
                            format.id = id;
                        }
                    }
                    if (name) {
                        element.setAttribute('name', name);
                    }
                },
            });
        }
    }

    function entityTarget(entity: ContentModelEntity) {
        entity.wrapper = entity.wrapper.cloneNode(true) as HTMLElement;
        if (entity.entityFormat.id) {
            entity.wrapper.id = entity.entityFormat.id;
        }
        elementTarget(entity.wrapper, entity.entityFormat);
        entity.wrapper
            .querySelectorAll<HTMLElement>('[id],a[name],a[href]')
            .forEach(element => elementTarget(element));
    }

    function visit(group: ContentModelBlockGroup) {
        for (const block of group.blocks) {
            if ('id' in block.format) {
                idTarget(block.format);
            }
            switch (block.blockType) {
                case 'Paragraph': {
                    let previous: ContentModelLink | undefined;
                    let formats: LinkFormat[] = [];
                    for (const segment of block.segments) {
                        const link = segment.link;
                        if (link) {
                            links.push(link.format);
                            if (
                                previous &&
                                areSameFormats(previous.format, link.format) &&
                                areSameFormats(previous.dataset, link.dataset)
                            ) {
                                formats.push(link.format);
                            } else {
                                formats = [link.format];
                                const run = formats;
                                targets.push({
                                    id: link.format.anchorId,
                                    name: link.format.name,
                                    update: (id, name) =>
                                        run.forEach(format => {
                                            if (id) {
                                                format.anchorId = id;
                                            }
                                            if (name) {
                                                format.name = name;
                                            }
                                        }),
                                });
                            }
                        }
                        if (segment.segmentType != 'SelectionMarker') {
                            previous = link;
                        }
                        if (segment.segmentType == 'General') {
                            elementTarget(segment.element);
                            visit(segment);
                        } else if (segment.segmentType == 'Image') {
                            idTarget(segment.format);
                        } else if (segment.segmentType == 'Entity') {
                            entityTarget(segment);
                        }
                    }
                    break;
                }
                case 'Table':
                    block.rows.forEach(row => row.cells.forEach(visit));
                    break;
                case 'BlockGroup':
                    if (block.blockGroupType == 'General') {
                        elementTarget(block.element);
                    }
                    visit(block);
                    break;
                case 'Entity':
                    entityTarget(block);
                    break;
            }
        }
    }

    visit(source);
    if (!targets.some(target => target.id || target.name)) {
        return;
    }

    // Work on an isolated copy: neither selection deletion nor rendering may touch live DOM.
    const surviving = cloneModel(destination, { includeCachedElement: false });
    if (!customMerge) {
        deleteSelection(surviving);
    }
    const container = document.createElement('div');
    contentModelToDom(document, container, surviving, createModelToDomContext());
    const used = new Set<string>();
    container.querySelectorAll('[id],a[name]').forEach(element => {
        if (element.id) {
            used.add(element.id);
        }
        const name = element.tagName == 'A' && element.getAttribute('name');
        if (name) {
            used.add(name);
        }
    });
    const reserved = new Set(used);
    const ids = new Map<string, Target>();
    const names = new Map<string, Target>();
    for (const target of targets) {
        for (const [value, map] of [
            [target.id, ids],
            [target.name, names],
        ] as const) {
            if (value) {
                reserved.add(value);
                if (!map.has(value)) {
                    map.set(value, target);
                }
            }
        }
    }
    const replacements = new Map<Target, Map<string, string>>();
    for (const target of targets) {
        const aliases = new Map<string, string>();
        for (const value of [target.id, target.name]) {
            if (value && !aliases.has(value)) {
                let replacement = value;
                if (used.has(value)) {
                    let suffix = 1;
                    do {
                        replacement = value + '_' + suffix++;
                    } while (reserved.has(replacement));
                }
                used.add(replacement);
                reserved.add(replacement);
                aliases.set(value, replacement);
            }
        }
        replacements.set(target, aliases);
        target.update(
            target.id ? aliases.get(target.id) : undefined,
            target.name ? aliases.get(target.name) : undefined
        );
    }
    for (const link of links) {
        if (link.href) {
            link.href = rewrite(link.href);
        }
    }
    for (const link of domLinks) {
        const href = link.getAttribute('href');
        const replacement = href && rewrite(href);
        if (replacement && replacement != href) {
            link.setAttribute('href', replacement);
        }
    }

    function rewrite(href: string | undefined) {
        if (href?.charAt(0) == '#' && href.length > 1) {
            let key: string;
            try {
                key = decodeURIComponent(href.slice(1));
            } catch {
                // Invalid percent escapes are not a resolvable local bookmark reference.
                return href;
            }
            const target = ids.get(key) || names.get(key);
            const replacement = target && replacements.get(target)?.get(key);
            if (replacement && replacement != key) {
                return '#' + encodeURIComponent(replacement);
            }
        }
        return href;
    }
}
