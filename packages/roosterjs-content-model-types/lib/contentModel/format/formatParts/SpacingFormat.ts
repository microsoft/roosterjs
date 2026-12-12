/**
 * Format of spacing
 */
export type SpacingFormat = {
    /**
     * Whether borders of cells are collapsed together
     */
    borderCollapse?: boolean;

    /**
     * Whether borders of cells are separated
     */
    borderSeparate?: boolean;

    /**
     * CSS border-spacing: one length, or horizontal and vertical lengths.
     * Physical gaps are ignored when borderCollapse is true.
     */
    borderSpacing?: string;
};
