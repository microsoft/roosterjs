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
 * One native field only: FWriteCssLigatures / sprmCOl.
 */
export function createWordLigatureParser(
    html: string,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    domCreator?: DOMCreator,
    defaults?: DomToModelOption
): FormatParser<ContentModelSegmentFormat> {
    const lookup = createWordStyleLookup(html, 'mso-ligatures', domCreator);
    return (format, element) => {
        if (
            options.formatParserOverride?.openType !== undefined ||
            defaults?.formatParserOverride?.openType !== undefined
        ) {
            delete format.nativeLigatures;
            return;
        }
        const tag = element.tagName.toLowerCase();
        const raw =
            sanitizeWordValue(lookup(element), options.attributeSanitizers, 'style', tag) || '';
        const value = getWordStyle(element, raw, 'mso-ligatures');
        const accepted =
            value && sanitizeWordValue(value, options.styleSanitizers, 'mso-ligatures', tag);
        const mask = keywords.indexOf(accepted?.trim().toLowerCase() || '');
        if (mask >= 0) {
            format.nativeLigatures = mask;
            // A font shorthand's default normal is not an explicit feature
            // choice competing with this native field.
            if (
                format.fontVariantLigatures == 'normal' &&
                !getWordStyle(element, raw, 'font-variant-ligatures') &&
                !getWordStyle(element, raw, 'font-variant')
            ) {
                delete format.fontVariantLigatures;
            }
        }
        if (format.nativeLigatures === undefined) {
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
            format.fontFeatureSettings = probe.style.fontFeatureSettings || undefined;
        }
    };
}
