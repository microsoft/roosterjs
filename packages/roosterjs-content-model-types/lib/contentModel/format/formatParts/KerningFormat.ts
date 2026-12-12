/**
 * A kerning request, independent of low-level font-feature-settings.
 */
export type KerningFormat = {
    /**
     * Native minimum size in points. Zero disables kerning. Positive values are
     * compared inclusively with the resolved browser point size on each render.
     * The native exporter domain is 0..32767.5 in half-point steps.
     * Edited sizes use continuous model-resolved point comparisons, not native
     * fractional HTML-import rounding. Unresolved expressions, missing bases and
     * automatic superscript/subscript sizing retain the request with an unresolved
     * browser-auto presentation. Native script-specific size slots are not modeled.
     * External CSS changes require another model render. Explicit low-level kern
     * features remain independent and may override this browser presentation.
     * Trusted editor snapshots retain the request; generic HTML retains only CSS.
     * This is a shaping request, not a promise of native Word glyph/layout parity.
     */
    nativeKerningThresholdPt?: number;

    /**
     * Authored standard CSS authority, not a cached native projection.
     */
    fontKerning?: 'auto' | 'normal' | 'none';
};
