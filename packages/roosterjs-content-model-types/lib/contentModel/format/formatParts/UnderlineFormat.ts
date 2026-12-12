/**
 * Format of underline
 */
export type UnderlineFormat = {
    /**
     * Standard CSS stroke pattern for an underline. Missing means solid.
     */
    underlineStyle?: '' | 'solid' | 'double' | 'dotted' | 'dashed' | 'wavy';

    /**
     * Whether it has underline
     */
    underline?: boolean;
};
