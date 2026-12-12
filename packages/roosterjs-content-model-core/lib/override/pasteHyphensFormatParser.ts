import { createSuppliedFormatParser, normalizeHyphens } from 'roosterjs-content-model-dom';
import type {
    DomToModelOptionForSanitizing,
    FormatParser,
    HyphensFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createPasteHyphensFormatParser(
    options: DomToModelOptionForSanitizing,
    parser?: FormatParser<HyphensFormat> | null
): FormatParser<HyphensFormat> {
    return createSuppliedFormatParser(
        options,
        'hyphens',
        'hyphens',
        style => style.hyphens,
        (style, value) => {
            style.removeProperty('hyphens');
            if (value) {
                style.hyphens = value;
            }
        },
        normalizeHyphens,
        parser
    );
}
