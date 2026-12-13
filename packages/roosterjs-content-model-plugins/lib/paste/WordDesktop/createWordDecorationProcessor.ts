import { addTextSegment } from 'roosterjs-content-model-dom';
import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type {
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    ElementProcessor,
    FormatParser,
    StrikeFormat,
    UnderlineFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Import verified scalar kul/cvUl or fDStrike values, never guessed compound values.
 * Word coverage becomes editable text runs, not a typing mode.
 */
export function createWordDecorationProcessor(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    domCreator?: DOMCreator,
    strike: boolean = false,
    ownsText: () => boolean = () => false
) {
    const property = strike ? 'text-line-through' : 'text-underline';
    const lineName = strike ? 'line-through' : 'underline';
    const tagName = strike ? 'S' : 'U';
    const enabledKey = strike ? 'strikethrough' : 'underline';
    const styleKey = strike ? 'strikethroughStyle' : 'underlineStyle';
    const colorKey = strike ? 'strikethroughColor' : 'underlineColor';
    const rawStyles = createWordStyleLookup(html, property, domCreator);
    const modes = new WeakMap<HTMLElement, boolean>();
    let fallback: ElementProcessor<Text> | undefined;
    const wordMode = (element: HTMLElement | null): boolean =>
        element ? modes.get(element) ?? wordMode(element.parentElement) : false;
    const wordSource = (element: HTMLElement | null): boolean => {
        if (!element) {
            return false;
        }
        const value = getWordStyle(element, rawStyles(element), property);
        return value ? value.trim().toLowerCase() == 'words' : wordSource(element.parentElement);
    };

    const parse: FormatParser<UnderlineFormat & StrikeFormat> = (format, element, context) => {
        if (options.formatParserOverride?.[strike ? 'strike' : 'underline'] === null) {
            return;
        }
        const raw = rawStyles(element);
        const nativeSource = getWordStyle(element, raw, property);
        const hasDecoration = !!(
            element.style.textDecorationLine || element.style.textDecorationStyle
        );
        const implicitOwner = element.tagName == tagName || (strike && element.tagName == 'STRIKE');
        if (
            !nativeSource &&
            !hasDecoration &&
            (strike || (!implicitOwner && element.tagName != 'A'))
        ) {
            return;
        }

        const accepted = sanitizeWordValue(
            raw,
            options.attributeSanitizers,
            'style',
            element.tagName
        );
        const source = element.ownerDocument.createElement('span');
        source.setAttribute('style', accepted ?? '');
        const nativeValue = getWordStyle(element, accepted ?? '', property);
        const native = nativeValue
            ? sanitizeWordValue(nativeValue, options.styleSanitizers, property, element.tagName)
                  ?.trim()
                  .toLowerCase()
            : undefined;
        const line = source.style.textDecorationLine;
        const explicitStyle = source.style.textDecorationStyle;
        const colorProbe = element.ownerDocument.createElement('span');
        if (
            !strike &&
            native &&
            /^(#[0-9a-f]{6}|[a-z]+)$/i.test(native) &&
            !/^(inherit|initial|unset|revert|currentcolor|transparent)$/i.test(native)
        ) {
            colorProbe.style.color = native;
        }
        const nativeColor = colorProbe.style.color;
        const rawSource = element.ownerDocument.createElement('span');
        rawSource.setAttribute('style', raw);
        const hasColor = !!(
            getWordStyle(element, raw, 'text-decoration-color') ||
            (rawSource.style.textDecorationColor &&
                (!/^(currentcolor|initial)$/i.test(rawSource.style.textDecorationColor) ||
                    /\b(currentcolor|initial)\b/i.test(
                        getWordStyle(element, raw, 'text-decoration') || ''
                    )))
        );
        let color = hasColor
            ? source.style.textDecorationColor || 'currentColor'
            : nativeColor || format[colorKey] || '';
        // A bare line is Word's standard fallback, not an explicit stroke override.
        const shorthand = getWordStyle(source, accepted ?? '', 'text-decoration') || '';
        const hasPattern =
            !!getWordStyle(source, accepted ?? '', 'text-decoration-style') ||
            /\b(solid|double|dotted|dashed|wavy)\b/.test(shorthand) ||
            !!getWordStyle(element, raw, 'text-decoration-style') ||
            /\b(solid|double|dotted|dashed|wavy)\b/.test(
                getWordStyle(element, raw, 'text-decoration') || ''
            );
        const supported =
            native == 'double' ||
            (!strike && native == 'wave') ||
            (!strike && native == 'words') ||
            (!strike && native == 'single') ||
            native == 'none';
        if (
            !supported &&
            !nativeColor &&
            !line.includes(lineName) &&
            line != 'none' &&
            !implicitOwner &&
            (strike || element.tagName != 'A')
        ) {
            return;
        }
        let enabled =
            element.style.textDecorationLine == 'none' && !line
                ? false
                : line
                ? line.includes(lineName)
                : supported
                ? native != 'none'
                : !!format[enabledKey];
        let style = hasPattern
            ? explicitStyle || 'solid'
            : supported
            ? native == 'double'
                ? 'double'
                : native == 'wave'
                ? 'wavy'
                : 'solid'
            : hasDecoration || implicitOwner
            ? explicitStyle || 'solid'
            : format[styleKey] || 'solid';
        let words = !strike && supported && native == 'words' && !hasPattern && enabled;

        // Both the native source tag and the emitted decoration owner must accept the translation.
        for (let index = 0; index < 2; index++) {
            const tag =
                index == 0
                    ? element.tagName
                    : !strike && format === context.link.format
                    ? 'A'
                    : tagName;
            if (index == 1) {
                const output = element.ownerDocument.createElement('span');
                const outputStyle = sanitizeWordValue(
                    'text-decoration-line:' +
                        (enabled ? lineName : 'none') +
                        ';text-decoration-style:' +
                        style +
                        (color ? ';text-decoration-color:' + color : ''),
                    options.attributeSanitizers,
                    'style',
                    tag
                );
                if (outputStyle === null) {
                    style = 'solid';
                    color = '';
                    break;
                }
                output.setAttribute('style', outputStyle);
                style = output.style.textDecorationStyle || 'solid';
                color = output.style.textDecorationColor;
                if (output.style.textDecorationLine) {
                    enabled = enabled && output.style.textDecorationLine.includes(lineName);
                }
            }
            let decoration = sanitizeWordValue(
                enabled ? lineName : 'none',
                options.styleSanitizers,
                'text-decoration',
                tag
            );
            const probe = element.ownerDocument.createElement('span');
            probe.style.textDecoration = decoration || 'none';
            if (decoration && /\b(solid|double|dotted|dashed|wavy)\b/.test(decoration)) {
                style = probe.style.textDecorationStyle || 'solid';
            }
            if (
                probe.style.textDecorationColor &&
                (!/^(currentcolor|initial)$/i.test(probe.style.textDecorationColor) ||
                    /\b(currentcolor|initial)\b/i.test(decoration || ''))
            ) {
                color = probe.style.textDecorationColor;
            }
            decoration = sanitizeWordValue(
                probe.style.textDecorationLine || 'none',
                options.styleSanitizers,
                'text-decoration-line',
                tag
            );
            probe.style.textDecorationLine = '';
            probe.style.textDecorationLine = decoration || 'none';
            enabled = enabled && probe.style.textDecorationLine.includes(lineName);
            const transformed = sanitizeWordValue(
                style,
                options.styleSanitizers,
                'text-decoration-style',
                tag
            );
            style = transformed || 'solid';
            if (color) {
                color =
                    sanitizeWordValue(
                        color,
                        options.styleSanitizers,
                        'text-decoration-color',
                        tag
                    ) || '';
            }
        }
        words = words && enabled;
        if (accepted === null && nativeSource) {
            style = 'solid';
            words = false;
            color = '';
        }
        modes.set(element, words);
        if (enabled || format[enabledKey] !== undefined) {
            format[enabledKey] = enabled;
        }
        if (enabled && /^(solid|double|dotted|dashed|wavy)$/.test(style)) {
            if (style != 'solid' || format[styleKey]) {
                format[styleKey] = style as UnderlineFormat['underlineStyle'];
            }
        } else {
            delete format[styleKey];
        }
        if (color && (enabled || nativeColor)) {
            const probe = element.ownerDocument.createElement('span');
            probe.style.color = color;
            if (probe.style.color) {
                format[colorKey] = /^(currentcolor|initial|unset|revert|revert-layer)$/i.test(color)
                    ? source.style.color || context.segmentFormat.textColor || 'currentColor'
                    : color;
            }
        } else if (nativeSource || hasColor || !enabled) {
            delete format[colorKey];
        }
    };

    const parseOnBlock: FormatParser<UnderlineFormat & StrikeFormat> = (
        format,
        element,
        context,
        defaultStyle
    ) => {
        parse(format, element, context, defaultStyle);
        // A paragraph-wide decoration would also paint across uncovered word-only spaces.
        // Keep ownership on the text runs, where nested patterns and resets can be represented.
        if (format[enabledKey] !== undefined) {
            context.segmentFormat[enabledKey] = format[enabledKey];
            context.segmentFormat[styleKey] = format[styleKey];
            context.segmentFormat[colorKey] = format[colorKey];
            delete format[enabledKey];
            delete format[styleKey];
            delete format[colorKey];
        }
    };

    const textProcessor: ElementProcessor<Text> = (group, node, context) => {
        if (ownsText() || !wordMode(node.parentElement)) {
            if (
                !ownsText() &&
                /^ +$/.test(node.nodeValue || '') &&
                wordSource(node.parentElement)
            ) {
                node.nodeValue = '\u00a0' + (node.nodeValue || '').slice(1);
            }
            (fallback || context.defaultElementProcessors['#text'])(group, node, context);
            return;
        }
        const literal = context.getPreservedText
            ? context.getPreservedText(node, context, true)
            : node.nodeValue || '';
        if (literal === undefined) {
            node.nodeValue =
                node.nodeValue?.replace(/^ +$/, spaces => '\u00a0' + spaces.slice(1)) ?? '';
            (fallback || context.defaultElementProcessors['#text'])(group, node, context);
            return;
        }
        for (const text of literal.match(/\s+|\S+/gu) || []) {
            const underline = /\S/u.test(text);
            const local = {
                ...context,
                segmentFormat: { ...context.segmentFormat, underline },
                link: {
                    ...context.link,
                    format: { ...context.link.format, underline },
                },
            };
            addTextSegment(group, text, local, true /*preserveSpaces*/);
        }
    };
    const wrap = (processor: ElementProcessor<HTMLElement>): ElementProcessor<HTMLElement> => (
        group,
        element,
        context
    ) => {
        if (fallback) {
            processor(group, element, context);
            return;
        }
        const processors = context.elementProcessors;
        fallback = processors['#text'];
        context.elementProcessors = { ...processors, '#text': textProcessor };
        try {
            processor(group, element, context);
        } finally {
            context.elementProcessors = processors;
            fallback = undefined;
        }
    };
    return { parse, parseOnBlock, wrap };
}
