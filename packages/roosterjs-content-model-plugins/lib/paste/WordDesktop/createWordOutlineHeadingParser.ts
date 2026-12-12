import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type {
    AriaFormat,
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    FormatParser,
    RoleFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Word's outline level is structural metadata, not an instruction to apply h1-h6 styling.
 */
export function createWordOutlineHeadingParser(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    domCreator?: DOMCreator,
    defaultOptions?: DomToModelOption
): FormatParser<RoleFormat & AriaFormat> {
    const lookup = createWordStyleLookup(html, 'mso-outline-level', domCreator);

    return (format, element, context, defaultStyle) => {
        // Explicit semantics remain authoritative even when their policy rejects them.
        // List containers must retain listitem semantics, not become headings.
        if (
            (element.tagName != 'P' && element.tagName != 'DIV') ||
            element.hasAttribute('role') ||
            element.hasAttribute('aria-level')
        ) {
            return;
        }

        const tag = element.tagName;
        const raw = sanitizeWordValue(lookup(element), options.attributeSanitizers, 'style', tag);
        const native = getWordStyle(element, raw || '', 'mso-outline-level');
        const level = native
            ? sanitizeWordValue(native, options.styleSanitizers, 'mso-outline-level', tag)?.trim()
            : undefined;

        if (!level || !/^[1-9]$/.test(level)) {
            return;
        }

        const source = element.cloneNode(false) as HTMLElement;
        const projected: RoleFormat & AriaFormat = {};

        for (const [name, value] of [
            ['role', 'heading'],
            ['aria-level', level],
        ]) {
            const accepted = sanitizeWordValue(value, options.attributeSanitizers, name, tag);
            if (accepted === null) {
                return;
            }
            source.setAttribute(name, accepted);
        }

        for (const key of ['role', 'aria'] as const) {
            const override = options.formatParserOverride?.[key];
            const defaultOverride = defaultOptions?.formatParserOverride?.[key];
            const parser =
                override !== undefined
                    ? override
                    : defaultOverride !== undefined
                    ? defaultOverride
                    : context.defaultFormatParsers[key];
            if (!parser) {
                return;
            }
            parser(projected, source, context, defaultStyle);
        }

        // Do not turn a rejected level into ARIA's implicit level-two heading.
        if (
            projected.role &&
            projected.ariaLevel &&
            projected.ariaLevel > 0 &&
            Number.isSafeInteger(projected.ariaLevel)
        ) {
            Object.assign(format, projected);
        }
    };
}
