import { isElementOfType } from 'roosterjs-content-model-dom';
import type {
    ContentModelImageFormat,
    DomToModelOptionForSanitizing,
    FormatParser,
    MarginFormat,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

const axes: { attribute: 'hspace' | 'vspace'; sides: (keyof MarginFormat)[] }[] = [
    { attribute: 'hspace', sides: ['marginLeft', 'marginRight'] },
    { attribute: 'vspace', sides: ['marginTop', 'marginBottom'] },
];

/**
 * @internal
 * Import supplied Word picture spacing after explicit image CSS has been parsed.
 */
export function createWordImageSpacingParser(
    options: Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>
): FormatParser<ContentModelImageFormat> {
    return (format, element, context) => {
        if (!isElementOfType(element, 'img') || element.style.getPropertyValue('all')) {
            return;
        }

        const declaration = element.ownerDocument.createElement('img');
        let writingMode = '';

        for (
            let ancestor: HTMLElement | null = element;
            ancestor && !writingMode;
            ancestor = ancestor.parentElement
        ) {
            const value = ancestor.style.writingMode;

            if (value != 'inherit' && value != 'unset') {
                writingMode = value;
            }
        }

        const vertical = /^(vertical|sideways)-/.test(writingMode);

        axes.forEach(({ attribute, sides }) => {
            const raw = element.getAttribute(attribute);
            const value = raw === null ? '' : sanitize(raw, options.attributeSanitizers, attribute);

            if (!value) {
                return;
            }

            // Use the browser's non-negative integer reflection, including its range limit.
            declaration.setAttribute(attribute, value);
            declaration.style.cssText = '';
            declaration.style.margin = sanitize(
                declaration[attribute] + 'px',
                options.styleSanitizers,
                'margin'
            );

            sides.forEach(side => {
                const horizontal = side == 'marginLeft' || side == 'marginRight';
                const inline = horizontal != vertical;
                const reversed = inline
                    ? (element.style.direction || element.dir || context.blockFormat.direction) ==
                      'rtl'
                    : vertical && !writingMode.endsWith('-lr');
                const start = (side == 'marginLeft' || side == 'marginTop') != reversed;
                const logical =
                    (inline ? 'margin-inline-' : 'margin-block-') + (start ? 'start' : 'end');
                const hasLogicalAuthority = element.style.getPropertyValue(logical);

                if (
                    format[side] === undefined &&
                    !element.style[side] &&
                    !hasLogicalAuthority &&
                    declaration.style[side]
                ) {
                    const name = side.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase());
                    const target = element.ownerDocument.createElement('span').style;
                    target[side] = sanitize(declaration.style[side], options.styleSanitizers, name);

                    if (target[side]) {
                        format[side] = target[side];
                    }
                }
            });
        });
    };
}

function sanitize(
    value: string,
    sanitizers: Readonly<Record<string, ValueSanitizer>> | undefined,
    name: string
): string {
    const sanitizer =
        sanitizers && Object.prototype.hasOwnProperty.call(sanitizers, name)
            ? sanitizers[name]
            : undefined;

    return sanitizer === false
        ? ''
        : typeof sanitizer == 'function'
        ? sanitizer(value, 'IMG') || ''
        : value;
}
