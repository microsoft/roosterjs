/**
 * Format of text-align
 */
export type TextAlignFormat = {
    /**
     * Horizontal alignment, from CSS "text-align"
     */
    textAlign?: 'start' | 'center' | 'end' | 'justify' | 'initial';

    /**
     * Last-line alignment, from CSS "text-align-last". Physical and logical values
     * stay distinct, including explicit resets of inherited alignment.
     */
    textAlignLast?: string;
};
