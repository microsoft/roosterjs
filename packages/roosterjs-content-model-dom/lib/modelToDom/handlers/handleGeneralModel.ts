import { applyFormat } from '../utils/applyFormat';
import { handleSegmentCommon } from '../utils/handleSegmentCommon';
import { isNodeOfType } from '../../domUtils/isNodeOfType';
import { reuseCachedElement } from '../../domUtils/reuseCachedElement';
import { wrap } from '../../domUtils/wrap';
import type {
    ContentModelBlockHandler,
    ContentModelGeneralBlock,
    ContentModelGeneralSegment,
    ContentModelSegmentHandler,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const handleGeneralBlock: ContentModelBlockHandler<ContentModelGeneralBlock> = (
    doc,
    parent,
    group,
    context,
    refNode
) => {
    let node: HTMLElement = group.element;

    if (refNode && node.parentNode == parent) {
        refNode = reuseCachedElement(parent, node, refNode, context.rewriteFromModel);
    } else {
        node = node.cloneNode() as HTMLElement;
        group.element = node as HTMLElement;

        applyFormat(node, context.formatAppliers.general, group.format, context);

        parent.insertBefore(node, refNode);
        context.rewriteFromModel.addedBlockElements.push(node);
    }

    context.onNodeCreated?.(group, node);
    context.modelHandlers.blockGroupChildren(doc, node, group, context);

    return refNode;
};

/**
 * @internal
 */
export const handleGeneralSegment: ContentModelSegmentHandler<ContentModelGeneralSegment> = (
    doc,
    parent,
    group,
    context,
    segmentNodes
) => {
    const node = group.element.cloneNode() as HTMLElement;
    const isRubyAnnotation = /^(RT|RP)$/.test(node.nodeName);
    group.element = node;
    parent.appendChild(node);

    if (isRubyAnnotation) {
        // Format annotation contents, never wrap the RT/RP away from its ruby parent.
        context.modelHandlers.blockGroupChildren(doc, node, group, context);
    }

    if (isNodeOfType(node, 'ELEMENT_NODE')) {
        const element = isRubyAnnotation ? node : wrap(doc, node, 'span');

        handleSegmentCommon(doc, node, element, group, context, segmentNodes);
        applyFormat(node, context.formatAppliers.general, group.format, context);

        context.onNodeCreated?.(group, node);
    }

    if (!isRubyAnnotation) {
        context.modelHandlers.blockGroupChildren(doc, node, group, context);
    }
};
