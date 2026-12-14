import type {
    ContentModelBlockFormat,
    ContentModelSegmentFormat,
    ModelToDomContext,
} from 'roosterjs-content-model-types';

// CSS draws a block's decoration under all of its text, and the text can't remove it. So when a block has
// these turned on, its text draws its own instead of treating them as already shown.
const DecorationsDrawnByText: (keyof ContentModelSegmentFormat)[] = ['underline', 'strikethrough'];

/**
 * @internal
 * @param context The Model to DOM context
 * @param tagNameOrFormat A tag name to stack the default format of, or the format to stack
 * @param callback The callback to run with the stacked format
 * @param isBlock True when the format belongs to a block element, to leave out the decorations its text draws itself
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

        try {
            context.implicitFormat = {
                ...implicitFormat,
                ...(isBlock ? omitDecorationsDrawnByText(newFormat) : newFormat),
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

function omitDecorationsDrawnByText(
    format: ContentModelSegmentFormat & ContentModelBlockFormat
): ContentModelSegmentFormat & ContentModelBlockFormat {
    const result = { ...format };

    DecorationsDrawnByText.forEach(key => {
        if (result[key]) {
            delete result[key];
        }
    });

    return result;
}
