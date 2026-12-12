/**
 * Canonical supplied font features, with independent Word OpenType requests.
 * CSS feature lists replace their own inherited list, not other feature groups.
 */
export type OpenTypeFormat = {
    /** Validated CSS font-feature-settings, including an explicit normal reset */
    fontFeatureSettings?: string;
    /** Supplied CSS font-variant-ligatures; contextual here means calt, not clig */
    fontVariantLigatures?: string;
    /** Supplied CSS numeric groups, independently of native number requests */
    fontVariantNumeric?: string;
    /** Supplied independent variable-font axes */
    fontVariationSettings?: string;
    /**
     * Requested optional ligature bits: liga=1, clig=2, hlig=4, dlig=8.
     * Zero is explicit none. Presentation gates these bits on character spacing.
     * This request is editing metadata, not recoverable from a generic CSS export.
     */
    nativeLigatures?: number;
    /**
     * Requested number form: default disables both lnum/onum, lining enables
     * only lnum, and oldstyle enables only onum. Never resets numeric spacing.
     * Supplied canonical CSS takes priority over this native request.
     */
    nativeNumberForm?: 'default' | 'lining' | 'oldstyle';
    /**
     * Requested digit advances: default disables pnum/tnum, proportional enables
     * only pnum, and tabular enables only tnum. Independent of character spacing
     * and number form. Supplied canonical CSS takes priority.
     */
    nativeNumberSpacing?: 'default' | 'proportional' | 'tabular';
    /**
     * Requested contextual alternates (calt), independently of contextual
     * ligatures (clig). False explicitly disables alternates. Character spacing
     * does not gate this request; supplied canonical CSS takes priority.
     */
    nativeContextualAlternates?: boolean;
};
