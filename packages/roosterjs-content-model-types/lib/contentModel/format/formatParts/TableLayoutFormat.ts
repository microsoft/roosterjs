/**
 * Format of Table Layout
 */
export type TableLayoutFormat = {
    /**
     * CSS table layout algorithm
     */
    tableLayout?: string;

    /**
     * AutoFit sizing mode. Column measurements remain in pixels in the model;
     * window mode renders them proportionally and contents mode ignores them.
     */
    tableAutoFit?: 'contents' | 'window' | 'fixed';
};
