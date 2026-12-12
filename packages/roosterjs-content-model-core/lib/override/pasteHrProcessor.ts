import type {
    DomToModelOptionForSanitizing,
    ElementProcessor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Canonicalize HR paint before format parsing. The legacy color attribute paints
 * background and borders, not CSS foreground; never keep it as an export fallback.
 */
export function createPasteHrProcessor(
    options: DomToModelOptionForSanitizing,
    processor?: ElementProcessor<HTMLHRElement>
): ElementProcessor<HTMLHRElement> {
    return (group, element, context) => {
        if (options.additionalDisallowedTags.indexOf('hr') >= 0) {
            return;
        }

        const source = element.ownerDocument.createElement('hr');
        source.setAttribute(
            'style',
            sanitize(element.getAttribute('style') || '', options.attributeSanitizers, 'style')
        );
        const original = element.style;
        const sanitized = element.ownerDocument.createElement('hr');
        sanitized.setAttribute(
            'style',
            (source.getAttribute('style') || '')
                .split(';')
                .map(pair => {
                    const colon = pair.indexOf(':');
                    const name = pair.slice(0, colon).trim().toLowerCase();
                    const value = sanitize(
                        pair.slice(colon + 1).trim(),
                        options.styleSanitizers,
                        name
                    );
                    return colon > 0 && value ? name + ':' + value : '';
                })
                .join(';')
        );
        const legacy = element.ownerDocument.createElement('hr').style;
        legacy.color = sanitize(
            element.getAttribute('color') || '',
            options.attributeSanitizers,
            'color'
        );

        if (
            legacy.color &&
            !/^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i.test(legacy.color)
        ) {
            const paint = element.ownerDocument.createElement('hr').style;
            const policy = options.styleSanitizers;
            if (
                !original.background &&
                !original.backgroundColor &&
                !original.getPropertyValue('all')
            ) {
                paint.background = sanitize(legacy.color, policy, 'background');
                sanitized.style.backgroundColor = sanitize(
                    paint.backgroundColor,
                    policy,
                    'background-color'
                );
            }
            paint.border = sanitize(legacy.color, policy, 'border');
            const borderColor = sanitize(paint.borderColor, policy, 'border-color');
            paint.borderColor = '';
            paint.borderColor = borderColor;
            ['top', 'right', 'bottom', 'left'].forEach(side => {
                const name = 'border-' + side;
                if (
                    !original.getPropertyValue(name) &&
                    !original.getPropertyValue(name + '-color') &&
                    !original.getPropertyValue('all')
                ) {
                    const target = element.ownerDocument.createElement('hr').style;
                    target.setProperty(
                        name,
                        sanitize(paint.getPropertyValue(name + '-color'), policy, name)
                    );
                    const color = sanitize(
                        target.getPropertyValue(name + '-color'),
                        policy,
                        name + '-color'
                    );
                    sanitized.style.setProperty(name + '-color', color);
                }
            });
        }

        element.removeAttribute('color');
        // Generated legacy paint must also pass the destination style-attribute policy.
        element.setAttribute(
            'style',
            legacy.color
                ? sanitize(sanitized.style.cssText, options.attributeSanitizers, 'style')
                : sanitized.style.cssText
        );
        const noShade = options.attributeSanitizers.noshade;
        if (
            element.hasAttribute('noshade') &&
            (noShade === false ||
                (typeof noShade == 'function' &&
                    noShade(element.getAttribute('noshade')!, 'hr') == null))
        ) {
            element.removeAttribute('noshade');
        }
        (processor || context.defaultElementProcessors.hr)?.(group, element, context);
    };
}

function sanitize(
    value: string,
    policies: Readonly<Record<string, ValueSanitizer>>,
    key: string
): string {
    const policy = Object.prototype.hasOwnProperty.call(policies, key) ? policies[key] : undefined;
    return !value || policy === false
        ? ''
        : typeof policy == 'function'
        ? policy(value, 'hr') || ''
        : value;
}
