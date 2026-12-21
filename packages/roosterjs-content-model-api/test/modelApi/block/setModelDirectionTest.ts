import * as splitSelectedParagraphByBrModule from '../../../lib/modelApi/block/splitSelectedParagraphByBr';
import { ContentModelDocument, ContentModelListItem } from 'roosterjs-content-model-types';
import {
    createFormatContainer,
    createListItem,
    createListLevel,
    createParagraph,
    createSelectionMarker,
    createText,
} from 'roosterjs-content-model-dom';
import { setModelDirection } from '../../../lib/modelApi/block/setModelDirection';

describe('setModelDirection', () => {
    const width = '3px';
    const style = 'double';
    const color = '#AABBCC';
    const testBorderString = `${width} ${style} ${color}`;
    const mockedCachedElement = 'CACHE' as any;
    let splitSelectedParagraphByBrSpy: jasmine.Spy;

    function runTest(
        model: ContentModelDocument,
        direction: 'ltr' | 'rtl',
        expectedModel: ContentModelDocument,
        expectedResult: boolean,
        tableTest?: boolean
    ) {
        const result = setModelDirection(model, direction);

        expect(result).toBe(expectedResult);

        if (tableTest && model.blocks[0].blockType == 'Table') {
            model.blocks[0].dataset = {};
        }
        expect(model).toEqual(expectedModel);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(model);
    }

    beforeEach(() => {
        splitSelectedParagraphByBrSpy = spyOn(
            splitSelectedParagraphByBrModule,
            'splitSelectedParagraphByBr'
        );
    });

    function runAutoDirectionTest(
        textSegments: string[],
        currentDirection: 'ltr' | 'rtl' | undefined,
        expectedDirection: 'ltr' | 'rtl'
    ) {
        const paragraph = {
            blockType: 'Paragraph' as const,
            format: currentDirection ? { direction: currentDirection } : {},
            segments: [
                ...textSegments.map(text => ({
                    segmentType: 'Text' as const,
                    text,
                    format: {},
                })),
                {
                    segmentType: 'SelectionMarker' as const,
                    format: {},
                    isSelected: true,
                },
            ],
        };
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [paragraph],
        };

        setModelDirection(model, 'auto');

        expect(model.blocks[0].format.direction).toBe(expectedDirection);

        return { model, paragraph };
    }

    it('uses RTL when the first strong character is RTL', () => {
        runAutoDirectionTest(['א', 'English text'], undefined, 'rtl');
    });

    it('uses LTR when the first strong character is LTR', () => {
        runAutoDirectionTest(['A', 'טקסט בעברית'], 'rtl', 'ltr');
    });

    it('ignores numbers and punctuation before the first strong character', () => {
        runAutoDirectionTest(['123 !? ', 'مرحبا'], undefined, 'rtl');
    });

    it('does not treat LTR supplementary-plane letters as RTL', () => {
        runAutoDirectionTest(['𐠀 עברית'], 'rtl', 'ltr');
    });

    it('does not update the direction when it already matches', () => {
        const { model, paragraph } = runAutoDirectionTest(['עברית', ' English'], 'rtl', 'rtl');
        expect(model.blocks[0]).toBe(paragraph);
    });

    it('uses the first strong character in a list item', () => {
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
                    format: {},
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        format: {},
                        isSelected: false,
                    },
                    levels: [
                        {
                            listType: 'UL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'עברית',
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
            ],
        };

        setModelDirection(model, 'auto');

        const listItem = model.blocks[0];

        expect(listItem.blockType).toBe('BlockGroup');
        if (listItem.blockType === 'BlockGroup' && listItem.blockGroupType === 'ListItem') {
            expect(listItem.levels[0].format.direction).toBe('rtl');
            expect(listItem.blocks[0].format.direction).toBe('rtl');
        }
    });

    describe('automatic list direction', () => {
        function createItem(
            text: string,
            listType: 'OL' | 'UL',
            direction: 'ltr' | 'rtl',
            selected: boolean
        ): ContentModelListItem {
            const paragraph = createParagraph(false, { direction });
            paragraph.segments.push(createText(text));

            if (selected) {
                paragraph.segments.push(createSelectionMarker());
            }

            const item = createListItem([createListLevel(listType, { direction })]);
            item.blocks.push(paragraph);
            return item;
        }

        function expectDirection(items: ContentModelListItem[], direction: 'ltr' | 'rtl') {
            items.forEach(item => {
                expect(item.levels[0].format.direction).toBe(direction);
                expect(item.blocks[0].format.direction).toBe(direction);
            });
        }

        it('keeps adjacent bullet styles in separate automatic direction threads', () => {
            const first = createItem('English', 'UL', 'ltr', false);
            const second = createItem('עברית', 'UL', 'ltr', true);
            const third = createItem('English', 'UL', 'ltr', false);
            const fourth = createItem('English', 'UL', 'ltr', false);
            first.levels[0].format.listStyleType = 'disc';
            second.levels[0].format.listStyleType = 'square';
            third.levels[0].format.listStyleType = 'square';
            fourth.levels[0].format.listStyleType = 'disc';
            const model: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [first, second, third, fourth],
            };

            setModelDirection(model, 'auto');

            expectDirection([first, fourth], 'ltr');
            expectDirection([second, third], 'rtl');
        });

        it('reads the first item text inside format containers', () => {
            const first = createItem('עברית', 'UL', 'rtl', false);
            const second = createItem('English', 'UL', 'rtl', true);
            const quote = createFormatContainer('blockquote');
            quote.blocks.push(...first.blocks);
            first.blocks = [quote];
            const model: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [first, second],
            };

            setModelDirection(model, 'auto');

            expectDirection([first, second], 'rtl');
        });

        it('uses the outer first item when a nested item is selected', () => {
            const first = createItem('English', 'UL', 'ltr', false);
            const second = createItem('English', 'UL', 'ltr', false);
            const nested = createItem('עברית', 'UL', 'ltr', true);
            nested.levels.push(createListLevel('UL', { direction: 'ltr' }));
            const model: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [first, second, nested],
            };

            setModelDirection(model, 'auto');

            expectDirection([first, second, nested], 'ltr');
            expect(nested.levels[1].format.direction).toBe('ltr');
        });

        ['OL', 'UL'].forEach((listType: 'OL' | 'UL') => {
            [
                {
                    firstText: 'English',
                    laterText: '\u05e2\u05d1\u05e8\u05d9\u05ea',
                    direction: 'ltr' as const,
                },
                {
                    firstText: '\u05e2\u05d1\u05e8\u05d9\u05ea',
                    laterText: 'English',
                    direction: 'rtl' as const,
                },
            ].forEach(({ firstText, laterText, direction }) => {
                it(`preserves ${direction} direction in ${listType} lists with opposite-direction later items`, () => {
                    const items = [
                        createItem(firstText, listType, direction, false),
                        createItem(laterText, listType, direction, true),
                        createItem(laterText, listType, direction, true),
                    ];
                    const model: ContentModelDocument = {
                        blockGroupType: 'Document',
                        blocks: items,
                    };

                    setModelDirection(model, 'auto');

                    expectDirection(items, direction);
                });
            });
        });
    });

    it('set direction for paragraph', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {
                            marginLeft: '10px',
                            paddingRight: '20px',
                        },
                        segments: [
                            {
                                segmentType: 'SelectionMarker',
                                format: {},
                                isSelected: true,
                            },
                        ],
                        cachedElement: mockedCachedElement,
                    },
                ],
            },
            'rtl',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Paragraph',
                        format: {
                            direction: 'rtl',
                            marginRight: '10px',
                            paddingLeft: '20px',
                        },
                        segments: [
                            {
                                segmentType: 'SelectionMarker',
                                format: {},
                                isSelected: true,
                            },
                        ],
                    },
                ],
            },
            true
        );
    });

    it('set direction for divider', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Divider',
                        format: {},
                        isSelected: true,
                        tagName: 'hr',
                        cachedElement: mockedCachedElement,
                    },
                ],
            },
            'rtl',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Divider',
                        format: {
                            direction: 'rtl',
                        },
                        isSelected: true,
                        tagName: 'hr',
                    },
                ],
            },
            true
        );
    });

    it('set direction for list item', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'BlockGroup',
                        blockGroupType: 'ListItem',
                        format: {
                            textAlign: 'start',
                            direction: 'ltr',
                        },
                        formatHolder: {
                            segmentType: 'SelectionMarker',
                            format: {},
                            isSelected: false,
                        },
                        levels: [
                            {
                                listType: 'OL',
                                dataset: {},
                                format: {},
                            },
                        ],
                        blocks: [
                            {
                                blockType: 'Paragraph',
                                segments: [],
                                format: {},
                            },
                            {
                                blockType: 'Paragraph',
                                segments: [],
                                format: {},
                            },
                        ],
                        cachedElement: mockedCachedElement,
                    },
                    {
                        blockType: 'BlockGroup',
                        blockGroupType: 'ListItem',
                        format: {},
                        formatHolder: {
                            segmentType: 'SelectionMarker',
                            format: {},
                            isSelected: false,
                        },
                        levels: [
                            {
                                listType: 'OL',
                                dataset: {},
                                format: {},
                            },
                        ],
                        blocks: [
                            {
                                blockType: 'Paragraph',
                                segments: [
                                    {
                                        segmentType: 'SelectionMarker',
                                        format: {},
                                        isSelected: true,
                                    },
                                ],
                                format: {},
                            },
                        ],
                        cachedElement: mockedCachedElement,
                    },
                ],
            },
            'rtl',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'BlockGroup',
                        blockGroupType: 'ListItem',
                        format: {},
                        formatHolder: {
                            segmentType: 'SelectionMarker',
                            format: {},
                            isSelected: false,
                        },
                        levels: [
                            {
                                listType: 'OL',
                                dataset: {},
                                format: {
                                    direction: 'rtl',
                                },
                            },
                        ],
                        blocks: [
                            {
                                blockType: 'Paragraph',
                                segments: [],
                                format: { direction: 'rtl' },
                            },
                            {
                                blockType: 'Paragraph',
                                segments: [],
                                format: { direction: 'rtl' },
                            },
                        ],
                    },
                    {
                        blockType: 'BlockGroup',
                        blockGroupType: 'ListItem',
                        format: {},
                        formatHolder: {
                            segmentType: 'SelectionMarker',
                            format: {},
                            isSelected: false,
                        },
                        levels: [
                            {
                                listType: 'OL',
                                dataset: {},
                                format: {
                                    direction: 'rtl',
                                },
                            },
                        ],
                        blocks: [
                            {
                                blockType: 'Paragraph',
                                segments: [
                                    {
                                        segmentType: 'SelectionMarker',
                                        format: {},
                                        isSelected: true,
                                    },
                                ],
                                format: { direction: 'rtl' },
                            },
                        ],
                    },
                ],
            },
            true
        );
    });

    it('flip direction for table - LTR -> RTL', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Table',
                        rows: [
                            {
                                height: 0,
                                format: {},
                                cells: [
                                    {
                                        blockGroupType: 'TableCell',
                                        blocks: [],
                                        format: {
                                            borderRight: testBorderString,
                                        },
                                        spanLeft: false,
                                        spanAbove: false,
                                        isHeader: false,
                                        dataset: {
                                            editingInfo: '{"borderOverride":true}',
                                        },
                                        isSelected: true,
                                        cachedElement: mockedCachedElement,
                                    },
                                    {
                                        blockGroupType: 'TableCell',
                                        blocks: [],
                                        format: {
                                            borderLeft: testBorderString,
                                        },
                                        spanLeft: false,
                                        spanAbove: false,
                                        isHeader: false,
                                        dataset: {
                                            editingInfo: '{"borderOverride":true}',
                                        },
                                        isSelected: true,
                                        cachedElement: mockedCachedElement,
                                    },
                                ],
                                cachedElement: mockedCachedElement,
                            },
                        ],
                        format: {},
                        widths: [],
                        dataset: {},
                        cachedElement: mockedCachedElement,
                    },
                ],
                format: {},
            },
            'rtl',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Table',
                        rows: [
                            {
                                height: 0,
                                format: {},
                                cells: [
                                    {
                                        blockGroupType: 'TableCell',
                                        blocks: [],
                                        format: {
                                            borderLeft: testBorderString,
                                        },
                                        spanLeft: false,
                                        spanAbove: false,
                                        isHeader: false,
                                        dataset: {
                                            editingInfo: '{"borderOverride":true}',
                                        },
                                        isSelected: true,
                                    },
                                    {
                                        blockGroupType: 'TableCell',
                                        blocks: [],
                                        format: {
                                            borderRight: testBorderString,
                                        },
                                        spanLeft: false,
                                        spanAbove: false,
                                        isHeader: false,
                                        dataset: {
                                            editingInfo: '{"borderOverride":true}',
                                        },
                                        isSelected: true,
                                    },
                                ],
                            },
                        ],
                        format: {
                            direction: 'rtl',
                        },
                        widths: [],
                        dataset: {},
                    },
                ],
                format: {},
            },
            true,
            true
        );
    });

    it('flip direction for table - RTL -> LTR', () => {
        runTest(
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Table',
                        rows: [
                            {
                                height: 0,
                                format: {},
                                cells: [
                                    {
                                        blockGroupType: 'TableCell',
                                        blocks: [],
                                        format: {
                                            borderRight: testBorderString,
                                        },
                                        spanLeft: false,
                                        spanAbove: false,
                                        isHeader: false,
                                        dataset: {
                                            editingInfo: '{"borderOverride":true}',
                                        },
                                        isSelected: true,
                                        cachedElement: mockedCachedElement,
                                    },
                                    {
                                        blockGroupType: 'TableCell',
                                        blocks: [],
                                        format: {
                                            borderLeft: testBorderString,
                                        },
                                        spanLeft: false,
                                        spanAbove: false,
                                        isHeader: false,
                                        dataset: {
                                            editingInfo: '{"borderOverride":true}',
                                        },
                                        isSelected: true,
                                        cachedElement: mockedCachedElement,
                                    },
                                ],
                                cachedElement: mockedCachedElement,
                            },
                        ],
                        format: {
                            direction: 'rtl',
                        },
                        widths: [],
                        dataset: {},
                        cachedElement: mockedCachedElement,
                    },
                ],
                format: {},
            },
            'ltr',
            {
                blockGroupType: 'Document',
                blocks: [
                    {
                        blockType: 'Table',
                        rows: [
                            {
                                height: 0,
                                format: {},
                                cells: [
                                    {
                                        blockGroupType: 'TableCell',
                                        blocks: [],
                                        format: {
                                            borderLeft: testBorderString,
                                        },
                                        spanLeft: false,
                                        spanAbove: false,
                                        isHeader: false,
                                        dataset: {
                                            editingInfo: '{"borderOverride":true}',
                                        },
                                        isSelected: true,
                                    },
                                    {
                                        blockGroupType: 'TableCell',
                                        blocks: [],
                                        format: {
                                            borderRight: testBorderString,
                                        },
                                        spanLeft: false,
                                        spanAbove: false,
                                        isHeader: false,
                                        dataset: {
                                            editingInfo: '{"borderOverride":true}',
                                        },
                                        isSelected: true,
                                    },
                                ],
                            },
                        ],
                        format: {
                            direction: 'ltr',
                        },
                        widths: [],
                        dataset: {},
                    },
                ],
                format: {},
            },
            true,
            true
        );
    });
});
