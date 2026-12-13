import type { SectionColumnsFormat } from 'roosterjs-content-model-types';

/**
 * Whether a group owns column flow, including explicit one-column and automatic resets.
 */
export function hasSectionColumns(format: Readonly<SectionColumnsFormat>): boolean {
    return format.columnCount !== undefined || format.columnGap !== undefined;
}
