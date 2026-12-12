import type { FormatHandler } from '../FormatHandler';
import type { LanguageFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const languageFormatHandler: FormatHandler<LanguageFormat> = {
    parse: (format, element) => {
        const lang = element.getAttribute('lang');

        if (lang !== null) {
            format.lang = lang;
        }
    },
    apply: (format, element, context) => {
        if (format.lang !== undefined && format.lang != context.implicitFormat.lang) {
            element.setAttribute('lang', format.lang);
        }
    },
};
