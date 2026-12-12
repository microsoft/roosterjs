import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { hiddenFormatHandler } from '../../../lib/formatHandlers/segment/hiddenFormatHandler';
import type { HiddenFormat } from 'roosterjs-content-model-types';

describe('hiddenFormatHandler', () => {
    it('does not use Word-only metadata or arbitrary display values', () => {
        const element = document.createElement('span');
        const format: HiddenFormat = {};
        element.setAttribute('style', 'display:inline-block;mso-hide:all');
        hiddenFormatHandler.parse(format, element, createDomToModelContext(), {});
        expect(format).toEqual({});
    });

    it('keeps an ancestor hidden when an inline descendant has its own display', () => {
        const element = document.createElement('span');
        const format: HiddenFormat = {};
        element.style.display = 'none';
        hiddenFormatHandler.parse(format, element, createDomToModelContext(), {});
        element.style.display = 'inline';
        hiddenFormatHandler.parse(format, element, createDomToModelContext(), {});
        expect(format).toEqual({ isHidden: true });
        const output = document.createElement('span');
        hiddenFormatHandler.apply(format, output, createModelToDomContext());
        expect(output.style.display).toBe('none');
    });
});
