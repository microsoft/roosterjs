/**
 * Accessible attributes independent of visual formatting
 */
export type AriaFormat = {
    /**
     * Positive structural level, including heading levels beyond HTML's h1-h6 tags
     */
    ariaLevel?: number;

    /**
     * Aria-describedby  attribute
     */
    ariaDescribedBy?: string;

    /**
     * Title attribute
     */
    title?: string;
};
