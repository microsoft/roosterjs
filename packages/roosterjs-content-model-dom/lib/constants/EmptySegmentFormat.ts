import type { ContentModelSegmentFormat } from 'roosterjs-content-model-types';

/**
 * Provide a default empty instance of segment format with all its properties
 */
export const EmptySegmentFormat: Readonly<Required<ContentModelSegmentFormat>> = {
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
    textTransform: '',
    fontVariantCaps: '',
    underline: false,
    underlineStyle: '',
    underlineColor: '',
    strikethroughColor: '',
    strikethroughStyle: '',
};
