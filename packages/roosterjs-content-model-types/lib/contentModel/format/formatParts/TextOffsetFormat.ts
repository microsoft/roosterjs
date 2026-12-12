/**
 * Editable vertical paint displacement, independent of font and line-box metrics.
 */
export type TextOffsetFormat = {
    /**
     * Cumulative relative top in CSS pixels within the inline content.
     * Negative values raise text; '0px' explicitly resets the displacement.
     * Unlike numeric vertical-align, this does not change line height.
     */
    textOffset?: string;
};
