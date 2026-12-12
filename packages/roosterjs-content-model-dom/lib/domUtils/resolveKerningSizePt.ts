import { KnownFontSizes } from '../formatHandlers/segment/fontSizeFormatHandler';
import { parseValueWithUnit } from '../formatHandlers/utils/parseValueWithUnit';

/**
 * Resolve supported browser sizes without native import quantization or an
 * invented base. Exact pt and px comparisons deliberately avoid UI rounding.
 */
export function resolveKerningSizePt(
    size: string | undefined,
    inherited?: number,
    root?: number
): number | undefined {
    const value = size?.trim().toLowerCase();
    if (!value || /^(inherit|unset)$/.test(value)) {
        return inherited;
    }
    if (KnownFontSizes[value]) {
        return resolveKerningSizePt(KnownFontSizes[value]);
    }
    if (value == 'smaller' || value == 'larger') {
        return inherited === undefined
            ? undefined
            : inherited * (value == 'smaller' ? 5 / 6 : 6 / 5);
    }
    const match = /^(\d+(?:\.\d+)?|\.\d+)(pt|px|em|rem|%|in)$/.exec(value);
    if (!match) {
        return undefined;
    }
    const amount = Number(match[1]);
    const unit = match[2];
    const result =
        unit == 'pt'
            ? amount
            : unit == 'px'
            ? (amount * 3) / 4
            : unit == 'rem'
            ? root === undefined
                ? undefined
                : root * amount
            : unit == 'em' || unit == '%'
            ? inherited === undefined
                ? undefined
                : (inherited * amount) / (unit == '%' ? 100 : 1)
            : (parseValueWithUnit(value) * 3) / 4;
    return result !== undefined && Number.isFinite(result) && result > 0 ? result : undefined;
}
