import { applyFormat } from '../utils/applyFormat';
import { handleSegmentCommon } from '../utils/handleSegmentCommon';
import { isNodeOfType } from '../../domUtils/isNodeOfType';
import { reuseCachedElement } from '../../domUtils/reuseCachedElement';
import { stackFormat } from '../utils/stackFormat';
import { wrap } from '../../domUtils/wrap';
import type {
    ContentModelBlockHandler,
    ContentModelGeneralBlock,
    ContentModelGeneralSegment,
    ContentModelSegmentHandler,
    ModelToDomContext,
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

    if (
        refNode &&
        node.parentNode == parent &&
        !context.kerningScopes?.has(group) &&
        !node.style.getPropertyValue('line-break') &&
        !node.style.hyphens &&
        !node.style.getPropertyValue('-webkit-line-break') &&
        !node.style.getPropertyValue('text-autospace')
    ) {
        refNode = reuseCachedElement(parent, node, refNode, context.rewriteFromModel);
    } else {
        node = node.cloneNode() as HTMLElement;
        group.element = node as HTMLElement;

        applyFormat(node, context.formatAppliers.general, group.format, context);

        parent.insertBefore(node, refNode);
        context.rewriteFromModel.addedBlockElements.push(node);
    }

    context.onNodeCreated?.(group, node);
    handleChildren(doc, node, group, context, node.getAttribute('lang'));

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
        handleChildren(doc, node, group, context, node.getAttribute('lang'));
    }

    if (isNodeOfType(node, 'ELEMENT_NODE')) {
        const element = isRubyAnnotation ? node : wrap(doc, node, 'span');

        handleSegmentCommon(doc, node, element, group, context, segmentNodes);
        if (element != node) {
            // Alignment belongs to the editable General scope, not an unselected outer wrapper.
            element.style.removeProperty('ruby-align');
        }
        applyFormat(node, context.formatAppliers.general, group.format, context);

        context.onNodeCreated?.(group, node);
    }

    if (!isRubyAnnotation) {
        handleChildren(doc, node, group, context, node.getAttribute('lang') ?? group.format.lang);
    }
};

function handleChildren(
    doc: Document,
    node: HTMLElement,
    group: ContentModelGeneralBlock | ContentModelGeneralSegment,
    context: ModelToDomContext,
    lang: string | null | undefined
) {
    const callback = () => context.modelHandlers.blockGroupChildren(doc, node, group, context);

    if (lang === null || lang === undefined) {
        callback();
    } else {
        stackFormat(context, { lang }, callback);
    }
}
