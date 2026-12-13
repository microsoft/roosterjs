import * as createDomToModelContext from 'roosterjs-content-model-dom/lib/domToModel/context/createDomToModelContext';
import * as createPasteEntityProcessor from '../../../lib/override/pasteEntityProcessor';
import * as createPasteGeneralProcessor from '../../../lib/override/pasteGeneralProcessor';
import { createDefaultDomToModelContext } from '../../testUtils';
import { createDomToModelContextForSanitizing } from '../../../lib/command/createModelFromHtml/createDomToModelContextForSanitizing';
import { pasteBlockEntityParser } from '../../../lib/override/pasteCopyBlockEntityParser';
import { pasteTextProcessor } from '../../../lib/override/pasteTextProcessor';
import { pasteWhiteSpaceFormatParser } from '../../../lib/override/pasteWhiteSpaceFormatParser';

describe('createDomToModelContextForSanitizing', () => {
    const mockedPasteGeneralProcessor = 'GENERALPROCESSOR' as any;
    const mockedPasteEntityProcessor = 'ENTITYPROCESSOR' as any;
    const mockedResult = {} as any;
    const defaultOptions = {
        ...createDefaultDomToModelContext(),
        processorOverride: { child: jasmine.any(Function) },
        formatParserOverride: Object.assign(
            {},
            createDefaultDomToModelContext().formatParserOverride,
            {
                fragmentation: jasmine.any(Function),
                size: jasmine.any(Function),
                float: jasmine.any(Function),
                borderBox: jasmine.any(Function),
                display: jasmine.any(Function),
                padding: jasmine.any(Function),
                border: jasmine.any(Function),
                htmlAlign: jasmine.any(Function),
                textAlign: jasmine.any(Function),
                sectionColumns: jasmine.any(Function),
            }
        ),
    };
    let createDomToModelContextSpy: jasmine.Spy;

    let createPasteGeneralProcessorSpy: jasmine.Spy;
    let createPasteEntityProcessorSpy: jasmine.Spy;

    beforeEach(() => {
        createPasteGeneralProcessorSpy = spyOn(
            createPasteGeneralProcessor,
            'createPasteGeneralProcessor'
        ).and.returnValue(mockedPasteGeneralProcessor);
        createPasteEntityProcessorSpy = spyOn(
            createPasteEntityProcessor,
            'createPasteEntityProcessor'
        ).and.returnValue(mockedPasteEntityProcessor);

        createDomToModelContextSpy = spyOn(
            createDomToModelContext,
            'createDomToModelContext'
        ).and.returnValue(mockedResult);
    });

    for (const transformed of ['inherit', 'INHERIT', ' inherit ', 'UNSET', ' unset ']) {
        it(
            'normalizes transformed source inheritance before policy reapplication: ' + transformed,
            () => {
                createDomToModelContextSpy.and.callThrough();
                const context = createDomToModelContextForSanitizing(
                    document,
                    undefined,
                    undefined,
                    {
                        styleSanitizers: {
                            hyphens: (value, tag) => (tag == 'p' ? transformed : value),
                        },
                    }
                );
                const element = document.createElement('p');
                element.style.hyphens = 'none';
                const format = { hyphens: 'manual' as const };

                context.formatParsers.segment.forEach(parser =>
                    parser?.(format, element, context, {})
                );

                expect(format.hyphens).toBe('manual');
            }
        );
    }

    it('no options', () => {
        const context = createDomToModelContextForSanitizing(document);

        expect(context).toBe(mockedResult);
        expect(createDomToModelContextSpy).toHaveBeenCalledWith(
            {
                defaultFormat: undefined,
                rootFontSize: 16,
                experimentalFeatures: [],
                editorViewWidth: undefined,
            },
            undefined,
            {
                processorOverride: {
                    br: jasmine.any(Function),
                    hr: jasmine.any(Function),
                    table: jasmine.any(Function),
                    '#text': pasteTextProcessor,
                    entity: mockedPasteEntityProcessor,
                    '*': mockedPasteGeneralProcessor,
                },
                formatParserOverride: {
                    role: jasmine.any(Function),
                    aria: jasmine.any(Function),
                    display: jasmine.any(Function),
                    hidden: jasmine.any(Function),
                    link: jasmine.any(Function),
                    linkTitle: jasmine.any(Function),
                    whiteSpace: pasteWhiteSpaceFormatParser,
                    tableRowHeight: jasmine.any(Function),
                    textTransform: jasmine.any(Function),
                    fontVariantCaps: jasmine.any(Function),
                    textOffset: jasmine.any(Function),
                    textFrame: jasmine.any(Function),
                    textAlign: jasmine.any(Function),
                    wordBreak: jasmine.any(Function),
                    overflowWrap: jasmine.any(Function),
                    writingMode: jasmine.any(Function),
                    rubyAlign: jasmine.any(Function),
                    openType: jasmine.any(Function),
                    kerning: jasmine.any(Function),
                    textAutospace: jasmine.any(Function),
                    lineBreak: jasmine.any(Function),
                    hyphens: jasmine.any(Function),
                    spellCheck: jasmine.any(Function),
                    language: jasmine.any(Function),
                },
                additionalFormatParsers: {
                    container: [jasmine.any(Function)],
                    entity: [pasteBlockEntityParser],
                },
            },
            defaultOptions
        );
        expect(createPasteGeneralProcessorSpy).toHaveBeenCalledWith(
            defaultOptions,
            jasmine.any(Function)
        );
        expect(createPasteEntityProcessorSpy).toHaveBeenCalledWith(defaultOptions);
    });

    it('with options', () => {
        const mockedDefaultFormat = 'FORMAT' as any;
        const mockedOption = 'OPTION' as any;
        const mockedAdditionalOption = { a: 'b' } as any;

        const context = createDomToModelContextForSanitizing(
            document,
            mockedDefaultFormat,
            mockedOption,
            mockedAdditionalOption,
            {
                getClientWidth: () => 500,
            } as any
        );

        const additionalOption = {
            ...defaultOptions,
            ...mockedAdditionalOption,
        };

        expect(context).toBe(mockedResult);
        expect(createDomToModelContextSpy).toHaveBeenCalledWith(
            {
                defaultFormat: mockedDefaultFormat,
                rootFontSize: 16,
                experimentalFeatures: [],
                editorViewWidth: 500,
            },
            mockedOption,
            {
                processorOverride: {
                    br: jasmine.any(Function),
                    hr: jasmine.any(Function),
                    table: jasmine.any(Function),
                    '#text': pasteTextProcessor,
                    entity: mockedPasteEntityProcessor,
                    '*': mockedPasteGeneralProcessor,
                },
                formatParserOverride: {
                    role: jasmine.any(Function),
                    aria: jasmine.any(Function),
                    display: jasmine.any(Function),
                    hidden: jasmine.any(Function),
                    link: jasmine.any(Function),
                    linkTitle: jasmine.any(Function),
                    whiteSpace: pasteWhiteSpaceFormatParser,
                    tableRowHeight: jasmine.any(Function),
                    textTransform: jasmine.any(Function),
                    fontVariantCaps: jasmine.any(Function),
                    textOffset: jasmine.any(Function),
                    textFrame: jasmine.any(Function),
                    textAlign: jasmine.any(Function),
                    wordBreak: jasmine.any(Function),
                    overflowWrap: jasmine.any(Function),
                    writingMode: jasmine.any(Function),
                    rubyAlign: jasmine.any(Function),
                    openType: jasmine.any(Function),
                    kerning: jasmine.any(Function),
                    textAutospace: jasmine.any(Function),
                    lineBreak: jasmine.any(Function),
                    hyphens: jasmine.any(Function),
                    spellCheck: jasmine.any(Function),
                    language: jasmine.any(Function),
                },
                additionalFormatParsers: {
                    container: [jasmine.any(Function)],
                    entity: [pasteBlockEntityParser],
                },
            },
            additionalOption
        );
        expect(createPasteGeneralProcessorSpy).toHaveBeenCalledWith(
            additionalOption,
            jasmine.any(Function)
        );
        expect(createPasteEntityProcessorSpy).toHaveBeenCalledWith(additionalOption);
    });

    it('with experimentalFeatures', () => {
        const mockedExperimentalFeatures = ['feature1', 'feature2'] as any;

        const context = createDomToModelContextForSanitizing(
            document,
            undefined,
            undefined,
            undefined,
            undefined,
            mockedExperimentalFeatures
        );

        expect(context).toBe(mockedResult);
        expect(createDomToModelContextSpy).toHaveBeenCalledWith(
            {
                defaultFormat: undefined,
                rootFontSize: 16,
                experimentalFeatures: mockedExperimentalFeatures,
                editorViewWidth: undefined,
            },
            undefined,
            {
                processorOverride: {
                    br: jasmine.any(Function),
                    hr: jasmine.any(Function),
                    table: jasmine.any(Function),
                    '#text': pasteTextProcessor,
                    entity: mockedPasteEntityProcessor,
                    '*': mockedPasteGeneralProcessor,
                },
                formatParserOverride: {
                    role: jasmine.any(Function),
                    aria: jasmine.any(Function),
                    display: jasmine.any(Function),
                    hidden: jasmine.any(Function),
                    link: jasmine.any(Function),
                    linkTitle: jasmine.any(Function),
                    whiteSpace: pasteWhiteSpaceFormatParser,
                    tableRowHeight: jasmine.any(Function),
                    textTransform: jasmine.any(Function),
                    fontVariantCaps: jasmine.any(Function),
                    textOffset: jasmine.any(Function),
                    textFrame: jasmine.any(Function),
                    textAlign: jasmine.any(Function),
                    wordBreak: jasmine.any(Function),
                    overflowWrap: jasmine.any(Function),
                    writingMode: jasmine.any(Function),
                    rubyAlign: jasmine.any(Function),
                    openType: jasmine.any(Function),
                    kerning: jasmine.any(Function),
                    textAutospace: jasmine.any(Function),
                    lineBreak: jasmine.any(Function),
                    hyphens: jasmine.any(Function),
                    spellCheck: jasmine.any(Function),
                    language: jasmine.any(Function),
                },
                additionalFormatParsers: {
                    container: [jasmine.any(Function)],
                    entity: [pasteBlockEntityParser],
                },
            },
            defaultOptions
        );
        expect(createPasteGeneralProcessorSpy).toHaveBeenCalledWith(
            defaultOptions,
            jasmine.any(Function)
        );
        expect(createPasteEntityProcessorSpy).toHaveBeenCalledWith(defaultOptions);
    });
});
