import { fontVariantCapsFormatHandler } from '../../../lib/formatHandlers/segment/fontVariantCapsFormatHandler';
import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import type { FontVariantCapsFormat } from 'roosterjs-content-model-types';

describe('fontVariantCapsFormatHandler', () => {
    it('applies and resets caps without resetting ligature or numeric longhands', () => {
        const element = document.createElement('span');
        element.style.fontVariantLigatures = 'no-common-ligatures';
        element.style.fontVariantNumeric = 'tabular-nums';
        element.style.textTransform = 'uppercase';
        for (const value of ['small-caps', 'normal']) {
            fontVariantCapsFormatHandler.apply(
                { fontVariantCaps: value },
                element,
                createModelToDomContext()
            );
            expect(element.style.fontVariantCaps).toBe(value);
            expect(element.style.fontVariantLigatures).toBe('no-common-ligatures');
            expect(element.style.fontVariantNumeric).toBe('tabular-nums');
            expect(element.style.textTransform).toBe('uppercase');
        }
    });

    it('reads caps from a compound shorthand and preserves inherited defaults and resets', () => {
        const element = document.createElement('span');
        const format: FontVariantCapsFormat = {};
        const context = createDomToModelContext();
        element.style.fontVariant = 'small-caps tabular-nums no-common-ligatures';
        fontVariantCapsFormatHandler.parse(format, element, context, {});
        expect(format.fontVariantCaps).toBe('small-caps');
        element.style.cssText = 'font-variant:inherit';
        fontVariantCapsFormatHandler.parse(format, element, context, {});
        expect(format.fontVariantCaps).toBe('small-caps');
        element.style.cssText = 'font-variant:normal';
        fontVariantCapsFormatHandler.parse(format, element, context, {});
        expect(format.fontVariantCaps).toBe('normal');
        element.style.cssText = '';
        fontVariantCapsFormatHandler.parse(format, element, context, {
            fontVariantCaps: 'small-caps',
        });
        expect(format.fontVariantCaps).toBe('small-caps');
    });
});
