import { ContentModelDocument, ListMetadataFormat } from 'roosterjs-content-model-types';
import { setModelListStyle } from '../../../lib/modelApi/list/setModelListStyle';
import {
    createContentModelDocument,
    createListItem,
    createListLevel,
    createParagraph,
    createSelectionMarker,
    createText,
} from 'roosterjs-content-model-dom';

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

    describe('custom marker', () => {
        function runMarkerTest(
            listType: 'OL' | 'UL',
            metadata: ListMetadataFormat,
            style: ListMetadataFormat,
            expectedMetadata: ListMetadataFormat
        ) {
            const model = createContentModelDocument();
            const listItem = createListItem([
                createListLevel(listType, {}, { editingInfo: JSON.stringify(metadata) }),
            ]);
            const paragraph = createParagraph();

            paragraph.segments.push(createText('test'), createSelectionMarker());
            listItem.blocks.push(paragraph);
            model.blocks.push(listItem);

            const result = setModelListStyle(model, style);

            expect(result).toBe(true);
            expect(JSON.parse(listItem.levels[0].dataset.editingInfo)).toEqual(expectedMetadata);
        }

        it('custom marker overrides a preset style', () => {
            runMarkerTest(
                'UL',
                { unorderedStyleType: 3, applyListStyleFromLevel: false },
                { applyListStyleFromLevel: false, customMarkerStyle: '★' },
                { unorderedStyleType: 3, applyListStyleFromLevel: false, customMarkerStyle: '★' }
            );
        });

        it('preset style clears the custom marker', () => {
            runMarkerTest(
                'OL',
                { applyListStyleFromLevel: false, customMarkerStyle: '★' },
                { orderedStyleType: 5, applyListStyleFromLevel: false },
                { orderedStyleType: 5, applyListStyleFromLevel: false }
            );
        });

        it('style from level clears the custom marker', () => {
            runMarkerTest(
                'UL',
                { applyListStyleFromLevel: false, customMarkerStyle: '★' },
                { applyListStyleFromLevel: true },
                { applyListStyleFromLevel: true }
            );
        });

        it('empty custom marker falls back to the stored preset style', () => {
            runMarkerTest(
                'OL',
                { orderedStyleType: 5, applyListStyleFromLevel: false, customMarkerStyle: '★' },
                { applyListStyleFromLevel: false, customMarkerStyle: '' },
                { orderedStyleType: 5, applyListStyleFromLevel: false }
            );
        });

        it('empty custom marker falls back to the style from level when there is no preset style', () => {
            runMarkerTest(
                'UL',
                { orderedStyleType: 5, applyListStyleFromLevel: false, customMarkerStyle: '★' },
                { applyListStyleFromLevel: false, customMarkerStyle: '' },
                { orderedStyleType: 5, applyListStyleFromLevel: true }
            );
        });
    });
});
