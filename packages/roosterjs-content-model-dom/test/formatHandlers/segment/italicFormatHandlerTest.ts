import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { DomToModelContext, ItalicFormat, ModelToDomContext } from 'roosterjs-content-model-types';
import { italicFormatHandler } from '../../../lib/formatHandlers/segment/italicFormatHandler';

describe('italicFormatHandler.parse', () => {
    let div: HTMLElement;
    let context: DomToModelContext;
    let format: ItalicFormat;

    beforeEach(() => {
        div = document.createElement('div');
        context = createDomToModelContext();
        format = {};
    });

    it('No italic', () => {
        italicFormatHandler.parse(format, div, context, {});

        expect(format.italic).toBeUndefined();
    });

    it('Italic from element', () => {
        ['italic', 'oblique'].forEach(value => {
            div.style.fontStyle = value;
            italicFormatHandler.parse(format, div, context, {});

            expect(format.italic).toBeTrue();
        });
    });

    it('No italic from element', () => {
        ['initial', 'normal'].forEach(value => {
            div.style.fontStyle = value;
            italicFormatHandler.parse(format, div, context, {});

            expect(format.italic).toBeFalse();
        });
    });

    it('Italic from default style', () => {
        ['italic', 'oblique'].forEach(value => {
            italicFormatHandler.parse(format, div, context, { fontStyle: value });

            expect(format.italic).toBeTrue();
        });
    });

    it('No italic from default style', () => {
        ['initial', 'normal'].forEach(value => {
            italicFormatHandler.parse(format, div, context, { fontStyle: value });

            expect(format.italic).toBeFalse();
        });
    });

    it('Italic from element overwrite default style', () => {
        ['italic', 'oblique'].forEach(styleValue => {
            ['initial', 'normal'].forEach(defaultStyleValue => {
                div.style.fontStyle = styleValue;
                italicFormatHandler.parse(format, div, context, { fontStyle: defaultStyleValue });

                expect(format.italic).toBeTrue();
            });
        });
    });

    it('No italic from element overwrite default style', () => {
        ['initial', 'normal'].forEach(styleValue => {
            ['italic', 'oblique'].forEach(defaultStyleValue => {
                div.style.fontStyle = styleValue;
                italicFormatHandler.parse(format, div, context, { fontStyle: defaultStyleValue });

                expect(format.italic).toBeFalse();
            });
        });
    });
});

describe('italicFormatHandler.apply', () => {
    let div: HTMLElement;
    let format: ItalicFormat;
    let context: ModelToDomContext;

    beforeEach(() => {
        div = document.createElement('div');
        format = {};
        context = createModelToDomContext();
    });

    it('no italic', () => {
        italicFormatHandler.apply(format, div, context);

        expect(div.outerHTML).toEqual('<div></div>');
    });

    it('Italic is false', () => {
        format.italic = false;

        italicFormatHandler.apply(format, div, context);

        expect(div.outerHTML).toEqual('<div></div>');
    });

    it('Has italic', () => {
        format.italic = true;

        italicFormatHandler.apply(format, div, context);

        expect(div.outerHTML).toEqual('<div style="font-style: italic;"></div>');
    });

    it('Has italic with text', () => {
        format.italic = true;
        div.innerHTML = 'test';

        italicFormatHandler.apply(format, div, context);

        expect(div.outerHTML).toEqual('<div style="font-style: italic;">test</div>');
    });

    it('Set italic on block elements so their markers and future children inherit it', () => {
        format.italic = true;

        ['li', 'p', 'h2', 'span'].forEach(tag => {
            const element = document.createElement(tag);
            if (tag == 'span') {
                element.style.display = 'block';
            }

            italicFormatHandler.apply(format, element, context);
            element.appendChild(document.createTextNode('test'));

            expect(element.style.fontStyle).withContext(tag).toBe('italic');
            expect(element.innerHTML).withContext(tag).toBe('test');
        });
    });

    it('Wrap inline content in italic, including blocks styled as inline', () => {
        format.italic = true;

        ['span', 'div'].forEach(tag => {
            const element = document.createElement(tag);
            if (tag == 'div') {
                element.style.display = 'inline';
            }
            element.textContent = 'test';

            italicFormatHandler.apply(format, element, context);

            expect(element.innerHTML).withContext(tag).toBe('<i>test</i>');
            expect(element.style.fontStyle).withContext(tag).toBe('');
        });
    });

    it('Turn off italic on a block element inside italic', () => {
        const li = document.createElement('li');

        format.italic = false;
        context.implicitFormat.italic = true;

        italicFormatHandler.apply(format, li, context);

        expect(li.outerHTML).toBe('<li style="font-style: normal;"></li>');
    });

    it('Leave a block element alone when it is already inside italic', () => {
        const li = document.createElement('li');

        format.italic = true;
        context.implicitFormat.italic = true;

        italicFormatHandler.apply(format, li, context);

        expect(li.outerHTML).toBe('<li></li>');
    });
});
