/**
 * Canonical supplied font features, with an optional Word ligature request.
 * CSS feature lists replace their own inherited list, not other feature groups.
 */
export type OpenTypeFormat = {
    /** Validated CSS font-feature-settings, including an explicit normal reset */
    fontFeatureSettings?: string;
    /** Supplied CSS font-variant-ligatures; contextual here means calt, not clig */
    fontVariantLigatures?: string;
    /** Supplied CSS only; native number form and spacing are not translated */
    fontVariantNumeric?: string;
    /** Supplied independent variable-font axes */
    fontVariationSettings?: string;
    /**
     * Requested optional ligature bits: liga=1, clig=2, hlig=4, dlig=8.
     * Zero is explicit none. Presentation gates these bits on character spacing.
     * This request is editing metadata, not recoverable from a generic CSS export.
     */
    nativeLigatures?: number;
};
