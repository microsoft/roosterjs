import { isElementOfType } from 'roosterjs-content-model-dom';
import type {
    ContentModelDividerFormat,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    ElementProcessor,
    FormatParser,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Word exports solid noshade FillColor as CSS foreground. Project only that
 * accepted supplied color into background, not into unspecified border geometry.
 */
export function createWordRuleColorProcessor(
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    defaults?: DomToModelOption
) {
    const explicitBackground = new WeakSet<HTMLElement>();

    return {
        wrap: (processor: ElementProcessor<HTMLElement>): ElementProcessor<HTMLElement> => (
            group,
            element,
            context
        ) => {
            if (
                isElementOfType(element, 'hr') &&
                (element.style.background ||
                    element.style.backgroundColor ||
                    element.style.getPropertyValue('all') ||
                    element.hasAttribute('color'))
            ) {
                explicitBackground.add(element);
            }
            processor(group, element, context);
        },
        parse: ((format, element, context) => {
            if (
                !isElementOfType(element, 'hr') ||
                !format.noShade ||
                !element.style.color ||
                !format.textColor ||
                format.backgroundColor !== undefined ||
                explicitBackground.has(element) ||
                /^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i.test(
                    format.textColor
                ) ||
                /\b(var|env|attr|light-dark)\(/i.test(format.textColor)
            ) {
                return;
            }
            const target = element.ownerDocument.createElement('hr');
            target.style.background = sanitize(
                format.textColor,
                options.styleSanitizers,
                'background'
            );
            const color = sanitize(
                target.style.backgroundColor,
                options.styleSanitizers,
                'background-color'
            );
            target.style.backgroundColor = '';
            target.style.backgroundColor = color;
            target.setAttribute(
                'style',
                sanitize(target.style.cssText, options.attributeSanitizers, 'style')
            );
            const override = options.formatParserOverride?.backgroundColor;
            const parser =
                override === undefined ? defaults?.formatParserOverride?.backgroundColor : override;
            (parser === undefined ? context.defaultFormatParsers.backgroundColor : parser)?.(
                format,
                target,
                context,
                {}
            );
        }) as FormatParser<ContentModelDividerFormat>,
    };
}

function sanitize(
    value: string,
    policies: Readonly<Record<string, ValueSanitizer>> | undefined,
    key: string
): string {
    const policy =
        policies && Object.prototype.hasOwnProperty.call(policies, key) ? policies[key] : undefined;
    return !value || policy === false
        ? ''
        : typeof policy == 'function'
        ? policy(value, 'hr') || ''
        : value;
}
