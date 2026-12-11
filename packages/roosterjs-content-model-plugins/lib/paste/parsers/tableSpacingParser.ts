import { getStyles } from '../utils/getStyles';
import { isElementOfType, parseValueWithUnit } from 'roosterjs-content-model-dom';
import type {
    ContentModelTableFormat,
    DomToModelOptionForSanitizing,
    FormatParser,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Preserve Word's exact measurement ahead of its rounded legacy fallback, while
 * applying the source and destination policies to the values represented in the model.
 */
export function createTableSpacingParser(
    options: DomToModelOptionForSanitizing,
    isWord: boolean
): FormatParser<ContentModelTableFormat> {
    return (format, element) => {
        if (isElementOfType(element, 'table')) {
            let spacing = element.style.borderSpacing;

            if (!spacing && isWord) {
                const styles = getStyles(element);
                const key = Object.keys(styles).find(key => key.toLowerCase() == 'mso-cellspacing');
                const value = sanitizeValue(
                    key ? styles[key] : '',
                    options.styleSanitizers,
                    'mso-cellspacing'
                );

                // Word emits a single absolute measurement, not a CSS pair or percentage.
                if (/^(?:\+?(?:\d+(?:\.\d*)?|\.\d+)(?:pt|px|in)|0)$/i.test(value)) {
                    const unit = value.match(/[a-z]+$/i)?.[0].toLowerCase() || 'px';
                    spacing = parseValueWithUnit(parseFloat(value) + unit) + 'px';
                }
            }

            const style = element.ownerDocument.createElement('table').style;
            style.borderSpacing = sanitizeValue(spacing, options.styleSanitizers, 'border-spacing');

            if (style.borderSpacing && !format.borderCollapse) {
                format.borderSpacing = style.borderSpacing;
            } else {
                delete format.borderSpacing;
            }

            const legacy = sanitizeValue(
                element.getAttribute('cellspacing') || '',
                options.attributeSanitizers,
                'cellspacing'
            );

            if (legacy) {
                format.cellSpacing = legacy;
            } else {
                delete format.cellSpacing;
            }
        }
    };
}

function sanitizeValue(
    value: string,
    sanitizers: Readonly<Record<string, ValueSanitizer>>,
    name: string
): string {
    const sanitizer = Object.prototype.hasOwnProperty.call(sanitizers, name)
        ? sanitizers[name]
        : undefined;

    return !value || sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, 'table') || ''
        : value;
}
