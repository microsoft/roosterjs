/**
 * Format of underline
 */
export type UnderlineFormat = {
    /**
     * Color of the underline owner, independent of text and strikethrough.
     */
    underlineColor?: string;

    /**
     * Standard CSS stroke pattern for an underline. Missing means solid.
     */
    underlineStyle?: '' | 'solid' | 'double' | 'dotted' | 'dashed' | 'wavy';

    /**
     * Whether it has underline
     */
    underline?: boolean;
};
