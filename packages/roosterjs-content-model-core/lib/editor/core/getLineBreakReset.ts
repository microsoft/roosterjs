import { normalizeLineBreak, readLineBreak, writeLineBreak } from 'roosterjs-content-model-dom';
import { getInheritedFormatReset } from './getInheritedFormatReset';
import type { EditorCore, EditorOptions } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function getLineBreakReset(core: EditorCore, provider?: EditorOptions['lineBreakDefault']) {
    return getInheritedFormatReset(
        core,
        'lineBreak',
        readLineBreak,
        writeLineBreak,
        normalizeLineBreak,
        provider
    );
}
