import { addBlock } from '../../modelApi/common/addBlock';
import { ContextStyles, requiresContainerFormatAuthorization } from './formatContainerProcessor';
import { createParagraph } from '../../modelApi/creators/createParagraph';
import { parseFormat } from '../utils/parseFormat';
import type {
    ContentModelBlockGroup,
    ContentModelSegmentFormat,
    ContentModelFormatContainerFormat,
    DomToModelContext,
} from 'roosterjs-content-model-types';

const SegmentDecoratorTags = ['A', 'CODE'];

/**
 * @internal
 */
export function blockProcessor(
    group: ContentModelBlockGroup,
    element: HTMLElement,
    context: DomToModelContext,
    segmentFormat?: ContentModelSegmentFormat,
    preparedFormat?: ContentModelFormatContainerFormat
) {
    const decorator = context.blockDecorator.tagName ? context.blockDecorator : undefined;
    const isSegmentDecorator = SegmentDecoratorTags.indexOf(element.tagName) >= 0;
    const requiresAuthorization = requiresContainerFormatAuthorization(element);

    if (!preparedFormat) {
        parseFormat(element, context.formatParsers.block, context.blockFormat, context);
    }

    const blockFormat: ContentModelFormatContainerFormat = preparedFormat || {
        ...context.blockFormat,
    };

    if (!preparedFormat) {
        parseFormat(element, context.formatParsers.container, blockFormat, context);
        context.authorizeContainerFormat?.(blockFormat, element.tagName, requiresAuthorization);
        context.finalizeContainerFormat?.(blockFormat, element.tagName);
    }
    delete blockFormat.columnCount;
    delete blockFormat.columnGap;

    ContextStyles.forEach(style => {
        if (blockFormat[style]) {
            context.blockFormat[style] = blockFormat[style];
        }
    });

    if (!isSegmentDecorator) {
        const paragraph = createParagraph(
            false /*isImplicit*/,
            blockFormat,
            segmentFormat,
            decorator
        );

        context.paragraphMap?.assignMarkerToModel(element, paragraph);

        addBlock(group, paragraph);
    }

    context.elementProcessors.child(group, element, context);
}
