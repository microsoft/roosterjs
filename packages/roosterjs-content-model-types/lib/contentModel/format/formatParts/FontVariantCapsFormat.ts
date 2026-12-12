/**
 * Font caps presentation, independent of stored characters and other font variants.
 */
export type FontVariantCapsFormat = {
    /**
     * CSS font-variant-caps. Use 'normal' to explicitly reset small caps.
     * Actual glyph availability depends on the browser and font.
     */
    fontVariantCaps?: string;
};
