/**
 * Source overflow wrapping, independent of word-break and container width.
 */
export type OverflowWrapFormat = {
    /**
     * Canonical overflow-wrap value, including an explicit normal reset.
     * The legacy word-wrap CSS alias is represented by the same property.
     */
    overflowWrap?: 'normal' | 'break-word' | 'anywhere';
};
