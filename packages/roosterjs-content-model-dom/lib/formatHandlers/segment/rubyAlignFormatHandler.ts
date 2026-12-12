import type { FormatHandler } from '../FormatHandler';
import type { RubyAlignFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const rubyAlignFormatHandler: FormatHandler<RubyAlignFormat> = {
    parse: (format, element) => {
        const value = element.style.getPropertyValue?.('ruby-align');
        if (value == 'initial') {
            format.rubyAlign = 'space-around';
        } else if (
            value == 'start' ||
            value == 'center' ||
            value == 'space-between' ||
            value == 'space-around'
        ) {
            format.rubyAlign = value;
        }
    },
    apply: (format, element) => {
        // Typed formats, not the retained General DOM, own editable alignment.
        if (!format.rubyAlign && /ruby-align\s*:/i.test(element.getAttribute('style') || '')) {
            element.setAttribute(
                'style',
                (element.getAttribute('style') || '').replace(/(^|;)\s*ruby-align\s*:[^;]*/gi, '$1')
            );
        }
        element.style.setProperty('ruby-align', format.rubyAlign || '');
    },
};
