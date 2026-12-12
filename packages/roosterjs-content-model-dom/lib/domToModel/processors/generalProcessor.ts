import { addBlock } from '../../modelApi/common/addBlock';
import { addDecorators } from '../../modelApi/common/addDecorators';
import { addSegment } from '../../modelApi/common/addSegment';
import { createGeneralBlock } from '../../modelApi/creators/createGeneralBlock';
import { createGeneralSegment } from '../../modelApi/creators/createGeneralSegment';
import { isBlockElement } from '../utils/isBlockElement';
import { parseFormat } from '../utils/parseFormat';
import { stackFormat } from '../utils/stackFormat';
import type { ElementProcessor } from 'roosterjs-content-model-types';

const generalBlockProcessor: ElementProcessor<HTMLElement> = (group, element, context) => {
    const block = createGeneralBlock(element);
    const isSelectedBefore = context.isInSelection;
    const lang = element.getAttribute('lang') ?? context.segmentFormat.lang;

    stackFormat(
        context,
        {
            segment: 'empty',
            paragraph: 'empty',
            link: 'empty',
        },
        () => {
            addBlock(group, block);

            parseFormat(element, context.formatParsers.general, block.format, context);

            if (lang !== undefined) {
                context.segmentFormat.lang = lang;
            }

            context.elementProcessors.child(block, element, context);
        }
    );

    if (isSelectedBefore && context.isInSelection) {
        block.isSelected = true;
    }
};

const generalSegmentProcessor: ElementProcessor<HTMLElement> = (group, element, context) => {
    const segment = createGeneralSegment(element, context.segmentFormat);
    const textOffset = segment.format.textOffset;
    // Keep displacement editable on the contents, not painted twice by a structural wrapper.
    delete segment.format.textOffset;
    const isSelectedBefore = context.isInSelection;
    const lang = element.getAttribute('lang') ?? context.segmentFormat.lang;

    addDecorators(segment, context);
    const paragraph = addSegment(group, segment);
    context.domIndexer?.onSegment(element, paragraph, [segment]);

    stackFormat(
        context,
        {
            segment:
                'empty' /*clearFormat, General segment will include all properties and styles when generate back to HTML, so no need to carry over existing segment format*/,
            // The outer paragraph owns these styles; repeating them creates blocks inside inline content.
            paragraph: 'empty',
            // These decorators already enclose the entire scope, not each child.
            link: 'empty',
            code: 'empty',
        },
        () => {
            parseFormat(element, context.formatParsers.general, segment.format, context);

            // Language is editable metadata even when the general element retains its attributes.
            if (lang !== undefined) {
                context.segmentFormat.lang = lang;
            }

            if (textOffset !== undefined) {
                context.segmentFormat.textOffset = textOffset;
            }

            context.elementProcessors.child(segment, element, context);
        }
    );

    if (isSelectedBefore && context.isInSelection) {
        segment.isSelected = true;
    }
};

/**
 * @internal
 */
export const generalProcessor: ElementProcessor<HTMLElement> = (group, element, context) => {
    const processor = isBlockElement(element) ? generalBlockProcessor : generalSegmentProcessor;

    processor(group, element, context);
};
