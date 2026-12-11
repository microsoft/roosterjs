import type { ContentModelTableFormat, FormatParser } from 'roosterjs-content-model-types';

/**
 * @internal
 * Parser for processing table formatting specific to Word Desktop
 * @param format The table format to modify
 * @param element The HTML element being processed
 */
export const wordTableParser: FormatParser<ContentModelTableFormat> = (format, element): void => {
    if (format.marginLeft?.startsWith('-')) {
        const float = element.style.cssFloat;
        const align = element.getAttribute('align')?.toLowerCase();
        const isFloating =
            float == 'left' || float == 'right' || align == 'left' || align == 'right';

        // Keep explicit nonfloating indentation, not Word's floating-table positioning offsets.
        if (isFloating || !element.style.marginLeft.startsWith('-')) {
            delete format.marginLeft;
        }
    }
    if (format.htmlAlign == 'center') {
        delete format.htmlAlign;
    }
};
