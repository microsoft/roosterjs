import type { LetterSpacingFormat, OpenTypeFormat } from 'roosterjs-content-model-types';

/**
 * Compose the presented low-level feature list without mutating the requested
 * format. Native groups can add defaults; supplied CSS owns its corresponding
 * tags. Unrelated feature tags and variable-font axes are never reset.
 */
export function getOpenTypeSettings(format: OpenTypeFormat & LetterSpacingFormat): string {
    const mask = format.nativeLigatures;
    if (mask === undefined || !Number.isInteger(mask) || mask < 0 || mask > 15) {
        return format.fontFeatureSettings || '';
    }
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
        if (variant != 'none' && variant != 'normal' && !variant.includes(groups[index])) {
            settings[tag] = enabled && mask & (1 << index) ? 1 : 0;
        }
    });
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
