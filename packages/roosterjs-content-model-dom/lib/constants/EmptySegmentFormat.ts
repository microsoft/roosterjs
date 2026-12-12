import type { ContentModelSegmentFormat } from 'roosterjs-content-model-types';

/**
 * Provide a default empty instance of segment format with all its properties
 */
export const EmptySegmentFormat: Readonly<
    Required<Omit<ContentModelSegmentFormat, 'textFrames' | 'rubyAlign'>> &
        Pick<ContentModelSegmentFormat, 'textFrames' | 'rubyAlign'>
> = {
    backgroundColor: '',
    fontFamily: '',
    fontSize: '',
    fontWeight: '',
    italic: false,
    lang: '',
    isHidden: false,
    letterSpacing: '',
    lineHeight: '',
    strikethrough: false,
    spellCheck: '',
    superOrSubScriptFontSize: '',
    superOrSubScriptSequence: '',
    textColor: '',
    textOffset: '',
    textFrames: undefined,
    textTransform: '',
    fontVariantCaps: '',
    underline: false,
    underlineStyle: '',
    underlineColor: '',
    strikethroughColor: '',
    strikethroughStyle: '',
};
