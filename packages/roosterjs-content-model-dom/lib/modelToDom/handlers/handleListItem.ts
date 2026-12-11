import { applyFormat } from '../utils/applyFormat';
import { applyMetadata } from '../utils/applyMetadata';
import { applyWordLikeListStyles } from '../../modelApi/list/applyWordLikeListStyles';
import { isGenericRoleElement } from '../../domUtils/isGenericRoleElement';
import { reuseCachedElement } from '../../domUtils/reuseCachedElement';
import { setParagraphNotImplicit } from '../../modelApi/block/setParagraphNotImplicit';
import { stackFormat } from '../utils/stackFormat';
import { unwrap } from '../../domUtils/unwrap';
import type {
    ContentModelBlockHandler,
    ContentModelListItem,
    ContentModelSegmentFormat,
    ModelToDomContext,
    ModelToDomListStackItem,
} from 'roosterjs-content-model-types';

const HtmlRoleAttribute = 'role';
const PresentationRoleValue = 'presentation';

/**
 * @internal
 */
export const handleListItem: ContentModelBlockHandler<ContentModelListItem> = (
    doc: Document,
    parent: Node,
    listItem: ContentModelListItem,
    context: ModelToDomContext,
    refNode: Node | null
) => {
    refNode = context.modelHandlers.list(doc, parent, listItem, context, refNode);

    const { nodeStack } = context.listFormat;
    const wordLikeStyles = (context.experimentalFeatures?.indexOf('WordLikeStyles') ?? -1) >= 0;
    const leafLevel: Partial<ModelToDomListStackItem> = nodeStack?.[nodeStack.length - 1] ?? {};
    const itemRefNode = leafLevel.refNode || null;
    const listParent = leafLevel.node || parent;
    const level = listItem.levels[listItem.levels.length - 1];

    let li: HTMLLIElement;
    let isNewlyCreated = false;

    if (listItem.cachedElement) {
        li = listItem.cachedElement;

        // Check if the cached LI is used as refNode under another list level,
        // since we know we are going to move it under the current listParent,
        // we need to update the refNode of the previous list level to avoid removing it later
        for (let i = 0; i < nodeStack.length - 1; i++) {
            if (nodeStack[i].refNode === li) {
                nodeStack[i].refNode = li.nextSibling;
            }
        }

        leafLevel.refNode = reuseCachedElement(
            listParent,
            li,
            itemRefNode,
            context.rewriteFromModel
        );
    } else {
        li = doc.createElement('li');
        isNewlyCreated = true;

        // It is possible listParent is the same with parent param.
        // This happens when outdent a list item to cause it has no list level
        listParent.insertBefore(li, itemRefNode?.parentNode == listParent ? itemRefNode : null);
        context.rewriteFromModel.addedBlockElements.push(li);
        listItem.cachedElement = li;
    }

    if (level) {
        if (wordLikeStyles) {
            applyWordLikeListStyles(listItem, context.implicitFormat.direction);
        }

        applyFormat(li, context.formatAppliers.segment, listItem.formatHolder.format, context);
        applyFormat(li, context.formatAppliers.listItemThread, level.format, context);

        // Need to apply metadata after applying listItem format since the list numbers value relies on the result of list thread handling
        applyMetadata(level, context.metadataAppliers.listItem, listItem.format, context);

        // Need to apply listItemElement formats after applying metadata since the list numbers value relies on the result of metadata handling
        applyFormat(li, context.formatAppliers.listItemElement, listItem.format, context);

        stackFormat(context, getFormatShownByListItem(listItem), () => {
            stackFormat(
                context,
                listItem.format.direction ? { direction: listItem.format.direction } : null,
                () => {
                    context.modelHandlers.blockGroupChildren(doc, li, listItem, context);
                }
            );
        });
    } else {
        // There is no level for this list item, that means it should be moved out of the list
        // For each paragraph, make it not implicit so it will have a DIV around it, to avoid more paragraphs connected together
        listItem.blocks.forEach(setParagraphNotImplicit);

        context.modelHandlers.blockGroupChildren(doc, li, listItem, context);

        unwrap(li);
    }

    // Add role="presentation" to all generic role elements inside the LI element
    // This is to make sure the elements are announced correctly by screen readers
    // when using arrow keys to navigate the list.
    for (let index = 0; index < li.children.length; index++) {
        const element = li.children.item(index);
        if (isGenericRoleElement(element)) {
            element.setAttribute(HtmlRoleAttribute, PresentationRoleValue);
        }
    }

    if (isNewlyCreated) {
        context.onNodeCreated?.(listItem, li);
    }

    return refNode;
};

// The LI shows its format holder's font, size, color, and weight through its own style, so its children
// can skip them. Turning italic or underline on is different: that wraps text in I or U, and the LI has no
// text of its own when it is formatted, so its children must still write them. Turning them off is a style
// the LI writes itself when needed (font-style: normal or text-decoration: none), so false values stay.
function getFormatShownByListItem(listItem: ContentModelListItem): ContentModelSegmentFormat {
    const format = { ...listItem.formatHolder.format };

    if (format.italic) {
        delete format.italic;
    }

    if (format.underline) {
        delete format.underline;
    }

    return format;
}
