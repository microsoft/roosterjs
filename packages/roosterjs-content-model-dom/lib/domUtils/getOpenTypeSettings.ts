import type { LetterSpacingFormat, OpenTypeFormat } from 'roosterjs-content-model-types';

/**
 * Compose the presented low-level feature list without mutating the requested
 * format. Native groups can add defaults; supplied CSS owns its corresponding
 * tags. Unrelated feature tags and variable-font axes are never reset.
 */
export function getOpenTypeSettings(format: OpenTypeFormat & LetterSpacingFormat): string {
    const mask = format.nativeLigatures;
    const settings: Record<string, number> = {};
    const variant = format.fontVariantLigatures || '';
    const spacing = format.letterSpacing;
    const enabled = !spacing || spacing == 'normal' || parseFloat(spacing) == 0;
    const tags = ['liga', 'clig', 'hlig', 'dlig'];
    const groups = [
        'common-ligatures',
        'common-ligatures',
        'historical-ligatures',
        'discretionary-ligatures',
    ];
    tags.forEach((tag, index) => {
        if (
            mask !== undefined &&
            Number.isInteger(mask) &&
            mask >= 0 &&
            mask <= 15 &&
            variant != 'none' &&
            variant != 'normal' &&
            !variant.includes(groups[index])
        ) {
            settings[tag] = enabled && mask & (1 << index) ? 1 : 0;
        }
    });
    if (
        typeof format.nativeContextualAlternates == 'boolean' &&
        variant != 'none' &&
        variant != 'normal' &&
        !variant.includes('contextual')
    ) {
        settings.calt = format.nativeContextualAlternates ? 1 : 0;
    }
    const form = format.nativeNumberForm;
    const numeric = format.fontVariantNumeric || '';
    if (
        (form == 'default' || form == 'lining' || form == 'oldstyle') &&
        numeric != 'normal' &&
        !numeric.includes('lining-nums') &&
        !numeric.includes('oldstyle-nums')
    ) {
        settings.lnum = form == 'lining' ? 1 : 0;
        settings.onum = form == 'oldstyle' ? 1 : 0;
    }
    const numberSpacing = format.nativeNumberSpacing;
    if (
        (numberSpacing == 'default' ||
            numberSpacing == 'proportional' ||
            numberSpacing == 'tabular') &&
        numeric != 'normal' &&
        !numeric.includes('proportional-nums') &&
        !numeric.includes('tabular-nums')
    ) {
        settings.pnum = numberSpacing == 'proportional' ? 1 : 0;
        settings.tnum = numberSpacing == 'tabular' ? 1 : 0;
    }
    const stylisticSets = format.nativeStylisticSets;
    const alternates = format.fontVariantAlternates || '';
    if (
        stylisticSets !== undefined &&
        Number.isInteger(stylisticSets) &&
        stylisticSets >= 0 &&
        stylisticSets <= 0xfffff &&
        alternates != 'normal' &&
        !alternates.includes('styleset(')
    ) {
        for (let i = 1; i <= 20; i++) {
            settings['ss' + ('0' + i).slice(-2)] = stylisticSets & (1 << (i - 1)) ? 1 : 0;
        }
    }
    const supplied = format.fontFeatureSettings || '';
    const defaults = Object.keys(settings)
        .sort()
        .map(tag => '"' + tag + '" ' + settings[tag]);
    // Keep the entire validated CSS list, including escaped or unknown tags.
    // CSS resolves later duplicate tags in favor of the supplied value.
    if (supplied && supplied != 'normal') {
        defaults.push(supplied);
    }
    return defaults.join(', ') || (supplied == 'normal' ? 'normal' : '');
}
