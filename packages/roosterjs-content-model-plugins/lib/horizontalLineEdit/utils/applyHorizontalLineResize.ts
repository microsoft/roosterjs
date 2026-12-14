import { isElementOfType, isNodeOfType, mutateBlock } from 'roosterjs-content-model-dom';
import type { HorizontalLineResizeContext } from '../types/HorizontalLineResizeContext';
import type {
    IEditor,
    ReadonlyContentModelBlockGroup,
    ReadonlyContentModelDivider,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Update divider dimensions in the content model for the default renderer, and resolve the next
 * line if rendering replaces its DOM node. Preserve appearance and unchanged height constraints.
 */
export function applyHorizontalLineResize(
    editor: IEditor,
    context: HorizontalLineResizeContext,
    nextLine?: HTMLHRElement
) {
    const {
        line,
        dimensions,
        originalDimensions,
        widthAdjustment,
        heightAdjustment,
        defaultBorderFormat,
        useBorderBox,
    } = context;
    let nextDivider: ReadonlyContentModelDivider | undefined;
    let nextElement = nextLine;

    if (
        !editor.isDisposed() &&
        editor.getDOMHelper().isNodeInEditor(line) &&
        (dimensions.width !== originalDimensions.width ||
            dimensions.height !== originalDimensions.height)
    ) {
        editor.formatContentModel(
            model => {
                nextDivider = nextLine ? findDivider(model, nextLine) : undefined;
                const target = findDivider(model, line, true /* forUpdate */);

                if (!target) {
                    return false;
                }

                const divider = mutateBlock(target);
                Object.assign(divider.format, defaultBorderFormat);
                divider.format.display = 'table';
                divider.format.useBorderBox = useBorderBox;
                divider.format.width =
                    dimensions.width - (useBorderBox ? 0 : widthAdjustment) + 'px';
                divider.format.minWidth = '0';
                divider.format.maxWidth = 'none';
                if (
                    dimensions.height !== originalDimensions.height ||
                    defaultBorderFormat.borderTop ||
                    defaultBorderFormat.borderBottom
                ) {
                    divider.format.height =
                        dimensions.height - (useBorderBox ? 0 : heightAdjustment) + 'px';
                }
                if (dimensions.height !== originalDimensions.height) {
                    divider.format.minHeight = '0';
                    divider.format.maxHeight = 'none';
                }

                return true;
            },
            {
                apiName: 'HorizontalLineEdit',
                onNodeCreated: (model, node) => {
                    if (
                        model === nextDivider &&
                        isNodeOfType(node, 'ELEMENT_NODE') &&
                        isElementOfType(node, 'hr')
                    ) {
                        nextElement = node;
                    }
                },
            }
        );
    }

    return nextElement;
}

function findDivider(
    group: ReadonlyContentModelBlockGroup,
    element: HTMLHRElement,
    forUpdate?: boolean
): ReadonlyContentModelDivider | undefined {
    for (const block of group.blocks) {
        let divider: ReadonlyContentModelDivider | undefined;

        switch (block.blockType) {
            case 'Divider':
                divider = block.cachedElement === element ? block : undefined;
                break;
            case 'BlockGroup':
                divider = findDivider(block, element, forUpdate);
                break;
            case 'Table':
                block.rows.some(row =>
                    row.cells.some(cell => !!(divider = findDivider(cell, element, forUpdate)))
                );
                break;
            case 'Paragraph':
                block.segments.some(
                    segment =>
                        segment.segmentType == 'General' &&
                        !!(divider = findDivider(segment, element, forUpdate))
                );
                break;
        }

        if (divider) {
            if (forUpdate) {
                mutateBlock(group);
                mutateBlock(block);
            }
            return divider;
        }
    }

    return undefined;
}
