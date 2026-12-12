import * as sanitizeElement from '../../lib/command/createModelFromHtml/sanitizeElement';
import { createContentModelDocument } from 'roosterjs-content-model-dom';
import { DomToModelContext } from 'roosterjs-content-model-types';
import {
    createPasteGeneralProcessor,
    removeDisplayFlex,
} from '../../lib/override/pasteGeneralProcessor';

describe('pasteGeneralProcessor', () => {
    let createSanitizedElementSpy: jasmine.Spy;
    let generalProcessorSpy: jasmine.Spy;
    let spanProcessorSpy: jasmine.Spy;
    let context: DomToModelContext;

    beforeEach(() => {
        createSanitizedElementSpy = spyOn(sanitizeElement, 'createSanitizedElement');
        generalProcessorSpy = jasmine.createSpy('generalProcessor');
        spanProcessorSpy = jasmine.createSpy('spanProcessorSpy');

        context = {
            defaultElementProcessors: {
                '*': generalProcessorSpy,
                span: spanProcessorSpy,
            },
        } as any;
    });

    it('Empty element, DIV', () => {
        const element = document.createElement('div');
        const group = createContentModelDocument();
        const pasteGeneralProcessor = createPasteGeneralProcessor({
            additionalAllowedTags: [],
            additionalDisallowedTags: [],
            styleSanitizers: {},
            attributeSanitizers: {},
        } as any);

        createSanitizedElementSpy.and.returnValue(element);

        pasteGeneralProcessor(group, element, context);

        expect(createSanitizedElementSpy).toHaveBeenCalledTimes(1);
        expect(createSanitizedElementSpy).toHaveBeenCalledWith(
            document,
            'DIV',
            element.attributes,
            {
                position: false,
                display: removeDisplayFlex,
            },
            {},
            [
                'line-break',
                '-webkit-line-break',
                'hyphens',
                'break-before',
                'page-break-before',
                'break-after',
                'page-break-after',
                'break-inside',
                'page-break-inside',
            ]
        );
        expect(generalProcessorSpy).toHaveBeenCalledTimes(1);
        expect(generalProcessorSpy).toHaveBeenCalledWith(group, element, context);
        expect(spanProcessorSpy).toHaveBeenCalledTimes(0);
    });

    it('Empty element with unrecognized tag', () => {
        const element = document.createElement('test');
        const group = createContentModelDocument();
        const pasteGeneralProcessor = createPasteGeneralProcessor({
            additionalAllowedTags: [],
            additionalDisallowedTags: [],
        } as any);

        createSanitizedElementSpy.and.returnValue(element);

        pasteGeneralProcessor(group, element, context);

        expect(createSanitizedElementSpy).toHaveBeenCalledTimes(0);
        expect(generalProcessorSpy).toHaveBeenCalledTimes(0);
        expect(spanProcessorSpy).toHaveBeenCalledTimes(1);
        expect(spanProcessorSpy).toHaveBeenCalledWith(group, element, context);
    });

    it('Empty element with unrecognized in allowed list', () => {
        const element = document.createElement('test');
        const group = createContentModelDocument();
        const pasteGeneralProcessor = createPasteGeneralProcessor({
            additionalAllowedTags: ['test'],
            additionalDisallowedTags: [],
            styleSanitizers: {},
            attributeSanitizers: {},
        } as any);

        createSanitizedElementSpy.and.returnValue(element);

        pasteGeneralProcessor(group, element, context);

        expect(createSanitizedElementSpy).toHaveBeenCalledTimes(1);
        expect(createSanitizedElementSpy).toHaveBeenCalledWith(
            document,
            'TEST',
            element.attributes,
            {
                position: false,
                display: removeDisplayFlex,
            },
            {},
            [
                'line-break',
                '-webkit-line-break',
                'hyphens',
                'break-before',
                'page-break-before',
                'break-after',
                'page-break-after',
                'break-inside',
                'page-break-inside',
            ]
        );
        expect(generalProcessorSpy).toHaveBeenCalledTimes(1);
        expect(generalProcessorSpy).toHaveBeenCalledWith(group, element, context);
        expect(spanProcessorSpy).toHaveBeenCalledTimes(0);
    });

    it('Empty element with unrecognized in disallowed list', () => {
        const element = document.createElement('test');
        const group = createContentModelDocument();
        const pasteGeneralProcessor = createPasteGeneralProcessor({
            additionalAllowedTags: [],
            additionalDisallowedTags: ['test'],
        } as any);

        createSanitizedElementSpy.and.returnValue(element);

        pasteGeneralProcessor(group, element, context);

        expect(createSanitizedElementSpy).toHaveBeenCalledTimes(0);
        expect(generalProcessorSpy).toHaveBeenCalledTimes(0);
        expect(spanProcessorSpy).toHaveBeenCalledTimes(0);
    });

    it('Empty element with sanitizers', () => {
        const element = document.createElement('div');
        const group = createContentModelDocument();
        const pasteGeneralProcessor = createPasteGeneralProcessor({
            additionalAllowedTags: [],
            styleSanitizers: {
                color: true,
            },
            attributeSanitizers: {
                id: true,
            },
        } as any);

        createSanitizedElementSpy.and.returnValue(element);

        pasteGeneralProcessor(group, element, context);

        expect(createSanitizedElementSpy).toHaveBeenCalledTimes(1);
        expect(createSanitizedElementSpy).toHaveBeenCalledWith(
            document,
            'DIV',
            element.attributes,
            {
                position: false,
                display: removeDisplayFlex,
                color: true,
            },
            { id: true },
            [
                'line-break',
                '-webkit-line-break',
                'hyphens',
                'break-before',
                'page-break-before',
                'break-after',
                'page-break-after',
                'break-inside',
                'page-break-inside',
            ]
        );
        expect(generalProcessorSpy).toHaveBeenCalledTimes(1);
        expect(spanProcessorSpy).toHaveBeenCalledTimes(0);
    });

    it('Element with display:flex', () => {
        const element = document.createElement('div');

        element.style.display = 'flex';

        const group = createContentModelDocument();
        const pasteGeneralProcessor = createPasteGeneralProcessor({
            additionalAllowedTags: [],
            additionalDisallowedTags: ['test'],
            styleSanitizers: {},
            attributeSanitizers: {},
        } as any);

        createSanitizedElementSpy.and.callThrough();

        pasteGeneralProcessor(group, element, context);

        expect(createSanitizedElementSpy).toHaveBeenCalledTimes(1);
        expect(createSanitizedElementSpy).toHaveBeenCalledWith(
            document,
            'DIV',
            element.attributes,
            {
                position: false,
                display: removeDisplayFlex,
            },
            {},
            [
                'line-break',
                '-webkit-line-break',
                'hyphens',
                'break-before',
                'page-break-before',
                'break-after',
                'page-break-after',
                'break-inside',
                'page-break-inside',
            ]
        );
        expect(generalProcessorSpy).toHaveBeenCalledTimes(1);
        expect((generalProcessorSpy.calls.argsFor(0)[1] as any).outerHTML).toEqual(
            '<div style=""></div>'
        );
        expect(spanProcessorSpy).toHaveBeenCalledTimes(0);
    });
});
