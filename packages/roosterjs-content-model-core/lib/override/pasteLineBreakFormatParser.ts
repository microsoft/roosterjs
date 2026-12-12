import {
    createSuppliedFormatParser,
    getLineBreakProperty,
    normalizeLineBreak,
    readLineBreak,
    writeLineBreak,
} from 'roosterjs-content-model-dom';
import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    LineBreakFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Both spellings share canonical policy authority. A canonical callback receives
 * the exact legacy scalar, never a fictitious standard equivalent.
 */
export function createPasteLineBreakFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<LineBreakFormat> | null
): FormatParser<LineBreakFormat> {
    return createSuppliedFormatParser(
        options,
        'lineBreak',
        'line-break',
        readLineBreak,
        (style, value) => {
            writeLineBreak(style);
            if (value) {
                style.setProperty(
                    value == 'after-white-space' ? '-webkit-line-break' : 'line-break',
                    value
                );
            }
        },
        normalizeLineBreak,
        parser,
        undefined,
        {
            property: '-webkit-line-break',
            source: style => getLineBreakProperty(style) == '-webkit-line-break',
            output: style => readLineBreak(style) == 'after-white-space',
        }
    );
}
