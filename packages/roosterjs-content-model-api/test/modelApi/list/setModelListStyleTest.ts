import { ContentModelDocument, ListMetadataFormat } from 'roosterjs-content-model-types';
import { setModelListStyle } from '../../../lib/modelApi/list/setModelListStyle';

describe('setModelListStyle', () => {
    const mockedCachedElement = 'CACHE' as any;

    function runTest(model: ContentModelDocument, style: ListMetadataFormat, expected: boolean) {
        // Act
        const actual = setModelListStyle(model, style);

        // Assert
        expect(actual).toBe(expected);
    }

    it('set start number to 1', () => {
        // Arrange
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'test',
                                    format: {},
                                },
                            ],
                            format: {},
                            cachedElement: mockedCachedElement,
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            format: {
                                listStyleType: 'decimal',
                            },
                            dataset: {
                                editingInfo: '{"orderedStyleType":1}',
                            },
                            cachedElement: mockedCachedElement,
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
                    cachedElement: mockedCachedElement,
                },
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'test',
                                    format: {},
                                },
                                {
                                    segmentType: 'SelectionMarker',
                                    isSelected: true,
                                    format: {},
                                },
                            ],
                            format: {},
                            cachedElement: mockedCachedElement,
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            format: {
                                listStyleType: 'decimal',
                            },
                            dataset: {
                                editingInfo: '{"orderedStyleType":1}',
                            },
                            cachedElement: mockedCachedElement,
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
                    cachedElement: mockedCachedElement,
                },
            ],
            format: {},
        };

        runTest(
            model,
            {
                unorderedStyleType: 2,
            },
            true
        );
    });

    it('no list', () => {
        // Arrange
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {},
                        },
                        {
                            segmentType: 'SelectionMarker',
                            isSelected: true,
                            format: {},
                        },
                    ],
                    format: {},
                },
            ],
            format: {},
        };

        runTest(
            model,
            {
                unorderedStyleType: 2,
            },
            false
        );
    });

    function createSingleBulletListModel(editingInfo: string): ContentModelDocument {
        return {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'test',
                                    format: {},
                                },
                                {
                                    segmentType: 'SelectionMarker',
                                    isSelected: true,
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    levels: [
                        {
                            listType: 'UL',
                            format: {},
                            dataset: {
                                editingInfo,
                            },
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
                },
            ],
            format: {},
        };
    }

    function getLevelEditingInfo(model: ContentModelDocument): string | undefined {
        const block = model.blocks[0];

        return block.blockType == 'BlockGroup' && block.blockGroupType == 'ListItem'
            ? block.levels[0].dataset.editingInfo
            : undefined;
    }

    it('set custom bullet clears unorderedStyleType', () => {
        const model = createSingleBulletListModel(
            '{"unorderedStyleType":3,"applyListStyleFromLevel":true}'
        );

        runTest(model, { customBullet: '★' }, true);

        expect(getLevelEditingInfo(model)).toBe(
            '{"applyListStyleFromLevel":true,"customBullet":"★"}'
        );
    });

    it('set unorderedStyleType clears custom bullet', () => {
        const model = createSingleBulletListModel('{"customBullet":"★"}');

        runTest(model, { unorderedStyleType: 3 }, true);

        expect(getLevelEditingInfo(model)).toBe('{"unorderedStyleType":3}');
    });

    it('set orderedStyleType keeps custom bullet', () => {
        const model = createSingleBulletListModel('{"customBullet":"★"}');

        runTest(model, { orderedStyleType: 2 }, true);

        expect(getLevelEditingInfo(model)).toBe('{"customBullet":"★","orderedStyleType":2}');
    });
});
