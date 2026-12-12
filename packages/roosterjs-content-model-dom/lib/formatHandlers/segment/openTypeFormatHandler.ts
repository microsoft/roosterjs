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
            'fontVariationSettings',
        ] as const) {
            const value = element.style[key];
            if (
                key == 'fontVariantLigatures' &&
                value == 'normal' &&
                format[key] === undefined &&
                !/font-variant(?:-ligatures)?\s*:/i.test(element.getAttribute('style') || '')
            ) {
                continue;
            }
            if (value && value != 'inherit' && value != 'unset') {
                format[key] = /^(initial|revert|revert-layer)$/.test(value) ? 'normal' : value;
            }
        }
        // Only editor DOM carries a requested mask. Paste explicitly ignores this
        // metadata and imports presented CSS (or a qualified native source field).
        const info = getMetadata<{ openType?: OpenTypeFormat }>({
            dataset: { editingInfo: element.getAttribute('data-editing-info') || '' },
        });
        const request = info?.openType;
        if (
            request &&
            typeof request.nativeLigatures == 'number' &&
            Number.isInteger(request.nativeLigatures) &&
            request.nativeLigatures >= 0 &&
            request.nativeLigatures <= 15 &&
            (request.fontFeatureSettings === undefined ||
                typeof request.fontFeatureSettings == 'string')
        ) {
            const probe = element.ownerDocument.createElement('span');
            probe.style.fontFeatureSettings = getOpenTypeSettings({
                ...format,
                nativeLigatures: request.nativeLigatures,
                fontFeatureSettings: request.fontFeatureSettings,
            });
            if (element.style.fontFeatureSettings == probe.style.fontFeatureSettings) {
                format.nativeLigatures = request.nativeLigatures;
                format.fontFeatureSettings = request.fontFeatureSettings;
            }
        }
    },
    apply: (format, element) => {
        element.style.fontFeatureSettings = getOpenTypeSettings(format);
        element.style.fontVariantLigatures = format.fontVariantLigatures || '';
        element.style.fontVariantNumeric = format.fontVariantNumeric || '';
        element.style.fontVariationSettings = format.fontVariationSettings || '';
        const old = getMetadata<Record<string, unknown>>({
            dataset: { editingInfo: element.getAttribute('data-editing-info') || '' },
        });
        const metadata = old && typeof old == 'object' && !Array.isArray(old) ? old : {};
        if (format.nativeLigatures !== undefined || metadata.openType) {
            delete metadata.openType;
            if (format.nativeLigatures !== undefined) {
                metadata.openType = {
                    nativeLigatures: format.nativeLigatures,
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
