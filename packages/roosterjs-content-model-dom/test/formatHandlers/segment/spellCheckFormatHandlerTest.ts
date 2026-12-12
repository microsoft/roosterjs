import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { spellCheckFormatHandler } from '../../../lib/formatHandlers/segment/spellCheckFormatHandler';
import type { SpellCheckFormat } from 'roosterjs-content-model-types';

describe('spellCheckFormatHandler', () => {
    it('does not infer host defaults or replace inherited values from missing or invalid attributes', () => {
        const element = document.createElement('span');
        const format: SpellCheckFormat = { spellCheck: false };
        spellCheckFormatHandler.parse(format, element, createDomToModelContext(), {});
        expect(format).toEqual({ spellCheck: false });
        element.setAttribute('spellcheck', 'invalid');
        spellCheckFormatHandler.parse(format, element, createDomToModelContext(), {});
        expect(format).toEqual({ spellCheck: false });
        spellCheckFormatHandler.apply({}, element, createModelToDomContext());
        expect(element.getAttribute('spellcheck')).toBe('invalid');
    });

    it('emits explicit nested resets but omits redundant inherited values', () => {
        const element = document.createElement('span');
        const context = createModelToDomContext();
        context.implicitFormat.spellCheck = false;
        spellCheckFormatHandler.apply({ spellCheck: false }, element, context);
        expect(element.hasAttribute('spellcheck')).toBeFalse();
        spellCheckFormatHandler.apply({ spellCheck: true }, element, context);
        expect(element.getAttribute('spellcheck')).toBe('true');
        const parsed: SpellCheckFormat = { spellCheck: false };
        spellCheckFormatHandler.parse(parsed, element, createDomToModelContext(), {});
        expect(parsed).toEqual({ spellCheck: true });
    });
});
