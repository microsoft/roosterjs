/**
 * Format of strikethrough
 */
export type StrikeFormat = {
    /**
     * Pattern of the strikethrough owner, independent of underline.
     */
    strikethroughStyle?: 'solid' | 'double' | 'dotted' | 'dashed' | 'wavy' | '';

    /**
     * Color of the strikethrough owner.
     */
    strikethroughColor?: string;

    /**
     * Whether it has strike through
     */
    strikethrough?: boolean;
};
