import type { BorderFormat } from './BorderFormat';
import type { PaddingFormat } from './PaddingFormat';
import type { FontFamilyFormat } from './FontFamilyFormat';
import type { FontSizeFormat } from './FontSizeFormat';
import type { BackgroundColorFormat } from './BackgroundColorFormat';
import type { TextColorFormat } from './TextColorFormat';
import type { BoldFormat } from './BoldFormat';
import type { ItalicFormat } from './ItalicFormat';

/**
 * An inline character box shared by all runs in its scope.
 */
export interface TextFrame {
    /** Scope identity, distinct even for adjacent boxes with identical styles. */
    readonly id: string;
    /** Box styles and the font metrics of the originating inline element. */
    readonly format: Readonly<
        BorderFormat &
            PaddingFormat &
            FontFamilyFormat &
            FontSizeFormat &
            BackgroundColorFormat &
            TextColorFormat &
            BoldFormat &
            ItalicFormat
    >;
}

/**
 * Editable inline boxes, ordered from outermost to innermost.
 */
export type TextFrameFormat = {
    /** Omission preserves scopes; an empty array explicitly removes them. */
    textFrames?: readonly TextFrame[];
};
