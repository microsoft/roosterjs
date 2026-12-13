import { isWhiteSpacePreserved } from 'roosterjs-content-model-dom';
import type { ElementProcessor } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const pasteTextProcessor: ElementProcessor<Text> = (group, text, context) => {
    const whiteSpace = context.blockFormat.whiteSpace;
    const literal = context.getPreservedText?.(text, context);

    if (isWhiteSpacePreserved(whiteSpace) && literal === undefined) {
        text.nodeValue = text.nodeValue?.replace(/\u0020\u0020/g, '\u0020\u00A0') ?? '';
    }
    if (
        literal === undefined &&
        text.parentElement
            ?.closest('[data-rooster-preserve-spaces]')
            ?.getAttribute('data-rooster-preserve-spaces') == 'true'
    ) {
        // A denied space-only canonical chunk still needs ordinary fallback text.
        text.nodeValue =
            text.nodeValue?.replace(/^ +$/, spaces => '\u00a0' + spaces.slice(1)) ?? '';
    }

    context.defaultElementProcessors['#text'](group, text, context);
};
