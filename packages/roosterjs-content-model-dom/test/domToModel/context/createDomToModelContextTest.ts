import { defaultFormatParsers } from '../../../lib/formatHandlers/defaultFormatHandlers';
import { defaultProcessorMap } from '../../../lib/domToModel/context/defaultProcessors';
import { EditorContext } from 'roosterjs-content-model-types';
import {
    buildFormatParsers,
    createDomToModelContext,
} from '../../../lib/domToModel/context/createDomToModelContext';

describe('createDomToModelContext', () => {
    it('no param', () => {
        const context = createDomToModelContext();

        expect(context).toEqual({
            isInSelection: false,
            blockFormat: {},
            segmentFormat: {},
            listFormat: {
                threadItemCounts: [],
                levels: [],
            },
            link: {
                format: {},
                dataset: {},
            },
            code: {
                format: {},
            },
            data: {
                format: {},
            },
            blockDecorator: {
                format: {},
                tagName: '',
            },
            elementProcessors: defaultProcessorMap,
            formatParsers: buildFormatParsers(),
            defaultElementProcessors: defaultProcessorMap,
            defaultFormatParsers,
            processNonVisibleElements: false,
        });
    });

    it('with editor context', () => {
        const editorContext: EditorContext = {
            isDarkMode: true,
        };

        const context = createDomToModelContext(editorContext);

        expect(context).toEqual({
            ...editorContext,
            isInSelection: false,
            blockFormat: {},
            segmentFormat: {},
            listFormat: {
                threadItemCounts: [],
                levels: [],
            },
            link: {
                format: {},
                dataset: {},
            },
            code: {
                format: {},
            },
            data: {
                format: {},
            },
            blockDecorator: {
                format: {},
                tagName: '',
            },
            elementProcessors: defaultProcessorMap,
            formatParsers: buildFormatParsers(),
            defaultElementProcessors: defaultProcessorMap,
            defaultFormatParsers,
            processNonVisibleElements: false,
        });
    });

    it('with override', () => {
        const mockedAProcessor = 'a' as any;
        const mockedBoldParser = 'bold' as any;
        const mockedBlockParser = 'block' as any;
        const mockedTextParser1 = 'parser1' as any;
        const mockedTextParser2 = 'parser2' as any;
        const context = createDomToModelContext(
            undefined,
            undefined,
            {
                processorOverride: {
                    a: mockedAProcessor,
                },
                formatParserOverride: {
                    bold: mockedBoldParser,
                },
                additionalFormatParsers: {
                    block: mockedBlockParser,
                    text: [mockedTextParser1],
                },
            },
            {
                additionalFormatParsers: {
                    text: [mockedTextParser2],
                },
                processNonVisibleElements: true,
            }
        );

        const parsers = buildFormatParsers();

        parsers.block.push(mockedBlockParser);
        parsers.elementBasedSegment[3] = mockedBoldParser;
        parsers.segment[parsers.segment.indexOf(defaultFormatParsers.bold)] = mockedBoldParser;
        parsers.segmentOnBlock[
            parsers.segmentOnBlock.indexOf(defaultFormatParsers.bold)
        ] = mockedBoldParser;
        parsers.segmentOnTableCell[
            parsers.segmentOnTableCell.indexOf(defaultFormatParsers.bold)
        ] = mockedBoldParser;
        parsers.text = [mockedTextParser1, mockedTextParser2];

        expect(context).toEqual({
            isInSelection: false,
            blockFormat: {},
            segmentFormat: {},
            listFormat: {
                threadItemCounts: [],
                levels: [],
            },
            link: {
                format: {},
                dataset: {},
            },
            code: {
                format: {},
            },
            data: {
                format: {},
            },
            blockDecorator: {
                format: {},
                tagName: '',
            },
            elementProcessors: {
                ...defaultProcessorMap,
                a: mockedAProcessor,
            } as any,
            formatParsers: parsers,
            defaultElementProcessors: defaultProcessorMap,
            defaultFormatParsers,
            processNonVisibleElements: true,
        });
    });
});
