import { getMetadata } from '../../modelApi/metadata/updateMetadata';
import { resolveKerningSizePt } from '../../domUtils/resolveKerningSizePt';
import type { FormatHandler } from '../FormatHandler';
import type { ContentModelSegmentFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export function isNativeKerningThreshold(value: unknown): value is number {
    return (
        typeof value == 'number' &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= 32767.5 &&
        Number.isInteger(value * 2)
    );
}

/**
 * @internal
 */
export const kerningFormatHandler: FormatHandler<ContentModelSegmentFormat> = {
    parse: (format, element) => {
        const presented = element.style.fontKerning;
        const metadata = getMetadata<{
            kerning?: { version?: number; threshold?: number; projection?: string };
        }>({
            dataset: { editingInfo: element.getAttribute('data-editing-info') || '' },
        });
        const saved = metadata?.kerning;
        if (
            saved?.version == 1 &&
            isNativeKerningThreshold(saved.threshold) &&
            (saved.projection == 'none' ||
                saved.projection == 'normal' ||
                saved.projection == 'unresolved') &&
            presented == (saved.projection == 'unresolved' ? 'auto' : saved.projection)
        ) {
            format.nativeKerningThresholdPt = saved.threshold;
            delete format.fontKerning;
        } else if (presented && presented != 'inherit' && presented != 'unset') {
            delete format.nativeKerningThresholdPt;
            format.fontKerning = presented == 'none' || presented == 'normal' ? presented : 'auto';
        }
    },
    apply: (format, element, context) => {
        const projection = context.kerningProjection;
        const effective = projection?.format || format;
        const threshold = effective.nativeKerningThresholdPt;
        const size =
            projection?.sizePt ??
            resolveKerningSizePt(
                format.fontSize,
                resolveKerningSizePt(context.implicitFormat.fontSize),
                context.rootFontSize ? (context.rootFontSize * 3) / 4 : undefined
            );
        const value =
            projection?.value ??
            effective.fontKerning ??
            (threshold === undefined
                ? undefined
                : threshold === 0
                ? 'none'
                : size === undefined || effective.superOrSubScriptSequence
                ? 'unresolved'
                : size >= threshold
                ? 'normal'
                : 'none');
        const old = getMetadata<Record<string, unknown>>({
            dataset: { editingInfo: element.getAttribute('data-editing-info') || '' },
        });
        const metadata = old && typeof old == 'object' && !Array.isArray(old) ? old : {};
        const inherited = context.implicitFormat;
        element.style.fontKerning =
            value == 'unresolved'
                ? 'auto'
                : value ||
                  (inherited.nativeKerningThresholdPt !== undefined || inherited.fontKerning
                      ? 'auto'
                      : '');
        delete metadata.kerning;
        if (
            threshold !== undefined &&
            effective.fontKerning === undefined &&
            isNativeKerningThreshold(threshold)
        ) {
            metadata.kerning = { version: 1, threshold, projection: value };
        }
        if (Object.keys(metadata).length) {
            element.setAttribute('data-editing-info', JSON.stringify(metadata));
        } else {
            element.removeAttribute('data-editing-info');
        }
    },
};
