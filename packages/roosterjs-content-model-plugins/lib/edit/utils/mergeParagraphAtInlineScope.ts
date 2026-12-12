import {
    areSameFormats,
    isGeneralSegment,
    iterateSelections,
    mutateBlock,
    transferFragmentationBoundaries,
} from 'roosterjs-content-model-dom';
import { preserveParagraphFormat } from './preserveParagraphFormat';
import type { ReadonlyBlockAndPath } from './getLeafSiblingBlock';
import type {
    ReadonlyContentModelBlock,
    ReadonlyContentModelParagraph,
    ShallowMutableContentModelParagraph,
    ValidDeleteSelectionContext,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Join the enclosing paragraphs at an inline scope boundary, never move its children outside it.
 */
export function mergeParagraphAtInlineScope(
    context: ValidDeleteSelectionContext,
    sibling: ReadonlyBlockAndPath,
    isForward: boolean,
    formatsToPreserveOnMerge?: string[]
): boolean {
    const { path, paragraph, marker } = context.insertPoint;
    const depth = path.indexOf(sibling.path[0]);
    const scope = path[depth - 1];
    const parent =
        scope && isGeneralSegment(scope)
            ? sibling.path[0].blocks.find(
                  block => block.blockType == 'Paragraph' && block.segments.indexOf(scope) >= 0
              )
            : undefined;

    if (
        !paragraph.isImplicit ||
        depth <= 0 ||
        !isGeneralSegment(path[0]) ||
        parent?.blockType != 'Paragraph' ||
        sibling.block.blockType != 'Paragraph'
    ) {
        return false;
    }

    const left = isForward ? parent : sibling.block;
    const right = isForward ? sibling.block : parent;
    const blocks = mutateBlock(sibling.path[0]).blocks;

    const mutableLeft = mutateBlock(left);
    const mutableRight = mutateBlock(right);

    preserveParagraphFormat(formatsToPreserveOnMerge, mutableLeft, mutableRight);
    joinParagraphs(mutableLeft, mutableRight);
    blocks.splice(blocks.indexOf(right), 1);
    context.lastParagraph = undefined;
    context.deleteResult = 'range';

    iterateSelections(path[path.length - 1], (newPath, tableContext, block, segments) => {
        if (block?.blockType == 'Paragraph' && segments && segments.indexOf(marker) >= 0) {
            context.insertPoint = {
                marker,
                paragraph: mutateBlock(block),
                path: newPath,
                tableContext,
            };
            return true;
        }
    });

    return true;
}

function joinParagraphs(
    left: ShallowMutableContentModelParagraph,
    right: ShallowMutableContentModelParagraph
) {
    const last = left.segments[left.segments.length - 1];
    const first = right.segments[0];

    if (
        last?.segmentType == 'General' &&
        first?.segmentType == 'General' &&
        last.blocks.length == 1 &&
        first.blocks.length == 1 &&
        isImplicitParagraph(last.blocks[0]) &&
        isImplicitParagraph(first.blocks[0]) &&
        last.element.cloneNode(false).isEqualNode(first.element.cloneNode(false)) &&
        areSameFormats(last.format, first.format) &&
        !!last.link == !!first.link &&
        areSameFormats(last.link?.format || {}, first.link?.format || {}) &&
        areSameFormats(last.link?.dataset || {}, first.link?.dataset || {}) &&
        !!last.code == !!first.code &&
        areSameFormats(last.code?.format || {}, first.code?.format || {}) &&
        !!last.data == !!first.data &&
        areSameFormats(last.data?.format || {}, first.data?.format || {})
    ) {
        joinParagraphs(mutateBlock(last.blocks[0]), mutateBlock(first.blocks[0]));
        right.segments.shift();
    }

    left.segments.push(...right.segments);
    transferFragmentationBoundaries(left.format, right.format, 'join');
    right.segments = [];
}

function isImplicitParagraph(
    block: ReadonlyContentModelBlock
): block is ReadonlyContentModelParagraph {
    return block.blockType == 'Paragraph' && !!block.isImplicit;
}
