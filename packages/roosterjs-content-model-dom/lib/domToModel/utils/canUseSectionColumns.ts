import type { ContentModelBlockFormat, DomToModelContext } from 'roosterjs-content-model-types';

/**
 * @internal Defer non-default flow axes until the group can emit them, rather
 * than changing column order while preserving direction only on paragraphs.
 */
export function canUseSectionColumns(
    element: HTMLElement,
    context: DomToModelContext,
    format: Readonly<ContentModelBlockFormat> = context.blockFormat
) {
    if (
        [context.blockFormat, format].some(
            value =>
                (value.direction && value.direction != 'ltr') ||
                (value.writingMode && value.writingMode != 'horizontal-tb')
        )
    ) {
        return false;
    }
    for (let current: HTMLElement | null = element; current; current = current.parentElement) {
        const direction = current.style.direction || current.dir;
        const writingMode = current.style.writingMode;
        if ((direction && direction != 'ltr') || (writingMode && writingMode != 'horizontal-tb')) {
            return false;
        }
    }
    return true;
}
