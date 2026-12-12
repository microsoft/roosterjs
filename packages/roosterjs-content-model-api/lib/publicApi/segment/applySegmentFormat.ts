import { formatSegmentWithContentModel } from '../utils/formatSegmentWithContentModel';
import { createTextFrame } from 'roosterjs-content-model-dom';
import type {
    ContentModelSegmentFormat,
    IEditor,
    LineBreakReset,
    InheritedFormatReset,
    HyphensValue,
} from 'roosterjs-content-model-types';

/**
 * Bulk apply supplied segment attributes to all selected content, preserving omitted attributes.
 * Supplying underline or strikethrough resets its omitted pattern/color for format painter.
 * Supply textTransform: 'none' to reset case presentation without changing stored characters.
 * Supply fontVariantCaps: 'normal' to reset caps glyph presentation independently.
 * Supply lang: '' to reset inherited language to unknown; omission preserves language.
 * Supply textOffset: '0px' to reset vertical paint displacement without changing line metrics.
 * Supply textFrames: [] to remove character frames; omission preserves their scopes.
 * Supplied OpenType CSS fields reset only their own group. Character spacing
 * changes recompute native ligature presentation without discarding the request.
 * Font-size edits also preserve a native kerning threshold. Supplying fontKerning
 * replaces that request; supplying nativeKerningThresholdPt replaces authored CSS.
 * A painter can supply fontKerning: 'auto' to explicitly reset an absent source.
 * @param editor The editor to operate on
 * @param newFormat The segment format to apply
 * @param options An explicit destination reset request; omitted lineBreak otherwise preserves it.
 * @returns False if a requested reset has no permitted, scoped destination evidence.
 */
export function applySegmentFormat(
    editor: IEditor,
    newFormat: Readonly<ContentModelSegmentFormat>,
    options?: { resetLineBreak?: boolean; resetHyphens?: boolean }
) {
    let reset: LineBreakReset | undefined;
    let hyphensReset: InheritedFormatReset<HyphensValue> | undefined;
    let accepted = true;
    const textFrames = newFormat.textFrames?.map(frame => createTextFrame(frame.format));
    formatSegmentWithContentModel(
        editor,
        'applySegmentFormat',
        (format, _, segment) => {
            const keys: (keyof ContentModelSegmentFormat)[] = [
                'backgroundColor',
                'fontFamily',
                'fontSize',
                'fontWeight',
                'italic',
                'lang',
                'strikethrough',
                'superOrSubScriptSequence',
                'textColor',
                'textOffset',
                'textTransform',
                'fontVariantCaps',
                'letterSpacing',
                'fontFeatureSettings',
                'fontVariantLigatures',
                'fontVariantNumeric',
                'fontVariantAlternates',
                'fontVariationSettings',
                'nativeLigatures',
                'nativeNumberForm',
                'nativeNumberSpacing',
                'nativeContextualAlternates',
                'nativeStylisticSets',
                'nativeKerningThresholdPt',
                'fontKerning',
                'textAutospace',
                'lineBreak',
                'hyphens',
                'underline',
            ];
            keys.forEach(key => {
                if (key in newFormat && (key != 'hyphens' || newFormat.hyphens !== undefined)) {
                    Object.assign(format, { [key]: newFormat[key] });
                }
            });
            if (reset) {
                format.lineBreak = reset.value;
            }
            if (hyphensReset) {
                format.hyphens = hyphensReset.value;
            }
            if ('fontKerning' in newFormat && newFormat.fontKerning !== undefined) {
                delete format.nativeKerningThresholdPt;
            } else if ('nativeKerningThresholdPt' in newFormat) {
                delete format.fontKerning;
            }
            if ('textFrames' in newFormat) {
                format.textFrames = textFrames;
            }
            for (const key of ['underlineStyle', 'underlineColor'] as const) {
                if (key in newFormat || 'underline' in newFormat) {
                    if (newFormat.underline !== false && newFormat[key]) {
                        Object.assign(format, { [key]: newFormat[key] });
                    } else {
                        delete format[key];
                    }
                    if (segment?.link) {
                        if (format[key]) {
                            Object.assign(segment.link.format, { [key]: format[key] });
                        } else {
                            delete segment.link.format[key];
                        }
                    }
                }
            }
            for (const key of ['strikethroughStyle', 'strikethroughColor'] as const) {
                if (key in newFormat || 'strikethrough' in newFormat) {
                    if (newFormat.strikethrough !== false && newFormat[key]) {
                        Object.assign(format, { [key]: newFormat[key] });
                    } else {
                        delete format[key];
                    }
                }
            }
        },
        undefined /* segmentHasStyleCallback*/,
        true /*includingFormatHandler*/,
        undefined,
        options?.resetLineBreak || options?.resetHyphens
            ? () => {
                  reset = options.resetLineBreak ? editor.getLineBreakReset?.() : undefined;
                  hyphensReset = options.resetHyphens ? editor.getHyphensReset?.() : undefined;
                  accepted =
                      (!options.resetLineBreak || !!reset?.isCurrent()) &&
                      (!options.resetHyphens || !!hyphensReset?.isCurrent());
                  return accepted;
              }
            : undefined
    );
    return accepted;
}
