/**
 * Format of list / list item that stored as metadata
 */
export type ListMetadataFormat = {
    /**
     * Style type for Ordered list. Use value of constant NumberingListType as value.
     */
    orderedStyleType?: number;

    /**
     * Style type for Unordered list. Use value of constant BulletListType as value.
     */
    unorderedStyleType?: number;

    /**
     * Custom text to show as the marker of every item of this list level, for both ordered and unordered lists,
     * such as "★". On an ordered list, it replaces the numbers. When set, it takes precedence over orderedStyleType,
     * unorderedStyleType and applyListStyleFromLevel.
     */
    customMarkerStyle?: string;

    /**
     * When set to true, if there is no orderedStyleType (for OL) or unorderedStyleType (for UL) specified, use the list from its level
     * For ordered list, the default list styles from levels are: 'decimal', 'lower-alpha', 'lower-roman', then loop
     * For unordered list, the default list styles from levels are: 'disc', 'circle', 'square', then loop
     */
    applyListStyleFromLevel?: boolean;
};
