import { segmentTestCommon } from './segmentTestCommon';
import { toggleUnderline } from '../../../lib/publicApi/segment/toggleUnderline';
import {
    contentModelToDom,
    createDomToModelContext,
    createModelToDomContext,
    createParagraph,
    createParagraphDecorator,
    createSelectionMarker,
    createText,
    domToContentModel,
} from 'roosterjs-content-model-dom';
import {
    ContentModelDocument,
    IEditor,
    ContentModelFormatter,
    FormatContentModelOptions,
    ContentModelEntity,
    DeletedEntity,
    ContentModelImage,
} from 'roosterjs-content-model-types';

describe('toggleUnderline', () => {
    function runTest(
        model: ContentModelDocument,
        result: ContentModelDocument,
        calledTimes: number
    ) {
        segmentTestCommon('toggleUnderline', toggleUnderline, model, result, calledTimes);
    }

    it('empty content', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [],
            },
            {
                blockGroupType: 'Document',
                blocks: [],
            },
            0
        );
    });

    it('no selection', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                            },
                        ],
                    },
                ],
            },
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                            },
                        ],
                    },
                ],
            },
            0
        );
    });

    it('Collapsed selection', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                            },
                            {
                                segmentType: 'SelectionMarker',
                                format: {},
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                            },
                            {
                                segmentType: 'SelectionMarker',
                                format: { underline: true },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            0
        );
    });

    it('With selection', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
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
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {
                                    underline: true,
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            1
        );
    });

    it('With selection, turn off underline', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: { underline: true },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {
                                    underline: false,
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            1
        );
    });

    it('removes a heading underline only from the selected word', () => {
        const root = document.createElement('div');
        const h2 = document.createElement('h2');
        const text = document.createTextNode('Quarterly planning notes');
        const range = document.createRange();
        const context = createDomToModelContext();

        h2.style.textDecoration = 'underline';
        h2.appendChild(text);
        root.appendChild(h2);
        range.setStart(text, 10);
        range.setEnd(text, 18);
        context.selection = { type: 'range', range, isReverted: false };

        const model = domToContentModel(root, context);
        const expected = createParagraph();

        expected.decorator = createParagraphDecorator('h2', {
            fontSize: '1.5em',
            fontWeight: 'bold',
        });
        expected.segments = [
            createText('Quarterly ', { underline: true }),
            { ...createText('planning', { underline: false }), isSelected: true },
            createText(' notes', { underline: true }),
        ];
        runTest(model, { blockGroupType: 'Document', blocks: [expected] }, 1);

        const selection = contentModelToDom(document, root, model, createModelToDomContext());

        expect(selection?.type == 'range' && selection.range.toString()).toBe('planning');
        expect(root.innerHTML).toBe('<h2><u>Quarterly </u>planning<u> notes</u></h2>');
    });

    it('removes the heading underline from a whole selection including a link', () => {
        const heading = createParagraph();
        const link = { format: { href: '#target', underline: false }, dataset: {} };

        heading.decorator = createParagraphDecorator('h2', { italic: true, underline: true });
        heading.segments = [
            { ...createText('Read '), isSelected: true },
            { ...createText('more', { underline: false }, link), isSelected: true },
        ];

        const expected = createParagraph();

        expected.decorator = createParagraphDecorator('h2', { italic: true });
        expected.segments = [
            { ...createText('Read ', { underline: false }), isSelected: true },
            { ...createText('more', { underline: false }, link), isSelected: true },
        ];
        runTest(
            { blockGroupType: 'Document', blocks: [heading] },
            { blockGroupType: 'Document', blocks: [expected] },
            1
        );
    });

    it('changes only pending underline at the end of a heading', () => {
        function heading(underline?: boolean): ContentModelDocument {
            const paragraph = createParagraph();

            paragraph.decorator = createParagraphDecorator('h2', { underline: true });
            paragraph.segments = [createText('test'), createSelectionMarker({ underline })];

            return { blockGroupType: 'Document', blocks: [paragraph] };
        }

        const model = heading();

        runTest(model, heading(false), 0);
        runTest(model, heading(true), 0);
    });

    it('With mixed selection', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: { underline: true },
                                isSelected: true,
                            },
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
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'testtest',
                                format: {
                                    underline: true,
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            1
        );
    });

    it('With separate selection', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                                isSelected: true,
                            },
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                            },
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
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: { underline: true },
                                isSelected: true,
                            },
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                            },
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: { underline: true },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            1
        );
    });

    it('Turn on underline with link', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {},
                                link: {
                                    format: {},
                                    dataset: {},
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: { underline: true },
                                link: {
                                    format: { underline: true },
                                    dataset: {},
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            1
        );
    });

    it('Turn off underline with link', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {
                                    underline: true,
                                },
                                link: {
                                    format: { underline: true },
                                    dataset: {},
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: { underline: false },
                                link: {
                                    format: { underline: false },
                                    dataset: {},
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            1
        );
    });

    it('Turn off link', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'Test',
                                format: {},
                                isSelected: true,
                                link: {
                                    format: {
                                        href: 'https://microsoft.github.io/roosterjs/index.html',
                                        anchorTitle: 'asd',
                                        underline: true,
                                    },
                                    dataset: {},
                                },
                            },
                        ],
                        format: {},
                    },
                ],
                format: {},
            },
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'Test',
                                format: {
                                    underline: false,
                                },
                                isSelected: true,
                                link: {
                                    format: {
                                        href: 'https://microsoft.github.io/roosterjs/index.html',
                                        anchorTitle: 'asd',
                                        underline: false,
                                    },
                                    dataset: {},
                                },
                            },
                        ],
                        format: {},
                    },
                ],
                format: {},
            },
            1
        );
    });

    it('Turn on underline with trailing space', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'Test    ',
                                format: {},
                                isSelected: true,
                            },
                        ],
                        format: {},
                    },
                ],
                format: {},
            },
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'Test    ',
                                format: {
                                    underline: true,
                                },
                                isSelected: true,
                            },
                        ],
                        format: {},
                    },
                ],
                format: {},
            },
            1
        );
    });

    describe('with announceFormatChange option', () => {
        function runTestWithAnnounceOption(
            testName: string,
            model: ContentModelDocument,
            result: ContentModelDocument,
            expectedAnnounceData: any,
            calledTimes: number
        ) {
            it(testName, () => {
                let formatResult: boolean | undefined;
                let announceData: any;
                const formatContentModel = jasmine
                    .createSpy('formatContentModel')
                    .and.callFake(
                        (callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                            expect(options.apiName).toBe('toggleUnderline');
                            const context = {
                                newEntities: [] as ContentModelEntity[],
                                deletedEntities: [] as DeletedEntity[],
                                newImages: [] as ContentModelImage[],
                            };
                            formatResult = callback(model, context);
                            announceData = (context as any).announceData;
                        }
                    );
                const editor = ({
                    focus: jasmine.createSpy(),
                    getPendingFormat: () => null as any,
                    formatContentModel,
                } as any) as IEditor;

                toggleUnderline(editor, { announceFormatChange: true });

                expect(formatContentModel).toHaveBeenCalledTimes(1);
                expect(formatResult).toBe(calledTimes > 0);
                expect(model).toEqual(result);
                expect(announceData).toEqual(expectedAnnounceData);
            });
        }

        runTestWithAnnounceOption(
            'turn on underline with announce',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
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
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {
                                    underline: true,
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            {
                defaultStrings: 'announceUnderlineOn',
            },
            1
        );

        runTestWithAnnounceOption(
            'turn off underline with announce',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: { underline: true },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [
                            {
                                segmentType: 'Text',
                                text: 'test',
                                format: {
                                    underline: false,
                                },
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            {
                defaultStrings: 'announceUnderlineOff',
            },
            1
        );

        it('no announce when option is false', () => {
            let formatResult: boolean | undefined;
            let announceData: any;
            const model: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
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
            };
            const formatContentModel = jasmine
                .createSpy('formatContentModel')
                .and.callFake(
                    (callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                        expect(options.apiName).toBe('toggleUnderline');
                        const context = {
                            newEntities: [] as ContentModelEntity[],
                            deletedEntities: [] as DeletedEntity[],
                            newImages: [] as ContentModelImage[],
                        };
                        formatResult = callback(model, context);
                        announceData = (context as any).announceData;
                    }
                );
            const editor = ({
                focus: jasmine.createSpy(),
                getPendingFormat: () => null as any,
                formatContentModel,
            } as any) as IEditor;

            toggleUnderline(editor, { announceFormatChange: false });

            expect(formatContentModel).toHaveBeenCalledTimes(1);
            expect(formatResult).toBe(true);
            expect(announceData).toBeUndefined();
        });

        it('no announce when option is not provided', () => {
            let formatResult: boolean | undefined;
            let announceData: any;
            const model: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {},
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
            };
            const formatContentModel = jasmine
                .createSpy('formatContentModel')
                .and.callFake(
                    (callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                        expect(options.apiName).toBe('toggleUnderline');
                        const context = {
                            newEntities: [] as ContentModelEntity[],
                            deletedEntities: [] as DeletedEntity[],
                            newImages: [] as ContentModelImage[],
                        };
                        formatResult = callback(model, context);
                        announceData = (context as any).announceData;
                    }
                );
            const editor = ({
                focus: jasmine.createSpy(),
                getPendingFormat: () => null as any,
                formatContentModel,
            } as any) as IEditor;

            toggleUnderline(editor);

            expect(formatContentModel).toHaveBeenCalledTimes(1);
            expect(formatResult).toBe(true);
            expect(announceData).toBeUndefined();
        });
    });
});
