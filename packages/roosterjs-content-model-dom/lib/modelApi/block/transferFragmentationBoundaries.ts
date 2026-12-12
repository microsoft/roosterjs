import type { ContentModelBlockFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 * A split retains only the original outer boundaries; a join deletes the
 * internal boundary. Explicit auto is transferred just like any other value.
 */
export function transferFragmentationBoundaries(
    first: ContentModelBlockFormat,
    last: ContentModelBlockFormat,
    operation: 'split' | 'join'
) {
    if (operation == 'split') {
        delete last.breakBefore;
        if (first.breakAfter === undefined) {
            delete last.breakAfter;
        } else {
            last.breakAfter = first.breakAfter;
        }
        delete first.breakAfter;
    } else {
        if (last.breakAfter === undefined) {
            delete first.breakAfter;
        } else {
            first.breakAfter = last.breakAfter;
        }
    }
}
