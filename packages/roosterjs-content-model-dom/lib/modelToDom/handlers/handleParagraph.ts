import { applyFormat } from '../utils/applyFormat';
import { getObjectKeys } from '../../domUtils/getObjectKeys';
import { optimize } from '../optimizers/optimize';
import { reuseCachedElement } from '../../domUtils/reuseCachedElement';
import { stackFormat } from '../utils/stackFormat';
import { unwrap } from '../../domUtils/unwrap';
import { withKerning } from '../utils/prepareKerning';
import type {
    ContentModelBlockHandler,
    ContentModelParagraph,
    ContentModelSegment,
    ContentModelSegmentFormat,
    ModelToDomContext,
    ModelToDomSegmentContext,
} from 'roosterjs-content-model-types';

const DefaultParagraphTag = 'div';

/**
 * @internal
 */
export const handleParagraph: ContentModelBlockHandler<ContentModelParagraph> = (
    doc: Document,
    parent: Node,
    paragraph: ContentModelParagraph,
    context: ModelToDomContext,
    refNode: Node | null
) => {
    let container =
        context.allowCacheElement && !context.kerningParagraphs?.has(paragraph)
            ? paragraph.cachedElement
            : undefined;

    if (container && paragraph.segments.every(x => x.segmentType != 'General' && !x.isSelected)) {
        refNode = reuseCachedElement(parent, container, refNode, context.rewriteFromModel);
    } else {
        stackFormat(context, paragraph.decorator?.tagName || null, () => {
            const needParagraphWrapper =
                !paragraph.isImplicit ||
                !!paragraph.decorator ||
                (getObjectKeys(paragraph.format).length > 0 &&
                    paragraph.segments.some(segment => segment.segmentType != 'SelectionMarker'));
            const formatOnWrapper = needParagraphWrapper
                ? {
                      ...(paragraph.decorator?.format || {}),
                      ...paragraph.segmentFormat,
                  }
                : {};

            container = doc.createElement(paragraph.decorator?.tagName || DefaultParagraphTag);

            parent.insertBefore(container, refNode);

            context.regularSelection.current = {
                block: needParagraphWrapper ? container : container.parentNode,
                segment: null,
            };

            const handleSegments = () => {
                const parent = container;

                if (parent) {
                    const firstSegment = paragraph.segments[0];

                    const segmentContext: ModelToDomSegmentContext = context;
                    const scopes: {
                        id: string;
                        element: HTMLElement;
                        format: ContentModelSegmentFormat;
                    }[] = [];

                    if (firstSegment?.segmentType == 'SelectionMarker') {
                        // Make sure there is a segment created before selection marker.
                        // If selection marker is the first selected segment in a paragraph, create a dummy text node,
                        // so after rewrite, the regularSelection object can have a valid segment object set to the text node.
                        withKerning(firstSegment, context, () =>
                            context.modelHandlers.text(
                                doc,
                                parent,
                                {
                                    ...firstSegment,
                                    segmentType: 'Text',
                                    text: '',
                                },
                                segmentContext,
                                []
                            )
                        );
                    }

                    for (let i = 0; i < paragraph.segments.length; i++) {
                        const segment = paragraph.segments[i];

                        segmentContext.noFollowingTextSegmentOrLast =
                            i === paragraph.segments.length - 1 ||
                            !hasTextSegmentAfter(paragraph.segments, i);

                        const newSegments: Node[] = [];
                        const frames = segment.format.textFrames;
                        let common = 0;
                        while (
                            common < scopes.length &&
                            scopes[common].id == frames?.[common]?.id
                        ) {
                            common++;
                        }
                        scopes.length = common;
                        let frameParent: HTMLElement = scopes[common - 1]?.element || parent;
                        for (let j = common; frames && j < frames.length; j++) {
                            const frame = frames[j];
                            const element = doc.createElement('span');
                            element.dataset.roosterCharacterFrame = frame.id;
                            stackFormat(context, scopes[j - 1]?.format || null, () =>
                                applyFormat(
                                    element,
                                    context.formatAppliers.textFrame,
                                    { textFrames: [frame] },
                                    context
                                )
                            );
                            frameParent.appendChild(element);
                            scopes.push({
                                id: frame.id,
                                element,
                                format: { ...scopes[j - 1]?.format, ...frame.format },
                            });
                            frameParent = element;
                        }
                        stackFormat(context, scopes[scopes.length - 1]?.format || null, () =>
                            context.modelHandlers.segment(
                                doc,
                                frameParent,
                                segment,
                                segmentContext,
                                newSegments
                            )
                        );

                        for (const node of newSegments) {
                            context.domIndexer?.onSegment(node, paragraph, [segment]);
                        }
                    }

                    delete segmentContext.noFollowingTextSegmentOrLast;
                }
            };

            if (needParagraphWrapper) {
                stackFormat(context, formatOnWrapper, handleSegments);

                applyFormat(container, context.formatAppliers.block, paragraph.format, context);
                applyFormat(container, context.formatAppliers.container, paragraph.format, context);
                applyFormat(
                    container,
                    context.formatAppliers.segmentOnBlock,
                    formatOnWrapper,
                    context
                );

                context.paragraphMap?.applyMarkerToDom(container, paragraph);
            } else {
                handleSegments();
            }

            optimize(container, context);

            // It is possible the next sibling node is changed during processing child segments
            // e.g. When this paragraph is an implicit paragraph and it contains an inline entity segment
            // The segment will be appended to container as child then the container will be removed
            // since this paragraph it is implicit. In that case container.nextSibling will become original
            // inline entity's next sibling. So reset refNode to its real next sibling (after change) here
            // to make sure the value is correct.
            refNode = container.nextSibling;

            if (container) {
                context.onNodeCreated?.(paragraph, container);
                context.domIndexer?.onParagraph(container);
            }

            if (needParagraphWrapper) {
                if (context.allowCacheElement) {
                    paragraph.cachedElement = container;
                }

                context.rewriteFromModel.addedBlockElements.push(container);
            } else {
                unwrap(container);
                container = undefined;
            }
        });
    }

    return refNode;
};

function hasTextSegmentAfter(segments: ReadonlyArray<ContentModelSegment>, index: number): boolean {
    for (let i = index + 1; i < segments.length; i++) {
        const type = segments[i].segmentType;
        if (type === 'SelectionMarker') {
            continue;
        }
        if (type === 'Text') {
            return true;
        } else {
            return false;
        }
    }
    return false;
}
