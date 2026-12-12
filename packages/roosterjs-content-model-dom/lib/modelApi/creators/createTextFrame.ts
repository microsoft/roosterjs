import type { TextFrame } from 'roosterjs-content-model-types';

let nextFrame = 0;

/**
 * Create an independent inline character frame. Sharing the returned immutable frame
 * across adjacent runs keeps them in a single scope.
 * @param format The border, padding and font metrics of the scope
 */
export function createTextFrame(format: TextFrame['format']): TextFrame {
    return { id: 'frame-' + ++nextFrame, format: { ...format } };
}
