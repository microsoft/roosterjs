import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { imageVerticalAlignFormatHandler } from '../../../lib/formatHandlers/segment/imageVerticalAlignFormatHandler';
import type { ImageVerticalAlignFormat } from 'roosterjs-content-model-types';

describe('imageVerticalAlignFormatHandler', () => {
    it('retains the native center alias without translating it to CSS middle', () => {
        const image = document.createElement('img');
        image.setAttribute('align', 'CENTER');
        const format: ImageVerticalAlignFormat = {};

        imageVerticalAlignFormatHandler.parse(format, image, createDomToModelContext(), {});
        const result = document.createElement('img');
        imageVerticalAlignFormatHandler.apply(format, result, createModelToDomContext());
        expect(result.getAttribute('align')).toBe('center');
        expect(result.style.verticalAlign).toBe('');
    });

    it('gives edited CSS priority over retained legacy alignment', () => {
        const image = document.createElement('img');
        const format: ImageVerticalAlignFormat = {
            imageAlign: 'middle',
            verticalAlign: 'baseline',
        };

        imageVerticalAlignFormatHandler.apply(format, image, createModelToDomContext());
        expect(image.style.verticalAlign).toBe('baseline');
        expect(image.getAttribute('align')).toBeNull();
    });

    it('ignores invalid and non-image valign attributes without losing the default', () => {
        const image = document.createElement('img');
        const format: ImageVerticalAlignFormat = {};
        image.setAttribute('align', 'invalid');
        image.setAttribute('valign', 'top');
        imageVerticalAlignFormatHandler.parse(format, image, createDomToModelContext(), {});
        expect(format).toEqual({});

        const context = createModelToDomContext();
        context.experimentalFeatures = ['WordLikeStyles'];
        const result = document.createElement('img');
        imageVerticalAlignFormatHandler.apply(format, result, context);
        expect(result.style.verticalAlign).toBe('middle');
    });
});
