import type {
    ContentModelSegmentFormat,
    ReadonlyContentModelSegment,
} from 'roosterjs-content-model-types';

/**
 * Get the text format of a segment, this function will return only format that is applicable to text
 * @param segment The segment to get format from
 * @param includingBIU When pass true, also get Bold/Italic/Underline format
 * @returns
 */
export function getSegmentTextFormat(
    segment: ReadonlyContentModelSegment,
    includingBIU?: boolean
): ContentModelSegmentFormat {
    const format = segment.format ?? {};
    const underline = format.underline ?? segment.link?.format.underline;
    const textFormat: ContentModelSegmentFormat = {
        lineBreak: format.lineBreak,
        hyphens: format.hyphens,
        textAutospace: format.textAutospace,
        fontFeatureSettings: format.fontFeatureSettings,
        fontVariantLigatures: format.fontVariantLigatures,
        fontVariantNumeric: format.fontVariantNumeric,
        fontVariantAlternates: format.fontVariantAlternates,
        fontVariationSettings: format.fontVariationSettings,
        nativeLigatures: format.nativeLigatures,
        nativeNumberForm: format.nativeNumberForm,
        nativeNumberSpacing: format.nativeNumberSpacing,
        nativeContextualAlternates: format.nativeContextualAlternates,
        nativeStylisticSets: format.nativeStylisticSets,
        nativeKerningThresholdPt: format.nativeKerningThresholdPt,
        fontKerning: format.fontKerning,
        fontFamily: format.fontFamily,
        fontSize: format.fontSize,
        textColor: format.textColor,
        textOffset: format.textOffset,
        textFrames: format.textFrames,
        textTransform: format.textTransform,
        fontVariantCaps: format.fontVariantCaps,
        lang: format.lang,
        backgroundColor: format.backgroundColor,
        letterSpacing: format.letterSpacing,
        lineHeight: format.lineHeight,
        spellCheck: format.spellCheck,
        fontWeight: includingBIU ? format.fontWeight : undefined,
        italic: includingBIU ? format.italic : undefined,
        underline: includingBIU ? underline : undefined,
        underlineStyle:
            includingBIU && underline
                ? format.underlineStyle ?? segment.link?.format.underlineStyle
                : undefined,
        underlineColor:
            includingBIU && underline
                ? format.underlineColor ?? segment.link?.format.underlineColor
                : undefined,
        strikethrough: includingBIU ? format.strikethrough : undefined,
        strikethroughStyle:
            includingBIU && format.strikethrough ? format.strikethroughStyle : undefined,
        strikethroughColor:
            includingBIU && format.strikethrough ? format.strikethroughColor : undefined,
    };

    return removeUndefinedValues(textFormat);
}

const removeUndefinedValues = (format: ContentModelSegmentFormat): ContentModelSegmentFormat => {
    const textFormat: ContentModelSegmentFormat = {};
    Object.keys(format).filter(key => {
        const value = format[key as keyof ContentModelSegmentFormat];

        if (value !== undefined) {
            Object.assign(textFormat, { [key]: value });
        }
    });
    return textFormat;
};
