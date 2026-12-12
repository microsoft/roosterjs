import type { ValueSanitizer } from 'roosterjs-content-model-types';

/**
 * Default style sanitizers for PastePlugin and DragAndDropPlugin.
 */
export const DefaultSanitizers: Record<string, ValueSanitizer> = {
    // DIV/P width is constrained after container parsing, so authorized intrinsic-width
    // containers can retain it without bypassing an explicit caller width policy.
    height: divParagraphSanitizer,
    'inline-size': divParagraphSanitizer,
    'block-size': divParagraphSanitizer,
};

/**
 * @internal
 * exported only for unit test
 */
export function divParagraphSanitizer(value: string, tagName: string): string | null {
    const tag = tagName.toLowerCase();
    if (tag == 'div' || tag == 'p') {
        return null;
    }
    return value;
}
