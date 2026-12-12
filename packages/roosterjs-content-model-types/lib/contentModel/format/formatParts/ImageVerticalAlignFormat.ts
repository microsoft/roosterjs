/**
 * Vertical alignment of an inline image, independent of table-cell alignment.
 */
export type ImageVerticalAlignFormat = {
    /**
     * CSS vertical-align, including baseline, text-relative keywords, lengths and percentages.
     * When present, this takes precedence over imageAlign.
     */
    verticalAlign?: string;

    /**
     * Native legacy IMG align value. In particular, legacy "middle" is not CSS "middle";
     * retain the attribute so each browser supplies its own legacy alignment semantics.
     */
    imageAlign?:
        | 'top'
        | 'texttop'
        | 'middle'
        | 'center'
        | 'absmiddle'
        | 'bottom'
        | 'absbottom'
        | 'baseline';
};
