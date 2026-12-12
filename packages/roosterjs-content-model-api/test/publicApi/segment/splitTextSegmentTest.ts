import { ContentModelParagraph, ContentModelText } from 'roosterjs-content-model-types';
import { splitTextSegment } from '../../../lib/publicApi/segment/splitTextSegment';

describe('splitTextSegment', () => {
    it('keeps literal whitespace ownership on all pieces of an imported run', () => {
        const segment: ContentModelText = {
            text: 'A\u00a0  B',
            format: { underline: true, underlineStyle: 'double' },
            segmentType: 'Text',
            preserveSpaces: true,
        };
        const parent: ContentModelParagraph = {
            segments: [segment],
            blockType: 'Paragraph',
            format: {},
        };
        splitTextSegment(segment, parent, 1, 4);
        expect(
            parent.segments.map(
                item => item.segmentType == 'Text' && [item.text, item.preserveSpaces]
            )
        ).toEqual([
            ['A', true],
            ['\u00a0  ', true],
            ['B', true],
        ]);
        expect(parent.segments.every(item => item.format.underlineStyle == 'double')).toBeTrue();
    });

    function runTest(
        textSegment: ContentModelText,
        parent: ContentModelParagraph,
        start: number,
        end: number,
        expectedResult: ContentModelText
    ) {
        const result = splitTextSegment(textSegment, parent, start, end);
        expect(result).toEqual(expectedResult);
    }

    it('splitTextSegment', () => {
        const textSegment: ContentModelText = {
            text: 'test test',
            format: {},
            segmentType: 'Text',
        };
        const parent: ContentModelParagraph = {
            segments: [textSegment],
            blockType: 'Paragraph',
            format: {},
        };
        runTest(textSegment, parent, 0, 2, {
            text: 'te',
            format: {},
            segmentType: 'Text',
            isSelected: undefined,
        });
    });

    it('splitTextSegment with selection', () => {
        const textSegment: ContentModelText = {
            text: 'test test',
            format: {},
            segmentType: 'Text',
            isSelected: true,
        };
        const parent: ContentModelParagraph = {
            segments: [textSegment],
            blockType: 'Paragraph',
            format: {},
        };
        runTest(textSegment, parent, 0, 2, {
            text: 'te',
            format: {},
            segmentType: 'Text',
            isSelected: true,
        });
    });

    it('splitTextSegment with decorators', () => {
        const textSegment: ContentModelText = {
            text: 'test test',
            format: {},
            segmentType: 'Text',
            isSelected: true,
            link: {
                format: {
                    href: 'test',
                },
                dataset: {},
            },
            code: {
                format: {
                    fontFamily: 'Consolas',
                },
            },
        };
        const parent: ContentModelParagraph = {
            segments: [textSegment],
            blockType: 'Paragraph',
            format: {},
        };
        runTest(textSegment, parent, 0, 2, {
            text: 'te',
            format: {},
            segmentType: 'Text',
            isSelected: true,
            link: {
                format: {
                    href: 'test',
                },
                dataset: {},
            },
            code: {
                format: {
                    fontFamily: 'Consolas',
                },
            },
        });
    });
});
