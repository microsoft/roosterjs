import { getOpenTypeSettings } from 'roosterjs-content-model-dom';
import { createWordStyleLookup, getWordStyle, sanitizeWordValue } from './createWordStyleLookup';
import type {
    ContentModelSegmentFormat,
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    FormatParser,
} from 'roosterjs-content-model-types';

const keywords = [
    'none',
    'standard',
    'contextual',
    'standardcontextual',
    'historical',
    'standardhistorical',
    'contextualhistorical',
    'standardcontextualhistorical',
    'discretionary',
    'standarddiscretionary',
    'contextualdiscretionary',
    'standardcontextualdiscretionary',
    'historicaldiscretionary',
    'standardhistoricaldiscretionary',
    'contextualhistoricaldiscretionary',
    'all',
];

/**
 * @internal
 * Qualified native requests: FWriteCssLigatures / sprmCOl and
 * FWriteCssNumForm / sprmCOnf, FWriteCssNumSpace / sprmCOns and
 * FWriteCssCntxtAlts / sprmCFOca, FWriteCssStylisticSets / sprmCOss.
 */
export function createWordLigatureParser(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    domCreator?: DOMCreator,
    defaults?: DomToModelOption
): FormatParser<ContentModelSegmentFormat> {
    const lookup = createWordStyleLookup(html, 'mso-ligatures', domCreator);
    const numberLookup = createWordStyleLookup(html, 'mso-number-form', domCreator);
    const spacingLookup = createWordStyleLookup(html, 'mso-number-spacing', domCreator);
    const alternatesLookup = createWordStyleLookup(html, 'mso-contextual-alternates', domCreator);
    const setsLookup = createWordStyleLookup(html, 'mso-stylistic-set', domCreator);
    return (format, element) => {
        if (
            options.formatParserOverride?.openType !== undefined ||
            defaults?.formatParserOverride?.openType !== undefined
        ) {
            delete format.nativeLigatures;
            delete format.nativeNumberForm;
            delete format.nativeNumberSpacing;
            delete format.nativeContextualAlternates;
            delete format.nativeStylisticSets;
            return;
        }
        normalizeWordCaps(element, options);
        const tag = element.tagName.toLowerCase();
        const raw =
            sanitizeWordValue(lookup(element), options.attributeSanitizers, 'style', tag) || '';
        const value = getWordStyle(element, raw, 'mso-ligatures');
        const accepted =
            value && sanitizeWordValue(value, options.styleSanitizers, 'mso-ligatures', tag);
        const mask = keywords.indexOf(accepted?.trim().toLowerCase() || '');
        if (mask >= 0) {
            format.nativeLigatures = mask;
        }
        const numberRaw =
            sanitizeWordValue(numberLookup(element), options.attributeSanitizers, 'style', tag) ||
            '';
        const numberValue = getWordStyle(element, numberRaw, 'mso-number-form');
        const numberForm = (
            numberValue &&
            sanitizeWordValue(numberValue, options.styleSanitizers, 'mso-number-form', tag)
        )
            ?.trim()
            .toLowerCase();
        if (numberForm == 'default' || numberForm == 'lining' || numberForm == 'oldstyle') {
            format.nativeNumberForm = numberForm;
        }
        const spacingRaw =
            sanitizeWordValue(spacingLookup(element), options.attributeSanitizers, 'style', tag) ||
            '';
        const spacingValue = getWordStyle(element, spacingRaw, 'mso-number-spacing');
        const numberSpacing = (
            spacingValue &&
            sanitizeWordValue(spacingValue, options.styleSanitizers, 'mso-number-spacing', tag)
        )
            ?.trim()
            .toLowerCase();
        if (
            numberSpacing == 'default' ||
            numberSpacing == 'proportional' ||
            numberSpacing == 'tabular'
        ) {
            format.nativeNumberSpacing = numberSpacing;
        }
        const alternatesRaw =
            sanitizeWordValue(
                alternatesLookup(element),
                options.attributeSanitizers,
                'style',
                tag
            ) || '';
        const alternatesValue = getWordStyle(element, alternatesRaw, 'mso-contextual-alternates');
        const alternates = (
            alternatesValue &&
            sanitizeWordValue(
                alternatesValue,
                options.styleSanitizers,
                'mso-contextual-alternates',
                tag
            )
        )
            ?.trim()
            .toLowerCase();
        if (alternates == 'yes' || alternates == 'no') {
            format.nativeContextualAlternates = alternates == 'yes';
        }
        const setsRaw =
            sanitizeWordValue(setsLookup(element), options.attributeSanitizers, 'style', tag) || '';
        const setsValue = getWordStyle(element, setsRaw, 'mso-stylistic-set');
        const sets = (
            setsValue &&
            sanitizeWordValue(setsValue, options.styleSanitizers, 'mso-stylistic-set', tag)
        )?.trim();
        // The qualified writer emits a decimal LONG mask. Reserved bits and
        // alternative numeric syntax have no qualified import semantics here.
        if (sets && /^\d+$/.test(sets) && Number(sets) <= 0xfffff) {
            format.nativeStylisticSets = Number(sets);
        }
        if (
            format.nativeLigatures === undefined &&
            format.nativeNumberForm === undefined &&
            format.nativeNumberSpacing === undefined &&
            format.nativeContextualAlternates === undefined &&
            format.nativeStylisticSets === undefined
        ) {
            return;
        }
        const projected = getOpenTypeSettings(format);
        const probe = element.ownerDocument.createElement('span');
        probe.style.fontFeatureSettings = projected;
        const canonical = probe.style.fontFeatureSettings;
        for (const owner of [tag, 'span']) {
            probe.setAttribute(
                'style',
                sanitizeWordValue(
                    probe.style.cssText,
                    options.attributeSanitizers,
                    'style',
                    owner
                ) || ''
            );
            const result = sanitizeWordValue(
                probe.style.fontFeatureSettings,
                options.styleSanitizers,
                'font-feature-settings',
                owner
            );
            probe.style.fontFeatureSettings = '';
            probe.style.fontFeatureSettings = result || '';
        }
        if (probe.style.fontFeatureSettings != canonical) {
            // Policy owns presented CSS. A rejected/transformed projection cannot
            // leave a hidden request which later edits would resurrect.
            delete format.nativeLigatures;
            delete format.nativeNumberForm;
            delete format.nativeNumberSpacing;
            delete format.nativeContextualAlternates;
            delete format.nativeStylisticSets;
            format.fontFeatureSettings = probe.style.fontFeatureSettings || undefined;
        }
    };
}

