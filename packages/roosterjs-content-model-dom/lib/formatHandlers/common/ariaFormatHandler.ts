import type { AriaFormat } from 'roosterjs-content-model-types';
import type { FormatHandler } from '../FormatHandler';

/**
 * @internal
 */
export const ariaFormatHandler: FormatHandler<AriaFormat> = {
    parse: (format, element) => {
        const level = element.getAttribute('aria-level')?.trim() || '';
        const ariaLevel = Number(level);
        if (/^[1-9]\d*$/.test(level) && Number.isSafeInteger(ariaLevel)) {
            format.ariaLevel = ariaLevel;
        }
        const ariaDescribedBy = element.getAttribute('aria-describedby');
        const title = element.getAttribute('title');
        if (ariaDescribedBy) {
            format.ariaDescribedBy = ariaDescribedBy;
        }
        if (title) {
            format.title = title;
        }
    },
    apply: (format, element) => {
        if (format.ariaLevel && Number.isSafeInteger(format.ariaLevel) && format.ariaLevel > 0) {
            element.setAttribute('aria-level', String(format.ariaLevel));
        }
        if (format.ariaDescribedBy) {
            element.setAttribute('aria-describedby', format.ariaDescribedBy);
        }
        if (format.title) {
            element.setAttribute('title', format.title);
        }
    },
};
