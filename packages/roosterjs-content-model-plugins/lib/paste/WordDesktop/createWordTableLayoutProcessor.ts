import { getStyles } from '../utils/getStyles';
import { isElementOfType } from 'roosterjs-content-model-dom';
import type { DomToModelOptionForSanitizing } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createWordTableLayoutProcessor(
    options: Partial<Pick<DomToModelOptionForSanitizing, 'styleSanitizers'>>
) {
    const sanitize = (name: string, value: string) => {
        const sanitizers = options.styleSanitizers;
        const sanitizer =
            sanitizers && Object.prototype.hasOwnProperty.call(sanitizers, name)
                ? sanitizers[name]
                : undefined;

        return typeof sanitizer == 'function'
            ? sanitizer(value, 'TABLE')
            : sanitizer === false
            ? null
            : value;
    };

    return (element: HTMLElement) => {
        if (!isElementOfType(element, 'table') || element.style.tableLayout) {
            return;
        }

        const source = getStyles(element)['mso-table-layout-alt'];
        const layout = source && sanitize('mso-table-layout-alt', source)?.toLowerCase();

        if (layout == 'auto' || layout == 'fixed') {
            const value = sanitize('table-layout', layout)?.toLowerCase();

            if (value == 'auto' || value == 'fixed') {
                // Preserve MSO declarations and project before column geometry is measured.
                element.setAttribute(
                    'style',
                    (element.getAttribute('style') || '') + ';table-layout:' + value + ';'
                );
            }
        }
    };
}