function normalizeWordCaps(
    element: HTMLElement,
    options: Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>
): boolean {
    const raw = element.getAttribute('style') || '';
    const legacy = /(^|;)\s*font-variant\s*:\s*(small-caps|normal)\s*(!important\s*)?(?=;|$)/gi;
    if (!raw.match(legacy)) {
        return false;
    }
    const tag = element.tagName.toLowerCase();
    const accepted = sanitizeWordValue(raw, options.attributeSanitizers, 'style', tag) || '';
    if (accepted != raw) {
        // A custom whole-style transformation owns its output. Leave the source
        // intact for the canonical parsers rather than applying that policy twice.
        return false;
    }
    const probe = element.ownerDocument.createElement('span');
    // Word's fSmallCaps writer uses these two legacy values for caps alone.
    // Do not turn their CSSOM expansion into numeric/ligature resets. Explicit
    // longhands and broader modern shorthands still go through normal parsing.
    element.setAttribute(
        'style',
        accepted.replace(legacy, (_, prefix, value, priority) => {
            probe.style.fontVariant = '';
            probe.style.fontVariant =
                sanitizeWordValue(value, options.styleSanitizers, 'font-variant', tag) || '';
            const variant = probe.style.fontVariant;
            const property =
                variant == 'small-caps' || variant == 'normal'
                    ? 'font-variant-caps'
                    : 'font-variant';
            return (
                prefix + (variant ? property + ':' + variant + (priority ? '!important' : '') : '')
            );
        })
    );
    return true;
}
