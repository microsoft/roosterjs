import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { wordBreakFormatHandler } from '../../../lib/formatHandlers/common/wordBreakFormatHandler';
import {
    DomToModelContext,
    ModelToDomContext,
    WordBreakFormat,
} from 'roosterjs-content-model-types';

describe('wordBreakFormatHandler.parse', () => {
    let div: HTMLElement;
    let format: WordBreakFormat;
    let context: DomToModelContext;

    beforeEach(() => {
        div = document.createElement('div');
        format = {};
        context = createDomToModelContext();
    });

    it('No word break', () => {
        wordBreakFormatHandler.parse(format, div, context, {});
        expect(format).toEqual({});
    });

    it('Has word break', () => {
        div.style.wordBreak = 'break-word';
        wordBreakFormatHandler.parse(format, div, context, {});
        expect(format).toEqual({ wordBreak: 'break-word' });
    });

    it('preserves explicit overflow wrapping through conversion', () => {
        div.style.overflowWrap = 'normal';
        wordBreakFormatHandler.parse(format, div, context, {});
        expect(format).toEqual({ overflowWrap: 'normal' });
    });
});

describe('wordBreakFormatHandler.apply', () => {
    let div: HTMLElement;
    let format: WordBreakFormat;
    let context: ModelToDomContext;

    beforeEach(() => {
        div = document.createElement('div');
        format = {};
        context = createModelToDomContext();
    });

    it('No word break', () => {
        wordBreakFormatHandler.apply(format, div, context);
        expect(div.outerHTML).toBe('<div></div>');
    });

    it('Has word-break', () => {
        format.wordBreak = 'break-word';
        wordBreakFormatHandler.apply(format, div, context);
        expect(div.outerHTML).toBe('<div style="word-break: break-word;"></div>');
    });

    it('overrides contenteditable inherited emergency word wrapping', () => {
        format.overflowWrap = 'normal';
        wordBreakFormatHandler.apply(format, div, context);
        expect(div.style.overflowWrap).toBe('normal');
    });
});
