/**
 * Supplied line-breaking policy. The legacy value has only the narrowly supported
 * -webkit-line-break encoding; it is not a standard line-break keyword.
 */
export type LineBreakValue =
    | 'auto'
    | 'normal'
    | 'loose'
    | 'strict'
    | 'anywhere'
    | 'after-white-space';

/**
 * Supplied policy, not the ambient editor default. Absence preserves inheritance.
 * CSS-wide inherit/unset use supplied ancestry; initial explicitly resolves to auto.
 * Full origin/layer rollback and mso-line-break-override:none/restrictions are
 * not represented by this scalar. No native forbidden-character or raster parity
 * is implied. Legacy output is conditional on the receiving engine's support.
 */
export type LineBreakFormat = {
    lineBreak?: LineBreakValue;
};
