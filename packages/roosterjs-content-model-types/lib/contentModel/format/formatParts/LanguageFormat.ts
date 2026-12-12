/**
 * HTML language metadata, independent of text presentation and native proofing UI.
 */
export type LanguageFormat = {
    /**
     * HTML language tag. Empty explicitly resets inherited language to unknown;
     * absence leaves the enclosing language scope unchanged.
     */
    lang?: string;
};
