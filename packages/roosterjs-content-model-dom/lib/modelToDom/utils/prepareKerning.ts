import { resolveKerningSizePt } from '../../domUtils/resolveKerningSizePt';
import type {
    ContentModelBlockGroup,
    ContentModelDocument,
    ContentModelSegmentFormat,
    KerningProjection,
    ModelToDomContext,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Compute before rendering: child DOM styles are not final during appliers.
 */
export function prepareKerning(model: ContentModelDocument, context: ModelToDomContext) {
    const plan = new WeakMap<object, KerningProjection>();
    const paragraphs = new Set<object>();
    const scopes = new Set<object>();
    const rootSize = context.rootFontSize ? (context.rootFontSize * 3) / 4 : undefined;
    const initial: KerningProjection = {
        format: {},
        sizePt: resolveKerningSizePt(context.containerFontSize, undefined, rootSize),
    };
    const resolve = (format: ContentModelSegmentFormat | undefined, parent: KerningProjection) => {
        const effective = { ...parent.format, ...format };
        if (format?.fontKerning !== undefined) {
            delete effective.nativeKerningThresholdPt;
        } else if (format?.nativeKerningThresholdPt !== undefined) {
            delete effective.fontKerning;
        }
        const sizePt = resolveKerningSizePt(format?.fontSize, parent.sizePt, rootSize);
        const threshold = effective.nativeKerningThresholdPt;
        const value =
            effective.fontKerning ??
            (threshold === undefined
                ? undefined
                : threshold === 0
                ? 'none'
                : sizePt === undefined || effective.superOrSubScriptSequence
                ? 'unresolved'
                : sizePt >= threshold
                ? 'normal'
                : 'none');
        return { format: effective, sizePt, value } as KerningProjection;
    };
    const visit = (group: ContentModelBlockGroup, parent: KerningProjection): boolean => {
        let native = parent.format.nativeKerningThresholdPt !== undefined;
        group.blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                const scope = resolve(
                    { ...block.decorator?.format, ...block.segmentFormat },
                    parent
                );
                plan.set(block, scope);
                if (scope.format.nativeKerningThresholdPt !== undefined) {
                    paragraphs.add(block);
                }
                block.segments.forEach(segment => {
                    const projection = resolve(segment.format, scope);
                    plan.set(segment, projection);
                    if (projection.format.nativeKerningThresholdPt !== undefined) {
                        paragraphs.add(block);
                    }
                    if (segment.segmentType == 'General') {
                        if (visit(segment, projection)) {
                            paragraphs.add(block);
                        }
                    }
                });
                native = paragraphs.has(block) || native;
            } else if (block.blockType == 'Table') {
                block.rows.forEach(row =>
                    row.cells.forEach(cell => {
                        const scope = resolve(cell.format, parent);
                        plan.set(cell, scope);
                        native = visit(cell, scope) || native;
                    })
                );
            } else if (block.blockType == 'BlockGroup') {
                if (block.blockGroupType == 'ListItem') {
                    const marker = resolve(block.formatHolder.format, parent);
                    plan.set(block, marker);
                    plan.set(block.formatHolder, marker);
                    // The marker is presentation on LI, not body authority.
                    native =
                        visit(block, parent) ||
                        marker.format.nativeKerningThresholdPt !== undefined ||
                        native;
                } else {
                    const scope = resolve(block.format, parent);
                    plan.set(block, scope);
                    native = visit(block, scope) || native;
                }
            }
        });
        if (native) {
            scopes.add(group);
        }
        return native;
    };
    const documentScope = resolve(model.format, initial);
    plan.set(model, documentScope);
    visit(model, documentScope);
    context.kerningPlan = plan;
    context.kerningParagraphs = paragraphs;
    context.kerningScopes = scopes;
}

/**
 * @internal
 */
export function withKerning<T>(node: object, context: ModelToDomContext, callback: () => T): T {
    const previous = context.kerningProjection;
    context.kerningProjection = context.kerningPlan?.get(node);
    try {
        return callback();
    } finally {
        context.kerningProjection = previous;
    }
}
