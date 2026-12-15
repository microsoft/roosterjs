import { removeNegativeTextIndentParser } from '../parsers/removeNegativeTextIndentParser';
import {
    createListLevel,
    parseFormat,
    updateListMetadata,
    createListItem,
    addBlock,
    isBold,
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
    bulletElement: HTMLElement | undefined,
    beforeProcessingChildren?: (listItem: ContentModelListItem) => void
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
        parseFormat(bulletElement, context.formatParsers.segmentOnBlock, format, context);
        listItem.formatHolder.format = format;
    }

    beforeProcessingChildren?.(listItem);

    const segmentFormat = context.segmentFormat;

    try {
        context.segmentFormat = getFormatForText(segmentFormat, listItem.formatHolder.format);
        context.elementProcessors.child(listItem, element, context);
    } finally {
        context.segmentFormat = segmentFormat;
    }

    addBlock(group, listItem);
}

// The item's text treats the format holder's format as already shown. So when only the bullet is italic or bold,
// like Word's <i> around an italic number, text that doesn't set them must turn them off to keep its own look.
function getFormatForText(
    segmentFormat: ContentModelSegmentFormat,
    holderFormat: ContentModelSegmentFormat
): ContentModelSegmentFormat {
    let format = segmentFormat;

    if (holderFormat.italic && segmentFormat.italic === undefined) {
        format = { ...format, italic: false };
    }

    if (isBold(holderFormat.fontWeight) && segmentFormat.fontWeight === undefined) {
        format = { ...format, fontWeight: 'normal' };
    }

    return format;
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
