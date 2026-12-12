import { removeNegativeTextIndentParser } from '../parsers/removeNegativeTextIndentParser';
import {
    createListLevel,
    parseFormat,
    updateListMetadata,
    createListItem,
    addBlock,
    isElementOfType,
} from 'roosterjs-content-model-dom';
import type {
    DomToModelContext,
    DomToModelListFormat,
    ContentModelBlockGroup,
    ContentModelListLevel,
    ListMetadataFormat,
    ContentModelListItem,
    ContentModelListItemLevelFormat,
    ContentModelListItemFormat,
    FormatParser,
    ContentModelSegmentFormat,
} from 'roosterjs-content-model-types';

const removeMargin = (format: ContentModelListItemFormat): void => {
    delete format.marginLeft;
};

/**
 * @internal
 */
export function setupListFormat(
    listType: 'OL' | 'UL',
    element: HTMLElement,
    context: DomToModelContext,
    listDepth: number,
    listFormat: DomToModelListFormat,
    group: ContentModelBlockGroup,
    additionalParsers: FormatParser<ContentModelListItemLevelFormat>[] = []
) {
    const newLevel: ContentModelListLevel = createListLevel(listType);
    parseFormat(element, context.formatParsers.listLevel, newLevel.format, context);
    parseFormat(element, additionalParsers.concat(removeMargin), newLevel.format, context);

    // If the list format is in a different level, update the array so we get the new item
    // To be in the same level as the provided level metadata.
    if (listDepth > listFormat.levels.length) {
        while (listDepth != listFormat.levels.length) {
            listFormat.levels.push(newLevel);
        }
    } else {
        listFormat.levels.splice(listDepth, listFormat.levels.length - 1);
        listFormat.levels[listDepth - 1] = newLevel;
    }

    listFormat.listParent = group;
}

/**
 * @internal
 */
export function processAsListItem(
    context: DomToModelContext,
    element: HTMLElement,
    group: ContentModelBlockGroup,
    listFormatMetadata: ListMetadataFormat | undefined,
    bulletElement: HTMLElement | HTMLElement[] | undefined,
    beforeProcessingChildren?: (listItem: ContentModelListItem) => void,
    parseMarkerFormat?: FormatParser<ContentModelSegmentFormat>
) {
    const listFormat = context.listFormat;
    const lastLevel = listFormat.levels[listFormat.levels.length - 1];
    if (listFormatMetadata && lastLevel) {
        updateListMetadata(lastLevel, metadata => Object.assign({}, metadata, listFormatMetadata));
    }

    // Parse the list item element's own segment format (e.g. font family/size) into
    // context.segmentFormat *before* creating the list item, so the format holder
    // (used to render the list bullet/number) reflects this list item's own font instead
    // of whatever was left over from the previously processed element.
    parseFormat(element, context.formatParsers.segmentOnBlock, context.segmentFormat, context);

    const listItem = createListItem(listFormat.levels, context.segmentFormat);

    parseFormat(element, context.formatParsers.listItemElement, listItem.format, context);
    parseFormat(
        element,
        [removeNegativeTextIndentParser, nonListElementParser],
        listItem.format,
        context
    );
    if (bulletElement) {
        const format: ContentModelSegmentFormat = { ...context.segmentFormat };
        const elements = Array.isArray(bulletElement) ? bulletElement : [bulletElement];
        const originalSegmentFormat = context.segmentFormat;

        try {
            // Relative formats on each wrapper inherit from the preceding marker wrapper.
            context.segmentFormat = format;
            elements.forEach(marker => {
                parseMarkerFormat?.(format, marker, context, {});
                parseFormat(marker, context.formatParsers.segmentOnBlock, format, context);
            });
        } finally {
            context.segmentFormat = originalSegmentFormat;
        }

        listItem.formatHolder.format = format;
    }

    beforeProcessingChildren?.(listItem);

    context.elementProcessors.child(listItem, element, context);
    addBlock(group, listItem);
}

const nonListElementParser: FormatParser<ContentModelListItemFormat> = (
    format,
    element,
    _context,
    defaultStyle
): void => {
    if (!isElementOfType(element, 'li')) {
        Object.keys(defaultStyle).forEach(keyInput => {
            const key = keyInput as keyof CSSStyleDeclaration;
            const formatKey = keyInput as keyof ContentModelListItemFormat;
            if (
                key != 'display' &&
                format[formatKey] != undefined &&
                format[formatKey] == defaultStyle[key]
            ) {
                delete format[formatKey];
            }
        });
    }
};
