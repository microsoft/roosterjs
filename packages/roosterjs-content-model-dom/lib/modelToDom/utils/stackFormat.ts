import type {
    ContentModelBlockFormat,
    ContentModelSegmentFormat,
    ModelToDomContext,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * @param context The Model to DOM context
 * @param tagNameOrFormat A tag name to stack the default format of, or the format to stack
 * @param callback The callback to run with the stacked format
 * @param isBlock True when the format belongs to a block element, so an underline it turns on is left for its text to draw
 */
export function stackFormat(
    context: ModelToDomContext,
    tagNameOrFormat: string | (ContentModelSegmentFormat & ContentModelBlockFormat) | null,
    callback: () => void,
    isBlock?: boolean
) {
    const newFormat =
        typeof tagNameOrFormat === 'string'
            ? context.defaultContentModelFormatMap[tagNameOrFormat]
            : tagNameOrFormat;

    if (newFormat) {
        const implicitFormat = context.implicitFormat;
        const nodeStack = context.listFormat.nodeStack;
        let format: ContentModelSegmentFormat & ContentModelBlockFormat = newFormat;

        if (isBlock && format.underline) {
            // Text can't remove an underline its block draws, so the text draws its own instead
            format = { ...format };
            delete format.underline;
        }

        try {
            context.implicitFormat = {
                ...implicitFormat,
                ...format,
            };
            context.listFormat.nodeStack = [];

            callback();
        } finally {
            context.implicitFormat = implicitFormat;
            context.listFormat.nodeStack = nodeStack;
        }
    } else {
        callback();
    }
}
