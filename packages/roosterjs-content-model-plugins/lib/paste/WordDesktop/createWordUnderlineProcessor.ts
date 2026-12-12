import { addTextSegment } from 'roosterjs-content-model-dom';
import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type {
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    ElementProcessor,
    FormatParser,
    UnderlineFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Import verified scalar kul patterns or cvUl colors, never guessed compound values.
 * Word coverage becomes editable text runs, not a typing mode.
 */
export function createWordUnderlineProcessor(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    domCreator?: DOMCreator
) {
    const rawStyles = createWordStyleLookup(html, 'text-underline', domCreator);
    const modes = new WeakMap<HTMLElement, boolean>();
    let fallback: ElementProcessor<Text> | undefined;
    const wordMode = (element: HTMLElement | null): boolean =>
        element ? modes.get(element) ?? wordMode(element.parentElement) : false;

    const parse: FormatParser<UnderlineFormat> = (format, element, context) => {
        if (options.formatParserOverride?.underline === null) {
            return;
        }
        const raw = rawStyles(element);
        const nativeSource = getWordStyle(element, raw, 'text-underline');
        const hasDecoration = !!(
            element.style.textDecorationLine || element.style.textDecorationStyle
        );
        if (!nativeSource && !hasDecoration && element.tagName != 'U' && element.tagName != 'A') {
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
        const nativeValue = getWordStyle(element, accepted ?? '', 'text-underline');
        const native = nativeValue
            ? sanitizeWordValue(
                  nativeValue,
                  options.styleSanitizers,
                  'text-underline',
                  element.tagName
              )
                  ?.trim()
                  .toLowerCase()
            : undefined;
        const line = source.style.textDecorationLine;
        const explicitStyle = source.style.textDecorationStyle;
        const colorProbe = element.ownerDocument.createElement('span');
        if (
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
            : nativeColor || format.underlineColor || '';
        // A bare "underline" is Word's standard fallback, not an explicit stroke override.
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
            native == 'wave' ||
            native == 'words' ||
            native == 'single' ||
            native == 'none';
        if (
            !supported &&
            !nativeColor &&
            !line.includes('underline') &&
            line != 'none' &&
            element.tagName != 'U' &&
            element.tagName != 'A'
        ) {
            return;
        }
        let underline =
            element.style.textDecorationLine == 'none' && !line
                ? false
                : line
                ? line.includes('underline')
                : supported
                ? native != 'none'
                : !!format.underline;
        let style = hasPattern
            ? explicitStyle || 'solid'
            : supported
            ? native == 'double'
                ? 'double'
                : native == 'wave'
                ? 'wavy'
                : 'solid'
            : hasDecoration || element.tagName == 'U'
            ? explicitStyle || 'solid'
            : format.underlineStyle || 'solid';
        let words = supported && native == 'words' && !hasPattern && underline;

        // Both the native source tag and the emitted decoration owner must accept the translation.
        for (let index = 0; index < 2; index++) {
            const tag = index == 0 ? element.tagName : format === context.link.format ? 'A' : 'U';
            if (index == 1) {
                const output = element.ownerDocument.createElement('span');
                const outputStyle = sanitizeWordValue(
                    'text-decoration-line:' +
                        (underline ? 'underline' : 'none') +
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
                    underline = underline && output.style.textDecorationLine.includes('underline');
                }
            }
            let decoration = sanitizeWordValue(
                underline ? 'underline' : 'none',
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
            underline = underline && probe.style.textDecorationLine.includes('underline');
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
        words = words && underline;
        if (accepted === null && nativeSource) {
            style = 'solid';
            words = false;
            color = '';
        }
        modes.set(element, words);
        if (underline || format.underline !== undefined) {
            format.underline = underline;
        }
        if (underline && /^(solid|double|dotted|dashed|wavy)$/.test(style)) {
            if (style != 'solid' || format.underlineStyle) {
                format.underlineStyle = style as UnderlineFormat['underlineStyle'];
            }
        } else {
            delete format.underlineStyle;
        }
        if (color && (underline || nativeColor)) {
            const probe = element.ownerDocument.createElement('span');
            probe.style.color = color;
            if (probe.style.color) {
                format.underlineColor = /^(currentcolor|initial|unset|revert|revert-layer)$/i.test(
                    color
                )
                    ? source.style.color || context.segmentFormat.textColor || 'currentColor'
                    : color;
            }
        } else if (nativeSource || hasColor || !underline) {
            delete format.underlineColor;
        }
    };

    const parseOnBlock: FormatParser<UnderlineFormat> = (
        format,
        element,
        context,
        defaultStyle
    ) => {
        parse(format, element, context, defaultStyle);
        // A paragraph-wide decoration would also paint across uncovered word-only spaces.
        // Keep ownership on the text runs, where nested patterns and resets can be represented.
        if (format.underline !== undefined) {
            context.segmentFormat.underline = format.underline;
            context.segmentFormat.underlineStyle = format.underlineStyle;
            context.segmentFormat.underlineColor = format.underlineColor;
            delete format.underline;
            delete format.underlineStyle;
            delete format.underlineColor;
        }
    };

    const textProcessor: ElementProcessor<Text> = (group, node, context) => {
        if (!wordMode(node.parentElement)) {
            (fallback || context.defaultElementProcessors['#text'])(group, node, context);
            return;
        }
        for (const text of (node.nodeValue || '').match(/\s+|\S+/gu) || []) {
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
