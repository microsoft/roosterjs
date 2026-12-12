import {
    copyFormat,
    createParagraph,
    isGeneralSegment,
    mutateBlock,
    ParagraphFormats,
} from 'roosterjs-content-model-dom';
import { preserveParagraphFormat } from '../utils/preserveParagraphFormat';
import { splitParagraph } from '../utils/splitParagraph';
import type {
    DeleteSelectionStep,
    ReadonlyContentModelBlockGroup,
    ShallowMutableContentModelParagraph,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const handleEnterOnParagraph: (
    formatsToPreserveOnMerge: string[]
) => DeleteSelectionStep = formatsToPreserveOnMerge => context => {
    const { paragraph, path } = context.insertPoint;
    const paraIndex = path[0]?.blocks.indexOf(paragraph) ?? -1;

    if (context.deleteResult == 'notDeleted' && paraIndex >= 0) {
        let wasImplicit = paragraph.isImplicit;
        const newPara = splitParagraph(
            context.insertPoint,
            false /* removeImplicitParagraph */,
            formatsToPreserveOnMerge
        );

        let left = paragraph;
        let right = newPara;
        let depth = 0;
        const newPath: ReadonlyContentModelBlockGroup[] = [];

        // Split inline scopes along with their enclosing paragraph, not into block children.
        // Otherwise a subsequent HTML parse (including undo) moves those blocks out of the scope.
        while (wasImplicit && path[depth + 1]) {
            const group = path[depth];
            if (!isGeneralSegment(group)) {
                break;
            }
            const parent = path[depth + 1].blocks.find(
                block => block.blockType == 'Paragraph' && block.segments.indexOf(group) >= 0
            );

            if (parent?.blockType != 'Paragraph') {
                break;
            }

            if (depth > 0) {
                left.isImplicit = false;
                right.isImplicit = false;
            }

            const segmentIndex = parent.segments.indexOf(group);
            const mutableGroup = mutateBlock(group);
            const mutableParent = mutateBlock(parent);
            const blockIndex = mutableGroup.blocks.indexOf(left);
            const continuation = {
                ...mutableGroup,
                element: group.element.cloneNode(false) as HTMLElement,
                blocks: [right, ...mutableGroup.blocks.splice(blockIndex + 1)],
            };
            const nextParent: ShallowMutableContentModelParagraph = createParagraph(
                parent.isImplicit,
                {},
                parent.segmentFormat,
                parent.decorator
            );

            copyFormat(nextParent.format, parent.format, ParagraphFormats);
            preserveParagraphFormat(formatsToPreserveOnMerge, mutableParent, nextParent);
            left.isImplicit = true;
            right.isImplicit = true;
            nextParent.segments.push(
                continuation,
                ...mutableParent.segments.splice(segmentIndex + 1)
            );
            newPath.push(continuation);
            wasImplicit = parent.isImplicit;
            left = mutableParent;
            right = nextParent;
            depth++;
        }

        const parentGroup = mutateBlock(path[depth]);
        parentGroup.blocks.splice(parentGroup.blocks.indexOf(left) + 1, 0, right);
        context.insertPoint.path = [...newPath, ...path.slice(depth)];

        context.deleteResult = 'range';
        context.lastParagraph = newPara;
        context.insertPoint.paragraph = newPara;
        if (context.formatContext) {
            context.formatContext.announceData = {
                defaultStrings: 'newLineInserted',
            };
        }
    }
};
