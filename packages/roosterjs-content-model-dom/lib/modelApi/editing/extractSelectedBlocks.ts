import { mutateBlock } from '../common/mutate';
import type {
    ContentModelFormatContainerFormat,
    ReadonlyContentModelBlock,
    ReadonlyContentModelBlockGroup,
    ReadonlyContentModelFormatContainer,
    ShallowMutableContentModelFormatContainer,
    ShallowMutableContentModelGeneralBlock,
    ShallowMutableContentModelListItem,
} from 'roosterjs-content-model-types';

interface Part {
    selected: boolean;
    blocks: ReadonlyContentModelBlock[];
}

/**
 * Lift selected ordered blocks out of matching format scopes in one tree traversal.
 * Table cells are independent roots. Unselected tails keep their scopes; split
 * semantic owners retain their attributes but never duplicate an element ID.
 */
export function extractSelectedBlocks(
    root: ReadonlyContentModelBlockGroup,
    selected: ReadonlySet<ReadonlyContentModelBlock>,
    matches: (container: ReadonlyContentModelFormatContainer) => boolean
) {
    function children(group: ReadonlyContentModelBlockGroup, active: boolean): Part[] {
        const result: Part[] = [];
        for (const block of group.blocks) {
            for (const part of visit(block, active)) {
                const last = result[result.length - 1];
                if (last?.selected === part.selected) {
                    last.blocks.push(...part.blocks);
                } else if (part.blocks.length) {
                    result.push(part);
                }
            }
        }
        return result;
    }

    function visit(block: ReadonlyContentModelBlock, active: boolean): Part[] {
        if (block.blockType == 'Table') {
            block.rows.forEach(row =>
                row.cells.forEach(cell => {
                    const blocks = flatten(children(cell, false));
                    if (!sameBlocks(cell.blocks, blocks)) {
                        mutateBlock(block);
                        mutateBlock(cell).blocks = blocks;
                    }
                })
            );
        } else if (block.blockType == 'BlockGroup') {
            const inScope = active || (block.blockGroupType == 'FormatContainer' && matches(block));
            const parts = children(block, inScope);
            if (inScope && parts.some(part => part.selected)) {
                let hasIdentity = false;
                return parts.map((part, index) => {
                    let blocks = part.blocks;
                    if (block.blockGroupType == 'FormatContainer') {
                        const format = part.selected
                            ? semanticFormat(block.format)
                            : { ...block.format };
                        if (hasIdentity) {
                            delete format.id;
                        }
                        if (index > 0) {
                            delete format.breakBefore;
                        }
                        if (index < parts.length - 1) {
                            delete format.breakAfter;
                        }
                        if (!part.selected || Object.keys(format).length > 0) {
                            const split: ShallowMutableContentModelFormatContainer = {
                                ...mutateBlock(block),
                                tagName: part.selected ? 'div' : block.tagName,
                                format,
                                blocks,
                            };
                            delete split.cachedElement;
                            if (part.selected) {
                                delete split.zeroFontSize;
                            }
                            hasIdentity = hasIdentity || !!format.id;
                            blocks = [split];
                        }
                    } else if (block.blockGroupType == 'General') {
                        const element = block.element.cloneNode(false) as HTMLElement;
                        if (hasIdentity) {
                            element.removeAttribute('id');
                        }
                        hasIdentity = hasIdentity || element.hasAttribute('id');
                        const split: ShallowMutableContentModelGeneralBlock = {
                            ...mutateBlock(block),
                            format: { ...block.format },
                            element,
                            blocks,
                        };
                        delete split.cachedElement;
                        blocks = [split];
                    } else if (!part.selected && block.levels.length > 0) {
                        const split: ShallowMutableContentModelListItem = {
                            ...mutateBlock(block),
                            format: { ...block.format },
                            blocks,
                        };
                        delete split.cachedElement;
                        blocks = [split];
                    }
                    return { selected: active && part.selected, blocks };
                });
            }
            const blocks = flatten(parts);
            if (!sameBlocks(block.blocks, blocks)) {
                mutateBlock(block).blocks = blocks;
            }
        }
        return [{ selected: active && selected.has(block), blocks: [block] }];
    }

    const blocks = flatten(children(root, false));
    if (!sameBlocks(root.blocks, blocks)) {
        mutateBlock(root).blocks = blocks;
    }
}

function semanticFormat(format: Readonly<ContentModelFormatContainerFormat>) {
    const result: ContentModelFormatContainerFormat = {};
    for (const key of ['id', 'role', 'ariaLevel', 'ariaDescribedBy', 'title'] as const) {
        if (format[key] !== undefined) {
            Object.assign(result, { [key]: format[key] });
        }
    }
    return result;
}

function flatten(parts: Part[]) {
    return ([] as ReadonlyContentModelBlock[]).concat(...parts.map(part => part.blocks));
}

function sameBlocks(
    first: readonly ReadonlyContentModelBlock[],
    second: readonly ReadonlyContentModelBlock[]
) {
    return first.length == second.length && first.every((block, index) => block === second[index]);
}
