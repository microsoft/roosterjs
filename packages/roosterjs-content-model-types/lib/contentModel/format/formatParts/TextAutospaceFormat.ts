/**
 * Canonical inter-script spacing intent, without modifying text characters.
 * Word Desktop paste projects the bare `ideograph-numeric ideograph-other`
 * policy to `normal`, and `none` to `no-autospace`. This preserves bounded
 * Han/ASCII-letter/digit intent, not native character classification or metrics.
 * Unsupported categories may receive a lossy disabled containment barrier;
 * they are not implemented as individually supported spacing modes.
 * Source and output policies remain authoritative. Native enabled projection
 * is withheld when safe containment is unavailable. An authoritative modern
 * normal ancestor with all child resets forbidden cannot guarantee containment.
 */
export type TextAutospaceFormat = {
    /**
     * Supported CSS text-autospace policy. Empty means unset format bookkeeping.
     */
    textAutospace?: 'normal' | 'no-autospace' | '';
};
