import {
    ContentModelDocument,
    ContentModelImageFormat,
    ImageTextWrap,
} from 'roosterjs-content-model-types';
import { segmentTestCommon } from '../segment/segmentTestCommon';
import { setImageTextWrap } from '../../../lib/publicApi/image/setImageTextWrap';
import {
    addSegment,
    createContentModelDocument,
    createImage,
    createParagraph,
    createText,
} from 'roosterjs-content-model-dom';

describe('setImageTextWrap', () => {
    function runTest(
        model: ContentModelDocument,
        textWrap: ImageTextWrap,
        result: ContentModelDocument,
        calledTimes: number
    ) {
        segmentTestCommon(
            'setImageTextWrap',
            editor => setImageTextWrap(editor, textWrap),
            model,
            result,
            calledTimes
        );
    }

    function createDocWithSelectedImage(format?: ContentModelImageFormat) {
        const doc = createContentModelDocument();
        const img = createImage('test', format);

        img.isSelected = true;
        addSegment(doc, img);

        return doc;
    }

    function createExpectedDoc(format: ContentModelImageFormat): ContentModelDocument {
        return {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {},
                    isImplicit: true,
                    segments: [
                        {
                            segmentType: 'Image',
                            src: 'test',
                            isSelected: true,
                            dataset: {},
                            format,
                        },
                    ],
                },
            ],
        };
    }

    it('Empty doc', () => {
        runTest(
            createContentModelDocument(),
            'squareLeft',
            {
                blockGroupType: 'Document',
                blocks: [],
            },
            0
        );
    });

    it('Doc without selection', () => {
        const doc = createContentModelDocument();
        const img = createImage('test');

        addSegment(doc, img);

        runTest(
            doc,
            'squareLeft',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        isImplicit: true,
                        segments: [
                            {
                                segmentType: 'Image',
                                src: 'test',
                                dataset: {},
                                format: {},
                            },
                        ],
                    },
                ],
            },
            0
        );
    });

    it('Doc with selection, but no image', () => {
        const doc = createContentModelDocument();
        const text = createText('test');

        text.isSelected = true;
        addSegment(doc, text);

        runTest(
            doc,
            'squareLeft',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        isImplicit: true,
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            1
        );
    });

    it('Inline', () => {
        runTest(
            createDocWithSelectedImage({ display: 'block', float: 'left' }),
            'inline',
            createExpectedDoc({ display: 'inline' }),
            1
        );
    });

    it('Square left', () => {
        runTest(
            createDocWithSelectedImage(),
            'squareLeft',
            createExpectedDoc({ display: 'inline', float: 'left' }),
            1
        );
    });

    it('Square left from top and bottom', () => {
        runTest(
            createDocWithSelectedImage({ display: 'block' }),
            'squareLeft',
            createExpectedDoc({ display: 'inline', float: 'left' }),
            1
        );
    });

    it('Square right', () => {
        runTest(
            createDocWithSelectedImage(),
            'squareRight',
            createExpectedDoc({ display: 'inline', float: 'right' }),
            1
        );
    });

    it('Square right from top and bottom', () => {
        runTest(
            createDocWithSelectedImage({ display: 'block' }),
            'squareRight',
            createExpectedDoc({ display: 'inline', float: 'right' }),
            1
        );
    });

    const floats: ('left' | 'right')[] = ['left', 'right'];

    floats.forEach(float => {
        it(`Square ${float} to the opposite side`, () => {
            runTest(
                createDocWithSelectedImage({ display: 'inline', float }),
                float == 'left' ? 'squareRight' : 'squareLeft',
                createExpectedDoc({ display: 'inline', float: float == 'left' ? 'right' : 'left' }),
                1
            );
        });

        it(`Inline from square ${float}`, () => {
            runTest(
                createDocWithSelectedImage({ display: 'inline', float }),
                'inline',
                createExpectedDoc({ display: 'inline' }),
                1
            );
        });

        it(`Top and bottom from square ${float}`, () => {
            runTest(
                createDocWithSelectedImage({ display: 'inline', float }),
                'topAndBottom',
                createExpectedDoc({ display: 'block' }),
                1
            );
        });
    });

    it('Top and bottom', () => {
        runTest(
            createDocWithSelectedImage({ display: 'inline', float: 'left' }),
            'topAndBottom',
            createExpectedDoc({ display: 'block' }),
            1
        );
    });

    const directions: ('rtl' | 'ltr' | undefined)[] = ['rtl', 'ltr', undefined];
    const textWraps: ImageTextWrap[] = ['inline', 'squareLeft', 'squareRight', 'topAndBottom'];

    directions.forEach(direction => {
        textWraps.forEach(textWrap => {
            [0, 1, 2].forEach(index => {
                it(`${textWrap}, direction ${direction}, image at index ${index}`, () => {
                    const doc = createContentModelDocument();
                    const paragraph = createParagraph(false, direction ? { direction } : {});
                    const image = createImage('test');
                    const firstText = createText('first', { fontWeight: 'bold' });
                    const secondText = createText('second', { fontFamily: 'italic' });
                    const expectedImage = createImage(
                        'test',
                        textWrap == 'squareLeft' || textWrap == 'squareRight'
                            ? {
                                  display: 'inline',
                                  float: textWrap == 'squareLeft' ? 'left' : 'right',
                              }
                            : { display: textWrap == 'inline' ? 'inline' : 'block' }
                    );
                    const expectedParagraph = createParagraph(
                        false,
                        direction ? { direction } : {}
                    );

                    image.isSelected = true;
                    expectedImage.isSelected = true;
                    paragraph.segments.push(firstText, secondText);
                    paragraph.segments.splice(index, 0, image);
                    doc.blocks.push(paragraph);
                    expectedParagraph.segments.push(
                        createText('first', { fontWeight: 'bold' }),
                        createText('second', { fontStyle: 'italic' })
                    );
                    expectedParagraph.segments.splice(index, 0, expectedImage);

                    runTest(
                        doc,
                        textWrap,
                        { blockGroupType: 'Document', blocks: [expectedParagraph] },
                        1
                    );
                });
            });
        });
    });
});
