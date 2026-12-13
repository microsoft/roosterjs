import type { FormatHandler } from '../FormatHandler';
import type { SectionColumnsFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const sectionColumnsFormatHandler: FormatHandler<SectionColumnsFormat> = {
    parse: (format, element) => {
        const style = element.style;
        const width = style.columnWidth;
        if (width && !/^(auto|initial|unset)$/.test(width)) {
            return;
        }
        const count = normalizeSectionColumnCount(style.columnCount);
        const gap = normalizeSectionColumnGap(style.columnGap);
        if (count !== undefined) {
            format.columnCount = count;
        }
        if (gap !== undefined) {
            format.columnGap = gap;
        }
    },
    apply: (format, element) => {
        if (format.columnCount !== undefined) {
            element.style.columnCount = String(format.columnCount);
        }
        if (format.columnGap !== undefined) {
            element.style.columnGap = format.columnGap;
        }
    },
};

/**
 * Normalize a bounded equal-column count, including non-inherited resets.
 */
export function normalizeSectionColumnCount(value: string): number | 'auto' | undefined {
    const count = reset(value.trim().toLowerCase(), 'auto');
    return count == 'auto'
        ? count
        : /^[1-9]\d*$/.test(count) && Number.isSafeInteger(Number(count))
        ? Number(count)
        : undefined;
}

/**
 * Normalize a nonnegative physical column gap, including its normal reset.
 */
export function normalizeSectionColumnGap(value: string): string | undefined {
    const gap = reset(value.trim().toLowerCase(), 'normal');
    return gap == 'normal' ||
        gap == '0' ||
        (/^(?:\d+(?:\.\d+)?|\.\d+)(?:px|pt|pc|in|cm|mm|q)$/.test(gap) &&
            Number.isFinite(parseFloat(gap)))
        ? gap
        : undefined;
}

function reset(value: string, initial: string) {
    return value == 'initial' || value == 'unset' ? initial : value;
}
