import { isElementOfType } from 'roosterjs-content-model-dom';
import type {
    ContentModelImageFormat,
    DomToModelOptionForSanitizing,
    FormatParser,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function createWordImageSpacingParser(
    options: Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>
): FormatParser<ContentModelImageFormat> {
    const sanitize = (
        policies: Record<string, ValueSanitizer> | undefined,
        key: string,
        value: string
    ) => {
        const policy =
            policies && Object.prototype.hasOwnProperty.call(policies, key)
                ? policies[key]
                : undefined;
        return typeof policy == 'function' ? policy(value, 'IMG') : policy === false ? null : value;
    };

    return (format, element) => {
        if (!isElementOfType(element, 'img')) {
            return;
        }

        const axes: {
            attribute: 'hspace' | 'vspace';
            sides: ('marginLeft' | 'marginRight' | 'marginTop' | 'marginBottom')[];
        }[] = [
            {
                attribute: 'hspace',
                sides: ['marginLeft', 'marginRight'],
            },
            {
                attribute: 'vspace',
                sides: ['marginTop', 'marginBottom'],
            },
        ];

        axes.forEach(({ attribute, sides }) => {
            const raw = element.getAttribute(attribute);
            const value =
                raw !== null
                    ? sanitize(options.attributeSanitizers, attribute, raw)?.trim()
                    : undefined;
            if (!value || !/^\d+$/.test(value) || Number(value) > 0xffffffff) {
                return;
            }

            const margin = sanitize(options.styleSanitizers, 'margin', Number(value) + 'px');
            if (margin !== null) {
                sides.forEach(side => {
                    if (format[side] === undefined) {
                        const name = side.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
                        const sanitized = sanitize(options.styleSanitizers, name, margin);
                        if (sanitized !== null) {
                            const style = element.ownerDocument.createElement('span').style;
                            style.setProperty(name, sanitized);
                            if (style[side]) {
                                format[side] = style[side];
                            }
                        }
                    }
                });
            }
        });
    };
}
