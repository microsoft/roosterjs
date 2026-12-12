import { getOpenTypeSettings } from '../../domUtils/getOpenTypeSettings';
import { getMetadata } from '../../modelApi/metadata/updateMetadata';
import type { FormatHandler } from '../FormatHandler';
import type { OpenTypeFormat, LetterSpacingFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const openTypeFormatHandler: FormatHandler<OpenTypeFormat & LetterSpacingFormat> = {
    parse: (format, element) => {
        for (const key of [
            'fontFeatureSettings',
            'fontVariantLigatures',
            'fontVariantNumeric',
            'fontVariantAlternates',
            'fontVariationSettings',
        ] as const) {
            const value = element.style[key];
            if (
                (key == 'fontVariantLigatures' ||
                    key == 'fontVariantNumeric' ||
                    key == 'fontVariantAlternates') &&
                value == 'normal' &&
                format[key] === undefined &&
                !(key == 'fontVariantLigatures'
                    ? /font-variant(?:-ligatures)?\s*:/i
                    : key == 'fontVariantNumeric'
                    ? /font-variant(?:-numeric)?\s*:/i
                    : /font-variant(?:-alternates)?\s*:/i
                ).test(element.getAttribute('style') || '')
            ) {
                continue;
            }
            if (value && value != 'inherit' && value != 'unset') {
                format[key] = /^(initial|revert|revert-layer)$/.test(value) ? 'normal' : value;
            }
        }
        // Only editor DOM carries native requests. Paste explicitly ignores this
        // metadata and imports presented CSS (or a qualified native source field).
        const info = getMetadata<{ openType?: OpenTypeFormat }>({
            dataset: { editingInfo: element.getAttribute('data-editing-info') || '' },
        });
        const request = info?.openType;
        if (
            request &&
            (request.nativeLigatures !== undefined ||
                request.nativeNumberForm !== undefined ||
                request.nativeNumberSpacing !== undefined ||
                request.nativeContextualAlternates !== undefined ||
                request.nativeStylisticSets !== undefined) &&
            (request.nativeLigatures === undefined ||
                (typeof request.nativeLigatures == 'number' &&
                    Number.isInteger(request.nativeLigatures) &&
                    request.nativeLigatures >= 0 &&
                    request.nativeLigatures <= 15)) &&
            (request.nativeNumberForm === undefined ||
                request.nativeNumberForm == 'default' ||
                request.nativeNumberForm == 'lining' ||
                request.nativeNumberForm == 'oldstyle') &&
            (request.nativeNumberSpacing === undefined ||
                request.nativeNumberSpacing == 'default' ||
                request.nativeNumberSpacing == 'proportional' ||
                request.nativeNumberSpacing == 'tabular') &&
            (request.nativeContextualAlternates === undefined ||
                typeof request.nativeContextualAlternates == 'boolean') &&
            (request.nativeStylisticSets === undefined ||
                (typeof request.nativeStylisticSets == 'number' &&
                    Number.isInteger(request.nativeStylisticSets) &&
                    request.nativeStylisticSets >= 0 &&
                    request.nativeStylisticSets <= 0xfffff)) &&
            (request.fontFeatureSettings === undefined ||
                typeof request.fontFeatureSettings == 'string')
        ) {
            const probe = element.ownerDocument.createElement('span');
            probe.style.fontFeatureSettings = getOpenTypeSettings({
                ...format,
                nativeLigatures: request.nativeLigatures,
                nativeNumberForm: request.nativeNumberForm,
                nativeNumberSpacing: request.nativeNumberSpacing,
                nativeContextualAlternates: request.nativeContextualAlternates,
                nativeStylisticSets: request.nativeStylisticSets,
                fontFeatureSettings: request.fontFeatureSettings,
            });
            if (element.style.fontFeatureSettings == probe.style.fontFeatureSettings) {
                format.nativeLigatures = request.nativeLigatures;
                format.nativeNumberForm = request.nativeNumberForm;
                format.nativeNumberSpacing = request.nativeNumberSpacing;
                format.nativeContextualAlternates = request.nativeContextualAlternates;
                format.nativeStylisticSets = request.nativeStylisticSets;
                format.fontFeatureSettings = request.fontFeatureSettings;
            }
        }
    },
    apply: (format, element, context) => {
        const settings = getOpenTypeSettings(format);
        const inherited = getOpenTypeSettings(context.implicitFormat);
        element.style.fontFeatureSettings =
            settings || (inherited && inherited != 'normal' ? 'normal' : '');
        element.style.fontVariantLigatures = format.fontVariantLigatures || '';
        element.style.fontVariantNumeric = format.fontVariantNumeric || '';
        element.style.fontVariantAlternates = format.fontVariantAlternates || '';
        element.style.fontVariationSettings = format.fontVariationSettings || '';
        const old = getMetadata<Record<string, unknown>>({
            dataset: { editingInfo: element.getAttribute('data-editing-info') || '' },
        });
        const metadata = old && typeof old == 'object' && !Array.isArray(old) ? old : {};
        if (
            format.nativeLigatures !== undefined ||
            format.nativeNumberForm !== undefined ||
            format.nativeNumberSpacing !== undefined ||
            format.nativeContextualAlternates !== undefined ||
            format.nativeStylisticSets !== undefined ||
            metadata.openType
        ) {
            delete metadata.openType;
            if (
                format.nativeLigatures !== undefined ||
                format.nativeNumberForm !== undefined ||
                format.nativeNumberSpacing !== undefined ||
                format.nativeContextualAlternates !== undefined ||
                format.nativeStylisticSets !== undefined
            ) {
                metadata.openType = {
                    nativeLigatures: format.nativeLigatures,
                    nativeNumberForm: format.nativeNumberForm,
                    nativeNumberSpacing: format.nativeNumberSpacing,
                    nativeContextualAlternates: format.nativeContextualAlternates,
                    nativeStylisticSets: format.nativeStylisticSets,
                    fontFeatureSettings: format.fontFeatureSettings,
                };
            }
            if (Object.keys(metadata).length) {
                element.setAttribute('data-editing-info', JSON.stringify(metadata));
            } else {
                element.removeAttribute('data-editing-info');
            }
        }
    },
};
