import type { FormatHandler } from '../FormatHandler';
import type { HyphensFormat, HyphensValue } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function normalizeHyphens(value: string | undefined): HyphensValue | undefined {
    const normalized = value?.trim().toLowerCase();
    return normalized == 'none' || normalized == 'manual' || normalized == 'auto'
        ? normalized
        : undefined;
}

/**
 * @internal
 */
export const hyphensFormatHandler: FormatHandler<HyphensFormat> = {
    parse: (format, element) => {
        const supplied = element.style.hyphens;
        const value = normalizeHyphens(supplied == 'initial' ? 'manual' : supplied);
        if (value) {
            format.hyphens = value;
        }
    },
    apply: (format, element) => {
        // General clones may retain source CSS. Only the canonical applier owns its removal.
        element.style.removeProperty('hyphens');
        if (format.hyphens) {
            element.style.hyphens = format.hyphens;
        }
    },
};
