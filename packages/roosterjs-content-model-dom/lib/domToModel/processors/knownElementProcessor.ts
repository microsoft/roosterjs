import { addBlock } from '../../modelApi/common/addBlock';
import { blockProcessor } from './blockProcessor';
import { createParagraph } from '../../modelApi/creators/createParagraph';
import { canUseSectionColumns } from '../utils/canUseSectionColumns';
import { getDefaultStyle } from '../utils/getDefaultStyle';
import { hasInlineBidiScope } from '../../domUtils/hasInlineBidiScope';
import { hasSectionColumns } from '../../modelApi/common/hasSectionColumns';
import { isBlockElement } from '../utils/isBlockElement';
import { isBlockEntityContainer } from '../../domUtils/entityUtils';
import { parseFormat } from '../utils/parseFormat';
import { stackFormat } from '../utils/stackFormat';
import {
    forceFormatContainerProcessor,
    formatContainerProcessor,
    formatContainerProcessorInternal,
} from './formatContainerProcessor';
import type {
    ContentModelSegmentFormat,
    DomToModelContext,
    ElementProcessor,
    SectionColumnsFormat,
} from 'roosterjs-content-model-types';

const FormatContainerTriggerStyles: (keyof CSSStyleDeclaration)[] = [
    'marginBottom',
    'marginTop',
    'paddingBottom',
    'paddingTop',
    'paddingLeft',
    'paddingRight',
    'borderTopWidth',
    'borderBottomWidth',
    'borderLeftWidth',
    'borderRightWidth',
    'width',
    'height',
    'maxWidth',
    'maxHeight',
    'minWidth',
    'minHeight',
];
const FormatContainerTriggerAttributes = ['id'];
const ByPassFormatContainerTags = ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'A'];
const SegmentDecoratorTags = ['A', 'CODE'];

/**
 * @internal
 */
export const knownElementProcessor: ElementProcessor<HTMLElement> = (group, element, context) => {
    const isBlock = isBlockElement(element);
    const isBlockContainer = isBlock || element.style.display == 'inline-block';
    const isWritingModeScope = !isBlock && !!element.style.writingMode;
    const columns: SectionColumnsFormat = {};
    const columnCarrier =
        isBlock &&
        !isBlockEntityContainer(element) &&
        canUseSectionColumns(element, context) &&
        (element.tagName == 'DIV' || element.tagName == 'SECTION');
    const requiresColumnsAuthorization =
        !!(element.style.columnCount || element.style.columnGap) ||
        context.sectionColumnsProjection?.target === element;
    if (columnCarrier) {
        parseFormat(element, context.formatParsers.sectionColumns, columns, context);
    }

    if (columnCarrier && (hasSectionColumns(columns) || requiresColumnsAuthorization)) {
        const force = shouldForceUseFormatContainer(element, context);
        formatContainerProcessorInternal(
            group,
            element,
            context,
            force,
            columns,
            force || shouldUseFormatContainer(element, context),
            requiresColumnsAuthorization
        );
    } else if (
        isBlockContainer && // For inline-block here, we will also check if it should be represented as Format Container
        !isWritingModeScope &&
        shouldForceUseFormatContainer(element, context)
    ) {
        if (columnCarrier) {
            formatContainerProcessorInternal(group, element, context, true, columns);
        } else {
            forceFormatContainerProcessor(group, element, context);
        }
    } else if (
        isBlockContainer &&
        !isWritingModeScope &&
        shouldUseFormatContainer(element, context)
    ) {
        if (columnCarrier) {
            formatContainerProcessorInternal(group, element, context, false, columns);
        } else {
            formatContainerProcessor(group, element, context);
        }
    } else if (isBlockEntityContainer(element)) {
        context.elementProcessors.child(group, element, context);
    } else if (isBlock) {
        const decorator = context.blockDecorator.tagName ? context.blockDecorator : undefined;
        const isSegmentDecorator = SegmentDecoratorTags.indexOf(element.tagName) >= 0;

        stackFormat(context, { segment: 'shallowCloneForBlock', paragraph: 'shallowClone' }, () => {
            const segmentFormat: ContentModelSegmentFormat = {};

            parseFormat(element, context.formatParsers.segmentOnBlock, segmentFormat, context);
            Object.assign(context.segmentFormat, segmentFormat);

            blockProcessor(group, element, context, segmentFormat);
        });

        if (isBlock && !isSegmentDecorator) {
            addBlock(
                group,
                createParagraph(
                    true /*isImplicit*/,
                    context.blockFormat,
                    undefined /*segmentFormat*/,
                    decorator
                )
            );
        }
    } else if (isWritingModeScope || hasInlineBidiScope(element)) {
        // Flow and bidi scopes must enclose all their runs, not each formatted leaf separately.
        stackFormat(
            context,
            {
                link: element.tagName == 'A' ? 'empty' : undefined,
                code: element.tagName == 'CODE' ? 'empty' : undefined,
            },
            () => context.elementProcessors['*'](group, element, context)
        );
    } else {
        stackFormat(
            context,
            {
                segment: 'shallowClone',
                paragraph: 'shallowClone',
                link: 'cloneFormat',
            },
            () => {
                parseFormat(element, context.formatParsers.segment, context.segmentFormat, context);

                if (context.link.format.href && element.tagName != 'A') {
                    parseFormat(
                        element,
                        context.formatParsers.segmentUnderLink,
                        context.link.format,
                        context
                    );
                }

                context.elementProcessors.child(group, element, context);
            }
        );
    }
};

function shouldForceUseFormatContainer(element: HTMLElement, context: DomToModelContext) {
    return FormatContainerTriggerAttributes.some(attr => element.hasAttribute(attr));
}

function shouldUseFormatContainer(element: HTMLElement, context: DomToModelContext) {
    // For those tags that we know we should not use format container, just return false
    if (ByPassFormatContainerTags.indexOf(element.tagName) >= 0) {
        return false;
    }

    const style = element.style;
    const defaultStyle = getDefaultStyle(element);

    const bgcolor = style.getPropertyValue('background-color');

    if (style.display == 'flow-root' || (style.float && style.float != 'none')) {
        return true;
    }

    // For block element with background, we need to use format container
    if (bgcolor && bgcolor != 'transparent') {
        return true;
    }

    // For block element with positive value of border width or top/bottom margin/padding,
    // we need to use format container
    if (
        FormatContainerTriggerStyles.some(
            key => parseInt((style[key] as string) || (defaultStyle[key] as string) || '') > 0
        )
    ) {
        return true;
    }

    // For margin left/right with value "auto", we need to use format container
    if (style.marginLeft == 'auto' || style.marginRight == 'auto') {
        return true;
    }

    // For element with "align" attribute, we need to use format container
    if (element.getAttribute('align')) {
        return true;
    }

    return false;
}
