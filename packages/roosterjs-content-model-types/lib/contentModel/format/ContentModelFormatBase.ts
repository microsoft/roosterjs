import type { TextFrame } from './formatParts/TextFrameFormat';

/**
 * Base type of content model format.
 * Formats contain simple values or immutable character-frame scopes.
 * So that we can use a single level copy ({...object}) to easily clone a format object
 */
export type ContentModelFormatBase<
    V extends string | number | boolean | undefined | null | readonly TextFrame[] =
        | string
        | number
        | boolean
        | undefined
        | null
        | readonly TextFrame[]
> = {
    [key: string]: V;
};
