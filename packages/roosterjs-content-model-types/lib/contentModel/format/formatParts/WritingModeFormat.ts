/**
 * Supplied standard CSS text flow. Omission inherits; horizontal-tb is an explicit reset.
 * Legacy layout-flow and rotation metadata are not aliases for this property.
 */
export type WritingModeFormat = {
    /**
     * The block flow direction, independent of inline bidi direction and stored text order.
     */
    writingMode?: 'horizontal-tb' | 'vertical-rl' | 'vertical-lr' | 'sideways-rl' | 'sideways-lr';
};
