import type { ContentModelBlockFormat } from 'roosterjs-content-model-types';

const PERCENTAGE_REGEX = /%/;
const WORD_PERCENTAGE_LINE_HEIGHT_MULTIPLIER = 1.2;

/**
 * @internal
 * Parser for Word percentage line-height compatibility. Other values retain standard parsing.
 * @param format The block format to modify
 * @param element The HTML element being processed
 */
export function adjustPercentileLineHeight(
    format: ContentModelBlockFormat,
    element: HTMLElement
): void {
    // Keep Word's percentage compatibility adjustment; normal depends on font metrics, not a fixed multiplier.
    let parsedLineHeight: number;
    if (
        PERCENTAGE_REGEX.test(element.style.lineHeight) &&
        !isNaN((parsedLineHeight = parseInt(element.style.lineHeight)))
    ) {
        format.lineHeight = (
            WORD_PERCENTAGE_LINE_HEIGHT_MULTIPLIER *
            (parsedLineHeight / 100)
        ).toString();
    }
}
