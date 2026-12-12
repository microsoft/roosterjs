import * as applyTableFormat from '../../../lib/modelApi/editing/applyTableFormat';
import * as normalizeTable from '../../../lib/modelApi/editing/normalizeTable';
import { mergeModel } from '../../../lib/modelApi/editing/mergeModel';
import {
    ContentModelDocument,
    ContentModelImage,
    ContentModelListItem,
    ContentModelParagraph,
    ContentModelSelectionMarker,
    ContentModelTable,
    ContentModelTableCell,
    FormatContentModelContext,
} from 'roosterjs-content-model-types';
import {
    createBr,
    createContentModelDocument,
    createDivider,
    createEntity,
    createFormatContainer,
    createListItem,
    createListLevel,
    createParagraph,
    createSelectionMarker,
    createTable,
    createTableCell,
    createText,
} from 'roosterjs-content-model-dom';

describe('mergeModel', () => {
    it('empty to single selection', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const para = createParagraph();
        const marker = createSelectionMarker();

        para.segments.push(marker);
        majorModel.blocks.push(para);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            format: {},
            segments: [
                {
                    segmentType: 'SelectionMarker',
                    format: {},
                    isSelected: true,
                },
                {
                    segmentType: 'Br',
                    format: {},
                },
            ],
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('para to single selection', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        const para2 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        para2.segments.push(text1, text2);
        sourceModel.blocks.push(para2);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test1',
                    format: {},
                },
                {
                    segmentType: 'Text',
                    text: 'test2',
                    format: {},
                },
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('adds merged content right after a list as the last list item', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const listItem = createListItem([createListLevel('OL')]);
        const listParagraph = createParagraph();
        const paragraphAfterList = createParagraph();
        const marker = createSelectionMarker();
        const sourceParagraph = createParagraph();
        const sourceText = createText('new item');
        const nextListItem = createListItem([createListLevel('OL')]);
        const nextListParagraph = createParagraph();

        listParagraph.segments.push(createText('existing item'));
        listItem.blocks.push(listParagraph);
        paragraphAfterList.segments.push(marker);
        nextListParagraph.segments.push(createText('next item'));
        nextListItem.blocks.push(nextListParagraph);
        majorModel.blocks.push(listItem, paragraphAfterList, nextListItem);
        sourceParagraph.segments.push(sourceText);
        sourceModel.blocks.push(sourceParagraph);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                insertPosition: {
                    marker,
                    paragraph: paragraphAfterList,
                    path: [majorModel],
                },
                mergeParagraphAfterList: true,
            }
        );

        const newListItem = majorModel.blocks[1] as ContentModelListItem;

        expect(newListItem.blockGroupType).toBe('ListItem');
        expect(newListItem.levels).toEqual(listItem.levels);
        expect(newListItem.blocks).toEqual([paragraphAfterList]);
        expect(paragraphAfterList.segments).toEqual([sourceText, marker]);
        expect(majorModel.blocks[2]).toEqual({
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Br',
                    format: {},
                },
            ],
            format: {},
        });
        expect(majorModel.blocks[3]).toBe(nextListItem);
        expect(result?.path).toEqual([newListItem, majorModel]);
    });

    it('keeps merged content outside a list when mergeParagraphAfterList is not enabled', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const listItem = createListItem([createListLevel('OL')]);
        const paragraphAfterList = createParagraph();
        const marker = createSelectionMarker();
        const sourceParagraph = createParagraph();
        const sourceText = createText('new text');

        const listParagraph = createParagraph();

        listParagraph.segments.push(createText('existing item'));
        listItem.blocks.push(listParagraph);
        paragraphAfterList.segments.push(marker);
        majorModel.blocks.push(listItem, paragraphAfterList);
        sourceParagraph.segments.push(sourceText);
        sourceModel.blocks.push(sourceParagraph);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                insertPosition: {
                    marker,
                    paragraph: paragraphAfterList,
                    path: [majorModel],
                },
            }
        );

        expect(majorModel.blocks).toEqual([listItem, paragraphAfterList]);
        expect(paragraphAfterList.segments).toEqual([sourceText, marker]);
        expect(result?.path).toEqual([majorModel]);
    });

    it('keeps merged content outside a list when the line after the list is not empty', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const listItem = createListItem([createListLevel('OL')]);
        const listParagraph = createParagraph();
        const paragraphAfterList = createParagraph();
        const existingText = createText('existing text');
        const marker = createSelectionMarker();
        const sourceParagraph = createParagraph();
        const sourceText = createText('new text');

        listParagraph.segments.push(createText('existing item'));
        listItem.blocks.push(listParagraph);
        paragraphAfterList.segments.push(existingText, marker);
        majorModel.blocks.push(listItem, paragraphAfterList);
        sourceParagraph.segments.push(sourceText);
        sourceModel.blocks.push(sourceParagraph);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                insertPosition: {
                    marker,
                    paragraph: paragraphAfterList,
                    path: [majorModel],
                },
                mergeParagraphAfterList: true,
            }
        );

        expect(majorModel.blocks).toEqual([listItem, paragraphAfterList]);
        expect(paragraphAfterList.segments).toEqual([existingText, sourceText, marker]);
        expect(result?.path).toEqual([majorModel]);
    });

    it('para to para with text selection, with format', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1', { textColor: 'red' });
        const text2 = createText('test2', { textColor: 'green' });

        const para2 = createParagraph();
        const text3 = createText('test3', { textColor: 'blue' });
        const text4 = createText('test4', { textColor: 'yellow' });

        text2.isSelected = true;

        para1.segments.push(text1, text2);
        para2.segments.push(text3, text4);

        majorModel.blocks.push(para1);
        sourceModel.blocks.push(para2);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {
                textColor: 'green',
            },
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test1',
                    format: {
                        textColor: 'red',
                    },
                },
                {
                    segmentType: 'Text',
                    text: 'test3',
                    format: {
                        textColor: 'blue',
                    },
                },
                {
                    segmentType: 'Text',
                    text: 'test4',
                    format: {
                        textColor: 'yellow',
                    },
                },
                marker,
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('text to divider', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1', { textColor: 'red' });
        const text2 = createText('test2', { textColor: 'green' });

        const divider1 = createDivider('div');
        divider1.isSelected = true;

        const para2 = createParagraph();
        const text3 = createText('test3', { textColor: 'blue' });
        const text4 = createText('test4', { textColor: 'yellow' });

        text2.isSelected = true;
        text3.isSelected = true;

        para1.segments.push(text1, text2);
        para2.segments.push(text3, text4);

        majorModel.blocks.push(para1);
        majorModel.blocks.push(divider1);
        majorModel.blocks.push(para2);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newPara2 = createParagraph();
        const newText2 = createText('newText2');

        newPara1.segments.push(newText1);
        newPara2.segments.push(newText2);

        sourceModel.blocks.push(newPara1);
        sourceModel.blocks.push(newPara2);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {
                textColor: 'green',
            },
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'newText2',
                    format: {},
                },
                marker,
                {
                    segmentType: 'Text',
                    text: 'test4',
                    format: {
                        textColor: 'yellow',
                    },
                },
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test1',
                            format: {
                                textColor: 'red',
                            },
                        },
                        {
                            segmentType: 'Text',
                            text: 'newText1',
                            format: {},
                        },
                    ],
                    format: {},
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('text to list', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const list1 = createListItem([createListLevel('OL')]);
        const list2 = createListItem([createListLevel('OL')]);

        const para1 = createParagraph();
        const para2 = createParagraph();
        const text11 = createText('test11');
        const text12 = createText('test12');
        const text21 = createText('test21');
        const text22 = createText('test21');

        para1.segments.push(text11);
        para1.segments.push(text12);
        para2.segments.push(text21);
        para2.segments.push(text22);

        text12.isSelected = true;
        text21.isSelected = true;

        list1.blocks.push(para1);
        list2.blocks.push(para2);

        majorModel.blocks.push(list1);
        majorModel.blocks.push(list2);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newPara2 = createParagraph();
        const newText2 = createText('newText2');
        const newPara3 = createParagraph();
        const newText3 = createText('newText3');

        newPara1.segments.push(newText1);
        newPara2.segments.push(newText2);
        newPara3.segments.push(newText3);

        sourceModel.blocks.push(newPara1);
        sourceModel.blocks.push(newPara2);
        sourceModel.blocks.push(newPara3);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'newText3',
                    format: {},
                },
                marker,
                {
                    segmentType: 'Text',
                    text: 'test21',
                    format: {},
                },
            ],
            format: {},
        };
        const listItem: ContentModelListItem = {
            blockType: 'BlockGroup',
            blockGroupType: 'ListItem',
            blocks: [paragraph],
            levels: [
                {
                    listType: 'OL',
                    format: {},
                    dataset: {},
                },
            ],
            formatHolder: {
                segmentType: 'SelectionMarker',
                isSelected: false,
                format: {},
            },
            format: {},
        };

        expect(majorModel).toEqual({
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
                                    text: 'test11',
                                    format: {},
                                },
                                {
                                    segmentType: 'Text',
                                    text: 'newText1',
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            format: {},
                            dataset: {},
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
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
                                    text: 'newText2',
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            format: {},
                            dataset: {},
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
                },
                listItem,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [listItem, majorModel],
            tableContext: undefined,
        });
    });

    it('list to text', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1');

        para1.segments.push(text1);

        text1.isSelected = true;

        majorModel.blocks.push(para1);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newPara2 = createParagraph();
        const newText2 = createText('newText2');
        const newPara3 = createParagraph();
        const newText3 = createText('newText3');
        const newList1 = createListItem([createListLevel('OL')]);
        const newList2 = createListItem([createListLevel('OL')]);

        newPara1.segments.push(newText1);
        newPara2.segments.push(newText2);
        newPara3.segments.push(newText3);

        newList1.blocks.push(newPara1);
        newList2.blocks.push(newPara2);
        newList2.blocks.push(newPara3);

        sourceModel.blocks.push(newList1);
        sourceModel.blocks.push(newList2);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                marker,
                {
                    segmentType: 'Br',
                    format: {},
                },
            ],
            format: {},
        };

        expect(majorModel).toEqual({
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
                                    text: 'newText1',
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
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
                                    text: 'newText2',
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'newText3',
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('list to list', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text11 = createText('test11');
        const text12 = createText('test12');
        const para2 = createParagraph();
        const text21 = createText('test21');
        const text22 = createText('test22');
        const list1 = createListItem([
            createListLevel(
                'OL',
                {},
                { editingInfo: JSON.stringify({ startNumberOverride: 1, unorderedStyleType: 2 }) }
            ),
        ]);
        const list2 = createListItem([
            createListLevel(
                'OL',
                {},
                { editingInfo: JSON.stringify({ startNumberOverride: 1, unorderedStyleType: 2 }) }
            ),
        ]);

        para1.segments.push(text11);
        para1.segments.push(text12);
        para2.segments.push(text21);
        para2.segments.push(text22);
        list1.blocks.push(para1);
        list2.blocks.push(para2);

        text12.isSelected = true;
        text21.isSelected = true;

        majorModel.blocks.push(list1);
        majorModel.blocks.push(list2);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newPara2 = createParagraph();
        const newText2 = createText('newText2');
        const newList1 = createListItem([
            createListLevel(
                'UL',
                {},
                { editingInfo: JSON.stringify({ startNumberOverride: 3, unorderedStyleType: 4 }) }
            ),
        ]);
        const newList2 = createListItem([
            createListLevel(
                'UL',
                {},
                { editingInfo: JSON.stringify({ startNumberOverride: 3, unorderedStyleType: 4 }) }
            ),
            createListLevel(
                'UL',
                {},
                { editingInfo: JSON.stringify({ startNumberOverride: 5, unorderedStyleType: 6 }) }
            ),
        ]);

        newPara1.segments.push(newText1);
        newPara2.segments.push(newText2);

        newList1.blocks.push(newPara1);
        newList2.blocks.push(newPara2);

        sourceModel.blocks.push(newList1);
        sourceModel.blocks.push(newList2);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });

        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                marker,
                {
                    segmentType: 'Text',
                    text: 'test22',
                    format: {},
                },
            ],
            format: {},
        };
        const listItem: ContentModelListItem = {
            blockType: 'BlockGroup',
            blockGroupType: 'ListItem',
            blocks: [paragraph],
            levels: [
                {
                    listType: 'OL',
                    dataset: {
                        editingInfo: JSON.stringify({
                            startNumberOverride: 1,
                            unorderedStyleType: 2,
                        }),
                    },
                    format: {},
                },
            ],
            formatHolder: {
                segmentType: 'SelectionMarker',
                isSelected: false,
                format: {},
            },
            format: {},
        };

        expect(majorModel).toEqual({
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
                                    text: 'test11',
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {
                                editingInfo: JSON.stringify({
                                    startNumberOverride: 1,
                                    unorderedStyleType: 2,
                                }),
                            },
                            format: {},
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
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
                                    text: 'newText1',
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {
                                editingInfo: JSON.stringify({
                                    startNumberOverride: 1,
                                    unorderedStyleType: 2,
                                }),
                            },
                            format: {},
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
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
                                    text: 'newText2',
                                    format: {},
                                },
                            ],
                            format: {},
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {
                                editingInfo: JSON.stringify({
                                    startNumberOverride: 1,
                                    unorderedStyleType: 2,
                                }),
                            },
                            format: {},
                        },
                        {
                            listType: 'UL',
                            dataset: {
                                editingInfo: JSON.stringify({
                                    startNumberOverride: 5,
                                    unorderedStyleType: 6,
                                }),
                            },
                            format: {},
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
                },
                listItem,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [listItem, majorModel],
            tableContext: undefined,
        });
    });

    it('list to list with table', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const br = createBr();
        const marker = createSelectionMarker();
        const para = createParagraph();

        para.segments.push(marker, br);

        const td = createTableCell();

        td.blocks.push(para);

        const table = createTable(1);
        table.rows[0].cells.push(td);

        const list1 = createListItem([createListLevel('OL')]);

        list1.blocks.push(table);

        majorModel.blocks.push(list1);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newPara2 = createParagraph();
        const newText2 = createText('newText2');
        const newList1 = createListItem([
            createListLevel(
                'UL',
                {},
                { editingInfo: JSON.stringify({ startNumberOverride: 3, unorderedStyleType: 4 }) }
            ),
        ]);
        const newList2 = createListItem([
            createListLevel(
                'UL',
                {},
                { editingInfo: JSON.stringify({ startNumberOverride: 3, unorderedStyleType: 4 }) }
            ),
            createListLevel(
                'UL',
                {},
                { editingInfo: JSON.stringify({ startNumberOverride: 5, unorderedStyleType: 6 }) }
            ),
        ]);

        newPara1.segments.push(newText1);
        newPara2.segments.push(newText2);

        newList1.blocks.push(newPara1);
        newList2.blocks.push(newPara2);

        sourceModel.blocks.push(newList1);
        sourceModel.blocks.push(newList2);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
                    blocks: [table],
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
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
        });
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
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
                                                                    text: 'newText1',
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
                                                                editingInfo:
                                                                    '{"startNumberOverride":3,"unorderedStyleType":4}',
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
                                                {
                                                    blockType: 'BlockGroup',
                                                    blockGroupType: 'ListItem',
                                                    blocks: [
                                                        {
                                                            blockType: 'Paragraph',
                                                            segments: [
                                                                {
                                                                    segmentType: 'Text',
                                                                    text: 'newText2',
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
                                                                editingInfo:
                                                                    '{"startNumberOverride":3,"unorderedStyleType":4}',
                                                            },
                                                        },
                                                        {
                                                            listType: 'UL',
                                                            format: {},
                                                            dataset: {
                                                                editingInfo:
                                                                    '{"startNumberOverride":5,"unorderedStyleType":6}',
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
                                                {
                                                    blockType: 'Paragraph',
                                                    segments: [
                                                        {
                                                            segmentType: 'SelectionMarker',
                                                            isSelected: true,
                                                            format: {},
                                                        },
                                                        { segmentType: 'Br', format: {} },
                                                    ],
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            spanLeft: false,
                                            spanAbove: false,
                                            isHeader: false,
                                            dataset: {},
                                        },
                                    ],
                                },
                            ],
                            format: {},
                            widths: [],
                            dataset: {},
                        },
                    ],
                    levels: [{ listType: 'OL', format: {}, dataset: {} }],
                    formatHolder: { segmentType: 'SelectionMarker', isSelected: false, format: {} },
                    format: {},
                },
            ],
        });

        expect(result).toEqual({
            marker,
            paragraph: {
                blockType: 'Paragraph',
                segments: [
                    {
                        segmentType: 'SelectionMarker',
                        isSelected: true,
                        format: {},
                    },
                    { segmentType: 'Br', format: {} },
                ],
                format: {},
            },
            path: [td, list1, majorModel],
            tableContext: {
                table,
                rowIndex: 0,
                colIndex: 0,
                isWholeTableSelected: false,
            },
        });
    });

    it('table to text', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1');

        para1.segments.push(text1);

        text1.isSelected = true;

        majorModel.blocks.push(para1);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell1 = createTableCell(false, false);
        const newTable1 = createTable(1);

        newPara1.segments.push(newText1);
        newCell1.blocks.push(newPara1);
        newTable1.rows[0].cells.push(newCell1);

        sourceModel.blocks.push(newTable1);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });

        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                marker,
                {
                    segmentType: 'Br',
                    format: {},
                },
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Table',
                    rows: [
                        {
                            format: {},
                            height: 0,
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Text',
                                                    text: 'newText1',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                        },
                                    ],
                                    format: {},
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                            ],
                        },
                    ],
                    format: {},
                    widths: [],
                    dataset: {},
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('table to table, no merge table', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell11 = createTableCell();
        const cell12 = createTableCell();
        const cell21 = createTableCell();
        const cell22 = createTableCell();
        const table1 = createTable(2);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell22.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell11, cell12] },
            { format: {}, height: 0, cells: [cell21, cell22] },
        ];

        majorModel.blocks.push(table1);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell();
        const newCell12 = createTableCell();
        const newCell21 = createTableCell();
        const newCell22 = createTableCell();
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell12.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell11, newCell12] },
            { format: {}, height: 0, cells: [newCell21, newCell22] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });

        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            format: {},
            isSelected: true,
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                marker,
                {
                    segmentType: 'Br',
                    format: {},
                },
            ],
            format: {},
        };
        const tableCell: ContentModelTableCell = {
            blockGroupType: 'TableCell',
            blocks: [
                {
                    blockType: 'Table',
                    format: {},
                    widths: [],
                    dataset: {},
                    rows: [
                        {
                            format: {},
                            height: 0,
                            cells: [newCell11, newCell12],
                        },
                        {
                            format: {},
                            height: 0,
                            cells: [newCell21, newCell22],
                        },
                    ],
                },
                paragraph,
            ],
            format: {},
            spanLeft: false,
            spanAbove: false,
            isHeader: false,
            dataset: {},
        };
        const table: ContentModelTable = {
            blockType: 'Table',
            rows: [
                { format: {}, height: 0, cells: [cell11, cell12] },
                {
                    format: {},
                    height: 0,
                    cells: [cell21, tableCell],
                },
            ],
            format: {},
            widths: [],
            dataset: {},
        };

        expect(normalizeTable.normalizeTable).not.toHaveBeenCalled();
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [table],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [tableCell, majorModel],
            tableContext: {
                table,
                rowIndex: 1,
                colIndex: 1,
                isWholeTableSelected: false,
            },
        });
    });

    it('table to table, merge table 1', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(false, false, false, { backgroundColor: '02' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const cell12 = createTableCell(false, false, false, { backgroundColor: '12' });
        const cell21 = createTableCell(false, false, false, { backgroundColor: '21' });
        const cell22 = createTableCell(false, false, false, { backgroundColor: '22' });
        const cell31 = createTableCell(false, false, false, { backgroundColor: '31' });
        const cell32 = createTableCell(false, false, false, { backgroundColor: '32' });
        const table1 = createTable(4);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell12.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell01, cell02] },
            { format: {}, height: 0, cells: [cell11, cell12] },
            { format: {}, height: 0, cells: [cell21, cell22] },
            { format: {}, height: 0, cells: [cell31, cell32] },
        ];

        majorModel.blocks.push(table1);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell(false, false, false, { backgroundColor: 'n11' });
        const newCell12 = createTableCell(false, false, false, { backgroundColor: 'n12' });
        const newCell21 = createTableCell(false, false, false, { backgroundColor: 'n21' });
        const newCell22 = createTableCell(false, false, false, { backgroundColor: 'n22' });
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell12.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell11, newCell12] },
            { format: {}, height: 0, cells: [newCell21, newCell22] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [marker],
            format: {},
            isImplicit: true,
        };
        const tableCell: ContentModelTableCell = {
            blockGroupType: 'TableCell',
            blocks: [paragraph],
            format: {
                backgroundColor: 'n11',
            },
            spanLeft: false,
            spanAbove: false,
            isHeader: false,
            dataset: {},
        };
        const table: ContentModelTable = {
            blockType: 'Table',
            rows: [
                {
                    format: {},
                    height: 0,
                    cells: [
                        cell01,
                        cell02,
                        {
                            blockGroupType: 'TableCell',
                            blocks: [],
                            format: {
                                backgroundColor: '02',
                            },
                            spanLeft: false,
                            spanAbove: false,
                            isHeader: false,
                            dataset: {},
                        },
                    ],
                },
                {
                    format: {},
                    height: 0,
                    cells: [cell11, tableCell, newCell12],
                },
                { format: {}, height: 0, cells: [cell21, newCell21, newCell22] },
                {
                    format: {},
                    height: 0,
                    cells: [
                        cell31,
                        cell32,
                        {
                            blockGroupType: 'TableCell',
                            blocks: [],
                            format: {
                                backgroundColor: '32',
                            },
                            spanLeft: false,
                            spanAbove: false,
                            isHeader: false,
                            dataset: {},
                        },
                    ],
                },
            ],
            format: {},
            widths: [],
            dataset: {},
        };

        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [table],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [tableCell, majorModel],
            tableContext: {
                table,
                rowIndex: 1,
                colIndex: 1,
                isWholeTableSelected: false,
            },
        });
    });

    it('table to table, merge table 2', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(false, false, false, { backgroundColor: '02' });
        const cell03 = createTableCell(false, false, false, { backgroundColor: '03' });
        const cell04 = createTableCell(false, false, false, { backgroundColor: '04' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const cell12 = createTableCell(false, false, false, { backgroundColor: '12' });
        const cell13 = createTableCell(false, false, false, { backgroundColor: '13' });
        const cell14 = createTableCell(false, false, false, { backgroundColor: '14' });
        const table1 = createTable(2);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell12.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell01, cell02, cell03, cell04] },
            { format: {}, height: 0, cells: [cell11, cell12, cell13, cell14] },
        ];

        majorModel.blocks.push(table1);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell(false, false, false, { backgroundColor: 'n11' });
        const newCell12 = createTableCell(false, false, false, { backgroundColor: 'n12' });
        const newCell21 = createTableCell(false, false, false, { backgroundColor: 'n21' });
        const newCell22 = createTableCell(false, false, false, { backgroundColor: 'n22' });
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell12.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell11, newCell12] },
            { format: {}, height: 0, cells: [newCell21, newCell22] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [marker],
            format: {},
            isImplicit: true,
        };
        const tableCell: ContentModelTableCell = {
            blockGroupType: 'TableCell',
            blocks: [paragraph],
            format: {
                backgroundColor: 'n11',
            },
            spanLeft: false,
            spanAbove: false,
            isHeader: false,
            dataset: {},
        };
        const table: ContentModelTable = {
            blockType: 'Table',
            rows: [
                { format: {}, height: 0, cells: [cell01, cell02, cell03, cell04] },
                {
                    format: {},
                    height: 0,
                    cells: [cell11, tableCell, newCell12, cell14],
                },
                {
                    format: {},
                    height: 0,
                    cells: [
                        {
                            blockGroupType: 'TableCell',
                            blocks: [],
                            format: {
                                backgroundColor: '11',
                            },
                            spanLeft: false,
                            spanAbove: false,
                            isHeader: false,
                            dataset: {},
                        },
                        newCell21,
                        newCell22,
                        {
                            blockGroupType: 'TableCell',
                            blocks: [],
                            format: {
                                backgroundColor: '14',
                            },
                            spanLeft: false,
                            spanAbove: false,
                            isHeader: false,
                            dataset: {},
                        },
                    ],
                },
            ],
            format: {},
            widths: [],
            dataset: {},
        };

        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [table],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [tableCell, majorModel],
            tableContext: {
                table,
                rowIndex: 1,
                colIndex: 1,
                isWholeTableSelected: false,
            },
        });
    });

    it('table to table, merge table 3', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(false, false, false, { backgroundColor: '02' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const cell12 = createTableCell(false, false, false, { backgroundColor: '12' });
        const table1 = createTable(2);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell12.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell01, cell02] },
            { format: {}, height: 0, cells: [cell11, cell12] },
        ];

        majorModel.blocks.push(table1);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell(false, false, false, { backgroundColor: 'n11' });
        const newCell12 = createTableCell(false, false, false, { backgroundColor: 'n12' });
        const newCell21 = createTableCell(false, false, false, { backgroundColor: 'n21' });
        const newCell22 = createTableCell(false, false, false, { backgroundColor: 'n22' });
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell12.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell11, newCell12] },
            { format: {}, height: 0, cells: [newCell21, newCell22] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [marker],
            format: {},
            isImplicit: true,
        };
        const tableCell: ContentModelTableCell = {
            blockGroupType: 'TableCell',
            blocks: [paragraph],
            format: {
                backgroundColor: 'n11',
            },
            spanLeft: false,
            spanAbove: false,
            isHeader: false,
            dataset: {},
        };
        const table: ContentModelTable = {
            blockType: 'Table',
            rows: [
                {
                    format: {},
                    height: 0,
                    cells: [
                        cell01,
                        cell02,
                        {
                            blockGroupType: 'TableCell',
                            blocks: [],
                            format: {
                                backgroundColor: '02',
                            },
                            spanLeft: false,
                            spanAbove: false,
                            isHeader: false,
                            dataset: {},
                        },
                    ],
                },
                {
                    format: {},
                    height: 0,
                    cells: [cell11, tableCell, newCell12],
                },
                {
                    format: {},
                    height: 0,
                    cells: [
                        {
                            blockGroupType: 'TableCell',
                            blocks: [],
                            format: {
                                backgroundColor: '11',
                            },
                            spanLeft: false,
                            spanAbove: false,
                            isHeader: false,
                            dataset: {},
                        },
                        newCell21,
                        newCell22,
                    ],
                },
            ],
            format: {},
            widths: [],
            dataset: {},
        };
        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [table],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [tableCell, majorModel],
            tableContext: {
                table,
                rowIndex: 1,
                colIndex: 1,
                isWholeTableSelected: false,
            },
        });
    });

    it('table to table, merge table 4, mergeTable and addParagraphAfterMergedContent should be noop', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(false, false, false, { backgroundColor: '02' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const cell12 = createTableCell(false, false, false, { backgroundColor: '12' });
        const cell21 = createTableCell(false, false, false, { backgroundColor: '21' });
        const cell22 = createTableCell(false, false, false, { backgroundColor: '22' });
        const cell31 = createTableCell(false, false, false, { backgroundColor: '31' });
        const cell32 = createTableCell(false, false, false, { backgroundColor: '32' });
        const table1 = createTable(4);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell12.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell01, cell02] },
            { format: {}, height: 0, cells: [cell11, cell12] },
            { format: {}, height: 0, cells: [cell21, cell22] },
            { format: {}, height: 0, cells: [cell31, cell32] },
        ];

        majorModel.blocks.push(table1);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell(false, false, false, { backgroundColor: 'n11' });
        const newCell12 = createTableCell(false, false, false, { backgroundColor: 'n12' });
        const newCell21 = createTableCell(false, false, false, { backgroundColor: 'n21' });
        const newCell22 = createTableCell(false, false, false, { backgroundColor: 'n22' });
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell12.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell11, newCell12] },
            { format: {}, height: 0, cells: [newCell21, newCell22] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
                addParagraphAfterMergedContent: true,
            }
        );

        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [marker],
            format: {},
            isImplicit: true,
        };
        const tableCell: ContentModelTableCell = {
            blockGroupType: 'TableCell',
            blocks: [paragraph],
            format: {
                backgroundColor: 'n11',
            },
            spanLeft: false,
            spanAbove: false,
            isHeader: false,
            dataset: {},
        };
        const table: ContentModelTable = {
            blockType: 'Table',
            rows: [
                {
                    format: {},
                    height: 0,
                    cells: [
                        cell01,
                        cell02,
                        {
                            blockGroupType: 'TableCell',
                            blocks: [],
                            format: {
                                backgroundColor: '02',
                            },
                            spanLeft: false,
                            spanAbove: false,
                            isHeader: false,
                            dataset: {},
                        },
                    ],
                },
                {
                    format: {},
                    height: 0,
                    cells: [cell11, tableCell, newCell12],
                },
                { format: {}, height: 0, cells: [cell21, newCell21, newCell22] },
                {
                    format: {},
                    height: 0,
                    cells: [
                        cell31,
                        cell32,
                        {
                            blockGroupType: 'TableCell',
                            blocks: [],
                            format: {
                                backgroundColor: '32',
                            },
                            spanLeft: false,
                            spanAbove: false,
                            isHeader: false,
                            dataset: {},
                        },
                    ],
                },
            ],
            format: {},
            widths: [],
            dataset: {},
        };

        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [table],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [tableCell, majorModel],
            tableContext: {
                table,
                rowIndex: 1,
                colIndex: 1,
                isWholeTableSelected: false,
            },
        });
    });

    it('Use customized insert position', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const para1 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const marker1 = createSelectionMarker();
        const marker2 = createSelectionMarker({ fontSize: '10pt' });
        const marker3 = createSelectionMarker();

        para1.segments.push(marker1, text1, marker2, text2, marker3);
        majorModel.blocks.push(para1);

        const newPara = createParagraph();
        const newText = createText('new text');

        newPara.segments.push(newText);
        sourceModel.blocks.push(newPara);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                insertPosition: {
                    marker: marker2,
                    paragraph: para1,
                    path: [majorModel],
                },
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
                {
                    segmentType: 'Text',
                    text: 'test1',
                    format: {},
                },
                {
                    segmentType: 'Text',
                    text: 'new text',
                    format: {},
                },
                marker2,
                {
                    segmentType: 'Text',
                    text: 'test2',
                    format: {},
                },
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });
        expect(result).toEqual({
            marker: marker2,
            paragraph,
            path: [majorModel],
        });
    });

    it('Merge with default format', () => {
        const MockedFormat = {
            formatName: 'mocked',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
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
                    ],
                    format: {},
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'mergeAll',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: MockedFormat,
                },
                marker,
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge with default format', () => {
        const MockedFormat = {
            formatName: 'mocked',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {
                                formatName: 'ToBeRemoved',
                            } as any,
                        },
                    ],
                    format: {},
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'keepSourceEmphasisFormat',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: MockedFormat,
                },
                marker,
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge with default format, keep the source bold, italic and underline', () => {
        const MockedFormat = {
            formatName: 'mocked',
            fontWeight: 'ToBeRemoved',
            italic: 'ToBeRemoved',
            underline: 'ToBeRemoved',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {
                                formatName: 'ToBeRemoved',
                                fontWeight: 'sourceFontWeight',
                                italic: true,
                                underline: true,
                            } as any,
                        },
                    ],
                    format: {},
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'keepSourceEmphasisFormat',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        formatName: 'mocked',
                        fontWeight: 'sourceFontWeight',
                        italic: true,
                        underline: true,
                    } as any,
                },
                marker,
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge with keepSourceEmphasisFormat and remove background color of model', () => {
        const MockedFormat = {
            formatName: 'mocked',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {
                                formatName: 'ToBeRemoved',
                                fontWeight: 'sourceFontWeight',
                                italic: true,
                                underline: true,
                            } as any,
                        },
                    ],
                    format: {
                        backgroundColor: 'ToBeRemoved',
                    },
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'keepSourceEmphasisFormat',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        formatName: 'mocked',
                        fontWeight: 'sourceFontWeight',
                        italic: true,
                        underline: true,
                    } as any,
                },
                marker,
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge model with List Item with default format, keep the source bold, italic and underline', () => {
        const MockedFormat = {
            formatName: 'mocked',
            backgroundColor: 'rgb(0,0,0)',
            color: 'rgb(255,255,255)',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
                    format: {},
                    formatHolder: {
                        format: {
                            backgroundColor: 'blue',
                            color: 'red',
                            formatName: 'ToBeRemoved',
                        } as any,
                        isSelected: false,
                        segmentType: 'SelectionMarker',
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
                                    segmentType: 'Text',
                                    text: 'test',
                                    format: {
                                        formatName: 'ToBeRemoved',
                                        fontWeight: 'sourceFontWeight',
                                        italic: true,
                                        underline: true,
                                    } as any,
                                },
                            ],
                            format: {},
                        },
                    ],
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'keepSourceEmphasisFormat',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [marker, { segmentType: 'Br', format: {} }],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
                    format: {},
                    formatHolder: {
                        format: {
                            formatName: 'mocked',
                            backgroundColor: 'rgb(0,0,0)',
                            color: 'rgb(255,255,255)',
                        } as any,
                        isSelected: false,
                        segmentType: 'SelectionMarker',
                    },
                    levels: [{ listType: 'OL', dataset: {}, format: {} }],
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'test',
                                    format: {
                                        formatName: 'mocked',
                                        backgroundColor: 'rgb(0,0,0)',
                                        color: 'rgb(255,255,255)',
                                        fontWeight: 'sourceFontWeight',
                                        italic: true,
                                        underline: true,
                                    } as any,
                                },
                            ],
                            format: {},
                        },
                    ],
                },
                paragraph,
            ],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Divider to single selected paragraph with inline format', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const para1 = createParagraph(false, undefined, { fontFamily: 'Arial' });
        const marker = createSelectionMarker();
        const text1 = createText('test1');
        const text2 = createText('test2');

        const divider = createDivider('hr');

        para1.segments.push(text1, marker, text2);
        majorModel.blocks.push(para1);

        sourceModel.blocks.push(divider);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [marker, { segmentType: 'Text', text: 'test2', format: {} }],
            format: {},
            segmentFormat: { fontFamily: 'Arial' },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [{ segmentType: 'Text', text: 'test1', format: {} }],
                    format: {},
                    segmentFormat: { fontFamily: 'Arial' },
                },
                { blockType: 'Divider', tagName: 'hr', format: {} },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    (['OL', 'UL'] as const).forEach(listType => {
        (['hr', 'div'] as const).forEach(tagName => {
            [0, 2].forEach(itemIndex => {
                [0, 3, 6].forEach(offset => {
                    it(`merges ${tagName} before ${listType} item ${itemIndex} at offset ${offset}`, () => {
                        const target = createContentModelDocument();
                        const source = createContentModelDocument();
                        const marker = createSelectionMarker();
                        const divider = createDivider(tagName);
                        const items = [0, 1, 2, 3].map(index => {
                            const item = createListItem([createListLevel(listType)]);
                            const paragraph = createParagraph();
                            const text = `item ${index + 1}`;

                            paragraph.segments.push(createText(text));
                            if (index == itemIndex) {
                                paragraph.segments = [];
                                if (offset > 0) {
                                    paragraph.segments.push(createText(text.substring(0, offset)));
                                }
                                paragraph.segments.push(marker);
                                if (offset < text.length) {
                                    paragraph.segments.push(createText(text.substring(offset)));
                                }
                            }
                            item.blocks.push(paragraph);
                            return item;
                        });
                        const paragraph = items[itemIndex].blocks[0] as ContentModelParagraph;
                        const segments = paragraph.segments.slice();
                        target.blocks.push(...items);
                        source.blocks.push(divider);

                        const result = mergeModel(target, source, undefined, {
                            insertPosition: {
                                marker,
                                paragraph,
                                path: [items[itemIndex], target],
                            },
                        });

                        expect(target.blocks).toEqual([
                            ...items.slice(0, itemIndex),
                            divider,
                            ...items.slice(itemIndex),
                        ]);
                        expect(items[itemIndex].blocks).toEqual([paragraph]);
                        expect(paragraph.segments).toEqual(segments);
                        expect(result).toEqual({
                            marker,
                            paragraph,
                            path: [items[itemIndex], target],
                        });
                    });
                });
            });
        });
    });

    it('merges a divider before a list item containing a format container', () => {
        const target = createContentModelDocument();
        const source = createContentModelDocument();
        const item = createListItem([createListLevel('OL'), createListLevel('UL')]);
        const container = createFormatContainer('blockquote', {});
        const paragraph = createParagraph();
        const marker = createSelectionMarker();
        const divider = createDivider('hr');

        paragraph.segments.push(createText('item'), marker);
        container.blocks.push(paragraph);
        item.blocks.push(container);
        target.blocks.push(item);
        source.blocks.push(divider);

        const result = mergeModel(target, source, undefined, {
            insertPosition: { marker, paragraph, path: [container, item, target] },
        });

        expect(target.blocks).toEqual([divider, item]);
        expect(item.blocks).toEqual([container]);
        expect(container.blocks).toEqual([paragraph]);
        expect(result?.path).toEqual([container, item, target]);
    });

    it('does not move a divider across a table cell boundary to an outer list item', () => {
        const target = createContentModelDocument();
        const source = createContentModelDocument();
        const item = createListItem([createListLevel('OL')]);
        const table = createTable(1);
        const cell = createTableCell();
        const paragraph = createParagraph();
        const marker = createSelectionMarker();
        const divider = createDivider('hr');

        paragraph.segments.push(createText('before'), marker, createText('after'));
        cell.blocks.push(paragraph);
        table.rows[0].cells.push(cell);
        item.blocks.push(table);
        target.blocks.push(item);
        source.blocks.push(divider);

        const result = mergeModel(target, source, undefined, {
            insertPosition: { marker, paragraph, path: [cell, item, target] },
        });

        expect(target.blocks).toEqual([item]);
        expect(cell.blocks.length).toBe(3);
        expect(cell.blocks[0]).toBe(paragraph);
        expect(cell.blocks[1]).toBe(divider);
        const paragraphAfterDivider = cell.blocks[2];

        expect(paragraphAfterDivider.blockType).toBe('Paragraph');
        if (paragraphAfterDivider.blockType == 'Paragraph') {
            expect(result?.paragraph).toBe(paragraphAfterDivider);
        }
        expect(result?.path).toEqual([cell, item, target]);
    });

    it('keeps source order when merging a paragraph followed by a divider into a list item', () => {
        const target = createContentModelDocument();
        const source = createContentModelDocument();
        const item = createListItem([createListLevel('OL')]);
        const paragraph = createParagraph();
        const marker = createSelectionMarker();
        const itemText = createText('item');
        const sourceParagraph = createParagraph();
        const sourceText = createText('A');
        const divider = createDivider('hr');

        paragraph.segments.push(itemText, marker);
        item.blocks.push(paragraph);
        target.blocks.push(item);
        sourceParagraph.segments.push(sourceText);
        source.blocks.push(sourceParagraph, divider);

        const result = mergeModel(target, source, undefined, {
            insertPosition: { marker, paragraph, path: [item, target] },
        });

        const newItem = target.blocks[1] as ContentModelListItem;

        expect(target.blocks.length).toBe(2);
        expect(target.blocks[0]).toBe(item);
        expect(item.blocks).toEqual([paragraph]);
        expect(paragraph.segments).toEqual([itemText, sourceText]);
        expect(newItem.blockGroupType).toBe('ListItem');
        expect(newItem.levels).toEqual(item.levels);
        expect(newItem.blocks.length).toBe(2);
        expect(newItem.blocks[0]).toBe(divider);
        expect(result?.marker).toBe(marker);
        expect(result?.paragraph.segments[0]).toBe(marker);
        expect(result?.path).toEqual([newItem, target]);
    });

    it('inserts a standalone divider before the list item when a trailing paragraph is added', () => {
        const target = createContentModelDocument();
        const source = createContentModelDocument();
        const item = createListItem([createListLevel('OL')]);
        const paragraph = createParagraph();
        const marker = createSelectionMarker();
        const itemText = createText('item');
        const divider = createDivider('hr');

        paragraph.segments.push(itemText, marker);
        item.blocks.push(paragraph);
        target.blocks.push(item);
        source.blocks.push(divider);

        mergeModel(target, source, undefined, {
            insertPosition: { marker, paragraph, path: [item, target] },
            addParagraphAfterMergedContent: true,
        });

        expect(target.blocks.length).toBe(3);
        expect(target.blocks[0]).toBe(divider);
        expect(target.blocks[1]).toBe(item);
        expect(item.blocks).toEqual([paragraph]);
        expect(paragraph.segments).toEqual([itemText]);
    });

    it('Divider to single selected paragraph both models with block format', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const para1 = createParagraph(false, {
            marginBottom: 'ShouldBeRemoved',
            marginTop: 'ShouldBeRemoved',
            marginLeft: 'ShouldBeRemoved',
            marginRight: 'ShouldBeRemoved',
        });
        const marker = createSelectionMarker();
        const text1 = createText('test1');
        const text2 = createText('test2');

        const divider = createParagraph(false, {
            marginBottom: 'KeepThisStyle',
            marginTop: 'KeepThisStyle',
            marginLeft: 'KeepThisStyle',
            marginRight: 'KeepThisStyle',
        });

        para1.segments.push(text1, marker, text2);
        majorModel.blocks.push(para1);

        sourceModel.blocks.push(divider);

        mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        { segmentType: 'Text', text: 'test1', format: {} },
                        {
                            segmentType: 'SelectionMarker',
                            isSelected: true,
                            format: {},
                        },
                        { segmentType: 'Text', text: 'test2', format: {} },
                    ],
                    format: {
                        marginBottom: 'KeepThisStyle',
                        marginTop: 'KeepThisStyle',
                        marginLeft: 'KeepThisStyle',
                        marginRight: 'KeepThisStyle',
                    },
                },
            ],
        });
    });

    it('Keep Paragraph format of source on merge', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph();
        const text1 = createText('test1', { textColor: 'red' });
        const text2 = createText('test2', { textColor: 'green' });

        const divider1 = createDivider('div');
        divider1.isSelected = true;

        const para2 = createParagraph();
        const text3 = createText('test3', { textColor: 'blue' });
        const text4 = createText('test4', { textColor: 'yellow' });

        text2.isSelected = true;
        text3.isSelected = true;

        para1.segments.push(text1, text2);
        para2.segments.push(text3, text4);
        para2.format = {
            backgroundColor: 'blue',
        };

        majorModel.blocks.push(para1);
        majorModel.blocks.push(divider1);
        majorModel.blocks.push(para2);

        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newPara2 = createParagraph();
        const newText2 = createText('newText2');

        newPara1.segments.push(newText1);
        newPara2.segments.push(newText2);
        newPara2.format = {
            backgroundColor: 'red',
        };

        sourceModel.blocks.push(newPara1);
        sourceModel.blocks.push(newPara2);

        const result = mergeModel(majorModel, sourceModel, {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        });

        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {
                textColor: 'green',
            },
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'newText2',
                    format: {},
                },
                marker,
                {
                    segmentType: 'Text',
                    text: 'test4',
                    format: {
                        textColor: 'yellow',
                    },
                },
            ],
            format: {
                backgroundColor: 'red',
            },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test1',
                            format: {
                                textColor: 'red',
                            },
                        },
                        {
                            segmentType: 'Text',
                            text: 'newText1',
                            format: {},
                        },
                    ],
                    format: {},
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge with default format paragraph and paragraph with decorator, keepSourceEmphasisFormat', () => {
        const MockedFormat = {
            formatName: 'mocked',
            fontWeight: 'ToBeRemoved',
            italic: 'ToBeRemoved',
            underline: 'ToBeRemoved',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {
                                formatName: 'ToBeRemoved',
                                fontWeight: 'sourceFontWeight',
                                italic: true,
                                underline: true,
                            } as any,
                        },
                    ],
                    format: {},
                    decorator: {
                        tagName: 'h1',
                        format: {
                            fontWeight: 'sourceDecoratorFontWeight',
                            fontSize: 'sourceDecoratorFontSize',
                            fontFamily: 'sourceDecoratorFontName',
                        },
                    },
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'keepSourceEmphasisFormat',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        formatName: 'mocked',
                        fontWeight: 'sourceFontWeight',
                        italic: true,
                        underline: true,
                    } as any,
                },
                marker,
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    [undefined, false, true].forEach(preserveParagraphDecorator => {
        it(`inherits target paragraph formatting only when preserveParagraphDecorator is enabled: ${preserveParagraphDecorator}`, () => {
            const target = createContentModelDocument({ textColor: 'black', fontSize: '12px' });
            const targetParagraph = createParagraph();
            targetParagraph.decorator = {
                tagName: 'h3',
                format: { textColor: 'blue', fontSize: '24px' },
            };
            targetParagraph.segmentFormat = { textColor: 'green', fontSize: '18px' };
            targetParagraph.segments.push(createSelectionMarker({ fontFamily: 'Arial' }));
            target.blocks.push(targetParagraph);

            const source = createContentModelDocument();
            const sourceParagraph = createParagraph();
            sourceParagraph.segments.push(createText('Text'));
            source.blocks.push(sourceParagraph);

            mergeModel(target, source, undefined, {
                mergeFormat: 'keepSourceEmphasisFormat',
                preserveParagraphDecorator,
            });

            expect(targetParagraph.segments[0]).toEqual(
                createText('Text', {
                    textColor: preserveParagraphDecorator ? 'green' : 'black',
                    fontSize: preserveParagraphDecorator ? '18px' : '12px',
                    fontFamily: 'Arial',
                })
            );
        });
    });

    it('preserves heading tags and sizes when preserveParagraphDecorator is enabled', () => {
        const target = createContentModelDocument({ fontFamily: 'Arial' });
        const targetParagraph = createParagraph();
        targetParagraph.decorator = {
            tagName: 'h3',
            format: { textColor: 'blue' },
        };
        targetParagraph.segmentFormat = { textColor: 'green' };
        targetParagraph.segments.push(
            createSelectionMarker({ fontSize: '20px', fontWeight: 'normal', textColor: 'red' })
        );
        target.blocks.push(targetParagraph);

        const source = createContentModelDocument();
        const sourceParagraph = createParagraph();
        sourceParagraph.decorator = {
            tagName: 'h2',
            format: { fontSize: '1.5em', fontWeight: 'bold' },
        };
        sourceParagraph.segments.push(createText('Heading'));
        source.blocks.push(sourceParagraph);

        mergeModel(target, source, undefined, {
            mergeFormat: 'keepSourceEmphasisFormat',
            preserveParagraphDecorator: true,
        });

        const expectedFormat = {
            fontFamily: 'Arial',
            fontSize: '1.5em',
            fontWeight: 'bold',
            textColor: 'red',
        };
        expect(targetParagraph.decorator).toEqual({
            tagName: 'h2',
            format: { fontSize: '1.5em', fontWeight: 'bold' },
        });
        expect(targetParagraph.segments[0]).toEqual(createText('Heading', expectedFormat));
    });

    it('Merge with default format paragraph and paragraph with decorator, mergeAll', () => {
        const MockedFormat = {
            fontFamily: 'mocked',
            fontWeight: 'ToBeRemoved',
            italic: 'ToBeRemoved',
            underline: 'ToBeRemoved',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {
                                fontFamily: 'sourceFontFamily',
                                italic: true,
                                underline: true,
                                fontSize: 'sourcefontSize',
                            },
                        },
                    ],
                    format: {},
                    decorator: {
                        tagName: 'h1',
                        format: {
                            fontWeight: 'sourceDecoratorFontWeight',
                            fontSize: 'sourceDecoratorFontSize',
                            fontFamily: 'sourceDecoratorFontName',
                        },
                    },
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'mergeAll',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        fontWeight: 'sourceDecoratorFontWeight',
                        italic: true,
                        underline: true,
                        fontFamily: 'sourceFontFamily',
                        fontSize: 'sourcefontSize',
                    },
                },
                marker,
            ],
            format: {},
            decorator: {
                tagName: 'h1',
                format: {
                    fontWeight: 'sourceDecoratorFontWeight',
                    fontSize: 'sourceDecoratorFontSize',
                    fontFamily: 'sourceDecoratorFontName',
                },
            },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge with default format paragraph and paragraph, mergeFormat: none', () => {
        const MockedFormat = {
            fontFamily: 'sourceSegmentFormatFontFamily',
            italic: true,
            underline: true,
            fontSize: 'sourceSegmentFormatFontSize',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        majorModel.blocks.push({
            blockType: 'Paragraph',
            segmentFormat: MockedFormat,
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        fontFamily: 'sourceFontFamily',
                    } as any,
                },
                createSelectionMarker(),
            ],
            format: {},
        });
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {
                                fontFamily: 'sourceFontFamily',
                                italic: true,
                                underline: true,
                                fontSize: 'sourcefontSize',
                            },
                        },
                    ],
                    format: {},
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'none',
            }
        );

        const resultMarker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {
                fontFamily: 'sourceSegmentFormatFontFamily',
                italic: true,
                underline: true,
                fontSize: 'sourceSegmentFormatFontSize',
            },
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        fontFamily: 'sourceFontFamily',
                        italic: true,
                        underline: true,
                        fontSize: 'sourceSegmentFormatFontSize',
                    },
                },
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        fontFamily: 'sourceFontFamily',
                        italic: true,
                        underline: true,
                        fontSize: 'sourcefontSize',
                    },
                },
                resultMarker,
            ],
            format: {},
            segmentFormat: { fontFamily: 'sourceFontFamily' },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker: resultMarker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Table + Paragraph', () => {
        const majorModel = createContentModelDocument();
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Table',
                    rows: [
                        {
                            height: 22,
                            format: {},
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                            ],
                        },
                    ],
                    format: {
                        useBorderBox: true,
                        borderCollapse: true,
                    },
                    widths: [120, 120, 120],
                    dataset: {
                        editingInfo:
                            '{"topBorderColor":"#ABABAB","bottomBorderColor":"#ABABAB","verticalBorderColor":"#ABABAB","hasHeaderRow":false,"hasFirstColumn":false,"hasBandedRows":false,"hasBandedColumns":false,"bgColorEven":null,"bgColorOdd":"#ABABAB20","headerRowColor":"#ABABAB","tableBorderFormat":0}',
                    },
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: 'black',
                                fontWeight: 'bold',
                            },
                        },
                    ],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'mergeAll',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'Test',
                    format: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: 'black',
                        fontWeight: 'bold',
                    },
                },
                marker,
            ],
            format: {},
            segmentFormat: { fontFamily: 'Calibri', fontSize: '11pt', textColor: 'black' },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Table',
                    rows: [
                        {
                            height: 22,
                            format: {},
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                            ],
                        },
                    ],
                    format: {
                        useBorderBox: true,
                        borderCollapse: true,
                    },
                    widths: [120, 120, 120],
                    dataset: {
                        editingInfo:
                            '{"topBorderColor":"#ABABAB","bottomBorderColor":"#ABABAB","verticalBorderColor":"#ABABAB","hasHeaderRow":false,"hasFirstColumn":false,"hasBandedRows":false,"hasBandedColumns":false,"bgColorEven":null,"bgColorOdd":"#ABABAB20","headerRowColor":"#ABABAB","tableBorderFormat":0}',
                    },
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Paragraph with default format and a Heading element', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        const para1 = createParagraph(false, undefined, {
            fontFamily: 'Arial',
            fontSize: '15px',
            backgroundColor: 'red',
            textColor: 'blue',
            italic: false,
        });
        const marker = createSelectionMarker();
        const text1 = createText('test1');
        const text2 = createText('test2');

        para1.segments.push(text1, marker, text2);
        majorModel.blocks.push(para1);

        const heading = createParagraph(false, undefined, undefined, {
            tagName: 'h1',
            format: {
                fontFamily: 'Calibri',
                fontSize: '16pt',
                textColor: 'aliceblue',
                italic: true,
            },
        });
        heading.segments.push(createText('sourceTest1'), createText('sourceTest2'));

        sourceModel.blocks.push(heading);

        const result = mergeModel(majorModel, sourceModel);

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                { segmentType: 'Text', text: 'test1', format: {} },
                { segmentType: 'Text', text: 'sourceTest1', format: {} },
                { segmentType: 'Text', text: 'sourceTest2', format: {} },
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
                { segmentType: 'Text', text: 'test2', format: {} },
            ],
            format: {},
            decorator: {
                tagName: 'h1',
                format: {
                    fontFamily: 'Calibri',
                    fontSize: '16pt',
                    textColor: 'aliceblue',
                    italic: true,
                },
            },
            segmentFormat: { backgroundColor: 'red' },
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Table with styles into paragraph, paragraph after table should not inherit styles from table', () => {
        const majorModel = createContentModelDocument();
        const para1 = createParagraph(false, undefined, {
            fontFamily: 'Arial',
            fontSize: '15px',
            backgroundColor: 'red',
            textColor: 'blue',
            italic: false,
        });
        const marker = createSelectionMarker();
        const text1 = createText('test1');
        const text2 = createText('test2');

        para1.segments.push(text1, marker, text2);
        majorModel.blocks.push(para1);

        const sourceModel: ContentModelDocument = createContentModelDocument();
        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell1 = createTableCell(false, false);
        const newTable1 = createTable(1, {
            textAlign: 'start',
            whiteSpace: 'normal',
            borderTop: '1px solid black',
            borderRight: '1px solid black',
            borderBottom: '1px solid black',
            borderLeft: '1px solid black',
            backgroundColor: 'rgb(255, 255, 255)',
            useBorderBox: true,
            borderCollapse: true,
        });

        newPara1.segments.push(newText1);
        newCell1.blocks.push(newPara1);
        newTable1.rows[0].cells.push(newCell1);
        sourceModel.blocks.push(newTable1);

        const result = mergeModel(majorModel, sourceModel);

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
                { segmentType: 'Text', text: 'test2', format: {} },
            ],
            format: {},
            segmentFormat: {
                fontFamily: 'Arial',
                fontSize: '15px',
                backgroundColor: 'red',
                textColor: 'blue',
                italic: false,
            },
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [{ segmentType: 'Text', text: 'test1', format: {} }],
                    format: {},
                    segmentFormat: {
                        fontFamily: 'Arial',
                        fontSize: '15px',
                        backgroundColor: 'red',
                        textColor: 'blue',
                        italic: false,
                    },
                },
                {
                    blockType: 'Table',
                    rows: [
                        {
                            height: 0,
                            format: {},
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Text',
                                                    text: 'newText1',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                        },
                                    ],
                                    format: {},
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                            ],
                        },
                    ],
                    format: {
                        textAlign: 'start',
                        whiteSpace: 'normal',
                        borderTop: '1px solid black',
                        borderRight: '1px solid black',
                        borderBottom: '1px solid black',
                        borderLeft: '1px solid black',
                        backgroundColor: 'rgb(255, 255, 255)',
                        useBorderBox: true,
                        borderCollapse: true,
                    },
                    widths: [],
                    dataset: {},
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Divider with styles into paragraph, paragraph after table should not inherit styles from Divider', () => {
        const majorModel = createContentModelDocument();
        const para1 = createParagraph(false, undefined, {
            fontFamily: 'Arial',
            fontSize: '15px',
            backgroundColor: 'red',
            textColor: 'blue',
            italic: false,
        });
        const marker = createSelectionMarker();
        const text1 = createText('test1');
        const text2 = createText('test2');

        para1.segments.push(text1, marker, text2);
        majorModel.blocks.push(para1);

        const sourceModel: ContentModelDocument = createContentModelDocument();
        const newDiv = createDivider('div', {
            textAlign: 'start',
            whiteSpace: 'normal',
            borderTop: '1px solid black',
            borderRight: '1px solid black',
            borderBottom: '1px solid black',
            borderLeft: '1px solid black',
            backgroundColor: 'rgb(255, 255, 255)',
        });

        sourceModel.blocks.push(newDiv);
        const result = mergeModel(majorModel, sourceModel);

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
                { segmentType: 'Text', text: 'test2', format: {} },
            ],
            format: {},
            segmentFormat: {
                fontFamily: 'Arial',
                fontSize: '15px',
                backgroundColor: 'red',
                textColor: 'blue',
                italic: false,
            },
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [{ segmentType: 'Text', text: 'test1', format: {} }],
                    format: {},
                    segmentFormat: {
                        fontFamily: 'Arial',
                        fontSize: '15px',
                        backgroundColor: 'red',
                        textColor: 'blue',
                        italic: false,
                    },
                },
                {
                    blockType: 'Divider',
                    tagName: 'div',
                    format: {
                        textAlign: 'start',
                        whiteSpace: 'normal',
                        borderTop: '1px solid black',
                        borderRight: '1px solid black',
                        borderBottom: '1px solid black',
                        borderLeft: '1px solid black',
                        backgroundColor: 'rgb(255, 255, 255)',
                    },
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge ListItem with styles into paragraph, paragraph after table should not inherit styles from ListItem', () => {
        const majorModel = createContentModelDocument();
        const para1 = createParagraph(false, undefined, {
            fontFamily: 'Arial',
            fontSize: '15px',
            backgroundColor: 'red',
            textColor: 'blue',
            italic: false,
        });
        const marker = createSelectionMarker();
        const text1 = createText('test1');
        const text2 = createText('test2');

        para1.segments.push(text1, marker, text2);
        majorModel.blocks.push(para1);

        const sourceModel: ContentModelDocument = createContentModelDocument();
        const newList = createListItem([
            createListLevel('OL', {
                marginBottom: '100px',
            }),
        ]);
        const para2 = createParagraph(false, undefined, {
            fontFamily: 'Arial',
            fontSize: '15px',
            backgroundColor: 'red',
            textColor: 'blue',
            italic: false,
        });
        const text3 = createText('test1');
        newList.blocks.push(para2);
        para2.segments.push(text3);

        sourceModel.blocks.push(newList);
        const result = mergeModel(majorModel, sourceModel);

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
                { segmentType: 'Text', text: 'test2', format: {} },
            ],
            format: {},
            segmentFormat: {
                fontFamily: 'Arial',
                fontSize: '15px',
                backgroundColor: 'red',
                textColor: 'blue',
                italic: false,
            },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [{ segmentType: 'Text', text: 'test1', format: {} }],
                    format: {},
                    segmentFormat: {
                        fontFamily: 'Arial',
                        fontSize: '15px',
                        backgroundColor: 'red',
                        textColor: 'blue',
                        italic: false,
                    },
                },
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'ListItem',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [{ segmentType: 'Text', text: 'test1', format: {} }],
                            format: {},
                            segmentFormat: {
                                fontFamily: 'Arial',
                                fontSize: '15px',
                                backgroundColor: 'red',
                                textColor: 'blue',
                                italic: false,
                            },
                        },
                    ],
                    levels: [
                        {
                            listType: 'OL',
                            format: { marginBottom: '100px' },
                            dataset: {},
                        },
                    ],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {},
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Entity with styles into paragraph, paragraph after table should not inherit styles from Entity', () => {
        const majorModel = createContentModelDocument();
        const para1 = createParagraph(false, undefined, {
            fontFamily: 'Arial',
            fontSize: '15px',
            backgroundColor: 'red',
            textColor: 'blue',
            italic: false,
        });
        const marker = createSelectionMarker();
        const text1 = createText('test1');
        const text2 = createText('test2');

        para1.segments.push(text1, marker, text2);
        majorModel.blocks.push(para1);

        const sourceModel: ContentModelDocument = createContentModelDocument();
        const newEntity = createEntity(document.createElement('div'), false, {
            fontFamily: 'Corbel',
            fontSize: '20px',
            backgroundColor: 'blue',
            textColor: 'aliceblue',
            italic: true,
        });
        const context: FormatContentModelContext = {
            deletedEntities: [],
            newImages: [],
            newEntities: [],
        };

        sourceModel.blocks.push(newEntity);
        const result = mergeModel(majorModel, sourceModel, context);

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
                { segmentType: 'Text', text: 'test2', format: {} },
            ],
            format: {},
            segmentFormat: {
                fontFamily: 'Arial',
                fontSize: '15px',
                backgroundColor: 'red',
                textColor: 'blue',
                italic: false,
            },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [{ segmentType: 'Text', text: 'test1', format: {} }],
                    format: {},
                    segmentFormat: {
                        fontFamily: 'Arial',
                        fontSize: '15px',
                        backgroundColor: 'red',
                        textColor: 'blue',
                        italic: false,
                    },
                },
                {
                    segmentType: 'Entity',
                    blockType: 'Entity',
                    format: {
                        fontFamily: 'Corbel',
                        fontSize: '20px',
                        backgroundColor: 'blue',
                        textColor: 'aliceblue',
                        italic: true,
                    },
                    entityFormat: {
                        id: undefined,
                        entityType: undefined,
                        isReadonly: false,
                    },
                    wrapper: newEntity.wrapper,
                },
                paragraph,
            ],
        });
        expect(context).toEqual({
            newEntities: [newEntity],
            deletedEntities: [],
            newImages: [],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge and replace inline entities', () => {
        const majorModel = createContentModelDocument();
        const para1 = createParagraph();
        const sourceEntity = createEntity('wrapper1' as any, true, undefined, 'E0');
        const sourceBr = createBr();

        sourceEntity.isSelected = true;
        para1.segments.push(sourceEntity, sourceBr);
        majorModel.blocks.push(para1);

        const sourceModel: ContentModelDocument = createContentModelDocument();
        const newPara = createParagraph();
        const newEntity1 = createEntity('wrapper2' as any, true, undefined, 'E1');
        const newEntity2 = createEntity('wrapper2' as any, true, undefined, 'E2');
        const text = createText('test');

        newPara.segments.push(newEntity1, text, newEntity2);
        sourceModel.blocks.push(newPara);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newImages: [],
            newEntities: [],
        };
        const result = mergeModel(majorModel, sourceModel, context);

        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            format: {},
            isSelected: true,
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            format: {},
            segments: [newEntity1, text, newEntity2, marker],
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });
        expect(context).toEqual({
            newEntities: [newEntity1, newEntity2],
            deletedEntities: [
                {
                    entity: sourceEntity,
                    operation: 'overwrite',
                },
            ],
            newImages: [],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Image', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newImages: [],
            newEntities: [],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'mergeAll',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                newImage,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [newImage],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge two Images', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const newImage1: ContentModelImage = {
            segmentType: 'Image',
            src: 'test1',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage, newImage1],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newImages: [],
            newEntities: [],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'mergeAll',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                newImage,
                newImage1,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [newImage, newImage1],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge into a paragraph with image', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const image: ContentModelImage = {
            segmentType: 'Image',
            src: 'test1',
            format: {},
            dataset: {},
        };
        const marker = createSelectionMarker();

        para1.segments.push(image, marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newEntities: [],
            newImages: [image],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'mergeAll',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                image,
                newImage,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [image, newImage],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Link Format with mergeAll option', () => {
        const newTarget: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: '#000000',
                            },
                        },
                    ],
                    segmentFormat: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: '#000000',
                    },
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {
                fontFamily: 'Calibri',
                fontSize: '11pt',
                textColor: '#000000',
            },
        };
        const mergeLinkSourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Work Item 222824',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                underline: true,
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                            link: {
                                format: {
                                    underline: true,
                                    href: 'https://www.bing.com',
                                    anchorClass: 'bolt-link',
                                    textColor:
                                        'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                    backgroundColor: 'rgb(32, 31, 30)',
                                    borderRadius: '2px',
                                    textAlign: 'start',
                                },
                                dataset: {},
                            },
                        },
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'rgb(255, 255, 255)',
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                        },
                    ],
                    format: {},
                    isImplicit: true,
                    segmentFormat: {
                        fontFamily:
                            '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                        fontSize: '14px',
                    },
                },
            ],
        };
        mergeModel(newTarget, mergeLinkSourceModel, undefined, {
            mergeFormat: 'mergeAll',
        });

        const para = newTarget.blocks[0] as ContentModelParagraph;
        expect(para.segments[0].link).toEqual({
            format: {
                href: 'https://www.bing.com',
                anchorClass: 'bolt-link',
                borderRadius: '2px',
                textAlign: 'start',
                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                backgroundColor: 'rgb(32, 31, 30)',
                underline: true,
            },
            dataset: {},
        });
    });

    it('Merge Link Format with keepSourceEmphasisFormat option', () => {
        const targetModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: '#000000',
                            },
                        },
                    ],
                    segmentFormat: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: '#000000',
                    },
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {
                fontFamily: 'Calibri',
                fontSize: '11pt',
                textColor: '#000000',
            },
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Work Item 222824',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                underline: true,
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                            link: {
                                format: {
                                    underline: true,
                                    href: 'https://www.bing.com',
                                    anchorClass: 'bolt-link',
                                    textColor:
                                        'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                    backgroundColor: 'rgb(32, 31, 30)',
                                    borderRadius: '2px',
                                    textAlign: 'start',
                                },
                                dataset: {},
                            },
                        },
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'rgb(255, 255, 255)',
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                        },
                    ],
                    format: {},
                    isImplicit: true,
                    segmentFormat: {
                        fontFamily:
                            '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                        fontSize: '14px',
                    },
                },
            ],
        };

        mergeModel(targetModel, sourceModel, undefined, {
            mergeFormat: 'keepSourceEmphasisFormat',
        });

        const para = targetModel.blocks[0] as ContentModelParagraph;
        expect(para.segments[0].link).toEqual({
            format: {
                href: 'https://www.bing.com',
                anchorClass: 'bolt-link',
                borderRadius: '2px',
                textAlign: 'start',
                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                underline: true,
            },
            dataset: {},
        });
    });

    it('Keep image width when merging with keepSourceEmphasisFormat', () => {
        const targetModel = createContentModelDocument();
        const para = createParagraph();
        const marker = createSelectionMarker();
        para.segments.push(marker);
        targetModel.blocks.push(para);

        marker.format = {
            fontFamily: 'Calibri',
            fontSize: '11pt',
            textColor: '#000000',
        };

        const sourceModel = createContentModelDocument();
        sourceModel.blocks.push({
            blockType: 'Paragraph',
            format: {},
            segments: [
                {
                    segmentType: 'Image',
                    format: {
                        fontFamily: 'Remove this',
                        fontSize: 'Remove this',
                        textColor: 'Remove this',
                        backgroundColor: 'imageColor',
                        width: 'imageWidth',
                        maxWidth: 'imageMaxWidth',
                        height: 'imageHeight',
                        maxHeight: 'imageMaxHeight',
                        id: 'imageId',
                        marginBottom: '0px',
                        marginLeft: '0px',
                        marginRight: '0px',
                        marginTop: '0px',
                        borderBottom: 'border',
                        borderBottomLeftRadius: 'border',
                        borderBottomRightRadius: 'border',
                        borderLeft: 'border',
                        borderRadius: 'border',
                        borderTop: 'border',
                        borderRight: 'border',
                        borderTopLeftRadius: 'border',
                        borderTopRightRadius: 'border',
                        boxShadow: 'border',
                        display: 'display',
                        float: 'float',
                        minHeight: 'minHeight',
                        minWidth: 'minWidth',
                        verticalAlign: 'top',
                    },
                    dataset: {},
                    src: 'https://www.bing.com',
                },
            ],
        });

        mergeModel(targetModel, sourceModel, undefined, {
            mergeFormat: 'keepSourceEmphasisFormat',
        });

        const block = targetModel.blocks[0] as ContentModelParagraph;
        expect(block.segments[0].format).toEqual({
            fontFamily: 'Calibri',
            fontSize: '11pt',
            textColor: '#000000',
            width: 'imageWidth',
            maxWidth: 'imageMaxWidth',
            height: 'imageHeight',
            maxHeight: 'imageMaxHeight',
            id: 'imageId',
            marginBottom: '0px',
            marginLeft: '0px',
            marginRight: '0px',
            marginTop: '0px',
            borderBottom: 'border',
            borderBottomLeftRadius: 'border',
            borderBottomRightRadius: 'border',
            borderLeft: 'border',
            borderRadius: 'border',
            borderTop: 'border',
            borderRight: 'border',
            borderTopLeftRadius: 'border',
            borderTopRightRadius: 'border',
            boxShadow: 'border',
            display: 'display',
            float: 'float',
            minHeight: 'minHeight',
            minWidth: 'minWidth',
            verticalAlign: 'top',
        });
    });

    it('Merge model with addParagraphAfterMergedContent', () => {
        const source = createContentModelDocument();
        const para = createParagraph();
        para.segments.push(createText('Merge'));
        source.blocks.push(para);

        const target = createContentModelDocument();
        const paraTarget = createParagraph();
        paraTarget.segments.push(createSelectionMarker());
        target.blocks.push(paraTarget);

        mergeModel(target, source, undefined, {
            addParagraphAfterMergedContent: true,
        });

        expect(target).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [{ segmentType: 'Text', text: 'Merge', format: {} }],
                    format: {},
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        { segmentType: 'SelectionMarker', isSelected: true, format: {} },
                        { segmentType: 'Br', format: {} },
                    ],
                    format: {},
                },
            ],
        });
    });

    it('Merge model with addParagraphAfterMergedContent and mergeTable, addParagraphAfterMergedContent should be noop', () => {
        const source = createContentModelDocument();
        const para = createParagraph();
        para.segments.push(createText('Merge'));
        source.blocks.push(para);

        const target = createContentModelDocument();
        const paraTarget = createParagraph();
        paraTarget.segments.push(createSelectionMarker());
        target.blocks.push(paraTarget);

        mergeModel(target, source, undefined, {
            addParagraphAfterMergedContent: true,
            mergeTable: true,
        });

        expect(target).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        { segmentType: 'Text', text: 'Merge', format: {} },
                        { segmentType: 'SelectionMarker', isSelected: true, format: {} },
                    ],
                    format: {},
                },
            ],
        });
    });

    it('Merge table after a table with the same number of columns', () => {
        const target = createContentModelDocument();
        const targetTable = createTable(1);
        const targetRow = {
            cells: [createTableCell(), createTableCell()],
            format: {},
            height: 0,
        };
        const paragraph = createParagraph();
        const marker = createSelectionMarker();

        targetTable.rows = [targetRow];
        paragraph.segments.push(marker);
        target.blocks.push(targetTable, paragraph);

        const source = createContentModelDocument();
        const sourceTable = createTable(1);
        const sourceRow = {
            cells: [
                createTableCell(false, false, false, {
                    borderTop: '1px solid red',
                    borderRight: '1px solid green',
                    borderBottom: '1px solid blue',
                    borderLeft: '1px solid yellow',
                }),
                createTableCell(),
            ],
            format: {},
            height: 0,
        };

        sourceTable.rows = [sourceRow];
        source.blocks.push(sourceTable);

        spyOn(applyTableFormat, 'applyTableFormat');

        const result = mergeModel(target, source, undefined, {
            mergeTable: true,
        });

        expect(target.blocks).toEqual([targetTable, paragraph]);
        expect(targetTable.rows).toEqual([targetRow, sourceRow]);
        expect(sourceRow.cells[0].format).toEqual({
            borderTop: '1px solid red',
            borderRight: '1px solid green',
            borderBottom: '1px solid blue',
            borderLeft: '1px solid yellow',
        });
        expect(applyTableFormat.applyTableFormat).not.toHaveBeenCalled();
        expect(result?.marker).toBe(marker);
    });

    ['thead', 'tfoot'].forEach(tag => {
        it('keeps moved tables separate when concatenation would reorder ' + tag, () => {
            const target = createContentModelDocument();
            const first = createTable(1);
            first.rows[0].cells.push(createTableCell());
            const paragraph = createParagraph();
            paragraph.segments.push(createSelectionMarker());
            target.blocks.push(first, paragraph);
            const source = createContentModelDocument();
            const second = createTable(1);
            second.rows[0].cells.push(createTableCell());
            source.blocks.push(second);
            if (tag == 'thead') {
                second.rows[0].group = Object.freeze({ tagName: 'thead' });
            } else {
                first.rows[0].group = Object.freeze({ tagName: 'tfoot' });
            }

            mergeModel(target, source, undefined, { mergeTable: true });

            expect(target.blocks.filter(block => block.blockType == 'Table')).toEqual([
                first,
                second,
            ]);
            expect(first.rows.length).toBe(1);
            expect(second.rows.length).toBe(1);
        });
    });

    it('Merge table after a table with a different number of columns', () => {
        const target = createContentModelDocument();
        const targetTable = createTable(1);
        const paragraph = createParagraph();
        const targetRow = {
            cells: [
                createTableCell(),
                createTableCell(),
                createTableCell(),
                createTableCell(),
                createTableCell(),
            ],
            format: {},
            height: 0,
        };

        targetTable.rows = [targetRow];
        paragraph.segments.push(createSelectionMarker());
        target.blocks.push(targetTable, paragraph);

        const source = createContentModelDocument();
        const sourceTable = createTable(1);
        const sourceRow = {
            cells: [createTableCell(), createTableCell(), createTableCell()],
            format: {},
            height: 0,
        };

        sourceTable.rows = [sourceRow];
        source.blocks.push(sourceTable);

        mergeModel(target, source, undefined, {
            mergeTable: true,
        });

        expect(target.blocks).toEqual([targetTable, paragraph]);
        expect(targetTable.rows).toEqual([targetRow, sourceRow]);
        expect(sourceRow.cells.length).toBe(5);
        expect(sourceRow.cells[3].spanLeft).toBeTrue();
        expect(sourceRow.cells[4].spanLeft).toBeTrue();
    });

    it('Merge table after a table with more columns', () => {
        const target = createContentModelDocument();
        const targetTable = createTable(1);
        const paragraph = createParagraph();
        const targetRow = {
            cells: [createTableCell(), createTableCell(), createTableCell()],
            format: {},
            height: 0,
        };

        targetTable.rows = [targetRow];
        paragraph.segments.push(createSelectionMarker());
        target.blocks.push(targetTable, paragraph);

        const source = createContentModelDocument();
        const sourceTable = createTable(1);
        const sourceRow = {
            cells: [
                createTableCell(),
                createTableCell(),
                createTableCell(),
                createTableCell(),
                createTableCell(),
            ],
            format: {},
            height: 0,
        };

        sourceTable.rows = [sourceRow];
        source.blocks.push(sourceTable);

        mergeModel(target, source, undefined, {
            mergeTable: true,
        });

        expect(target.blocks).toEqual([targetTable, paragraph]);
        expect(targetTable.rows).toEqual([targetRow, sourceRow]);
        expect(targetRow.cells.length).toBe(5);
        expect(targetRow.cells[3].spanLeft).toBeTrue();
        expect(targetRow.cells[4].spanLeft).toBeTrue();
    });

    // #region preferTarget

    it('Use customized insert position', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const para1 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const marker1 = createSelectionMarker();
        const marker2 = createSelectionMarker({ fontSize: '10pt' });
        const marker3 = createSelectionMarker();

        para1.segments.push(marker1, text1, marker2, text2, marker3);
        majorModel.blocks.push(para1);

        const newPara = createParagraph();
        const newText = createText('new text');

        newPara.segments.push(newText);
        sourceModel.blocks.push(newPara);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                insertPosition: {
                    marker: marker2,
                    paragraph: para1,
                    path: [majorModel],
                },
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
                {
                    segmentType: 'Text',
                    text: 'test1',
                    format: {},
                },
                {
                    segmentType: 'Text',
                    text: 'new text',
                    format: {},
                },
                marker2,
                {
                    segmentType: 'Text',
                    text: 'test2',
                    format: {},
                },
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });
        expect(result).toEqual({
            marker: marker2,
            paragraph,
            path: [majorModel],
        });
    });

    it('Merge with default format paragraph and paragraph with decorator, preferTarget', () => {
        const MockedFormat = {
            fontFamily: 'Target',
            fontWeight: 'Target',
            italic: 'Target',
            underline: 'Target',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {
                                fontFamily: 'sourceFontFamily',
                                italic: true,
                                underline: true,
                                fontSize: 'sourcefontSize',
                            },
                        },
                    ],
                    format: {},
                    decorator: {
                        tagName: 'h1',
                        format: {
                            fontWeight: 'sourceDecoratorFontWeight',
                            fontSize: 'sourceDecoratorFontSize',
                            fontFamily: 'sourceDecoratorFontName',
                        },
                    },
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'preferTarget',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        fontFamily: 'Target',
                        fontWeight: 'Target',
                        italic: 'Target' as any,
                        underline: 'Target' as any,
                        fontSize: 'sourcefontSize',
                    },
                },
                marker,
            ],
            format: {},
            decorator: {
                tagName: 'h1',
                format: {
                    fontWeight: 'sourceDecoratorFontWeight',
                    fontSize: 'sourceDecoratorFontSize',
                    fontFamily: 'sourceDecoratorFontName',
                },
            },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Table + Paragraph', () => {
        const majorModel = createContentModelDocument();
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Table',
                    rows: [
                        {
                            height: 22,
                            format: {},
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                            ],
                        },
                    ],
                    format: {
                        useBorderBox: true,
                        borderCollapse: true,
                    },
                    widths: [120, 120, 120],
                    dataset: {
                        editingInfo:
                            '{"topBorderColor":"#ABABAB","bottomBorderColor":"#ABABAB","verticalBorderColor":"#ABABAB","hasHeaderRow":false,"hasFirstColumn":false,"hasBandedRows":false,"hasBandedColumns":false,"bgColorEven":null,"bgColorOdd":"#ABABAB20","headerRowColor":"#ABABAB","tableBorderFormat":0}',
                    },
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: 'black',
                                fontWeight: 'bold',
                            },
                        },
                    ],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'preferTarget',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'Test',
                    format: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: 'black',
                        fontWeight: 'bold',
                    },
                },
                marker,
            ],
            format: {},
            segmentFormat: { fontFamily: 'Calibri', fontSize: '11pt', textColor: 'black' },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Table',
                    rows: [
                        {
                            height: 22,
                            format: {},
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                            ],
                        },
                    ],
                    format: {
                        useBorderBox: true,
                        borderCollapse: true,
                    },
                    widths: [120, 120, 120],
                    dataset: {
                        editingInfo:
                            '{"topBorderColor":"#ABABAB","bottomBorderColor":"#ABABAB","verticalBorderColor":"#ABABAB","hasHeaderRow":false,"hasFirstColumn":false,"hasBandedRows":false,"hasBandedColumns":false,"bgColorEven":null,"bgColorOdd":"#ABABAB20","headerRowColor":"#ABABAB","tableBorderFormat":0}',
                    },
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Image', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newImages: [],
            newEntities: [],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'preferTarget',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                newImage,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [newImage],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge two Images', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const newImage1: ContentModelImage = {
            segmentType: 'Image',
            src: 'test1',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage, newImage1],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newImages: [],
            newEntities: [],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'preferTarget',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                newImage,
                newImage1,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [newImage, newImage1],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge into a paragraph with image', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const image: ContentModelImage = {
            segmentType: 'Image',
            src: 'test1',
            format: {},
            dataset: {},
        };
        const marker = createSelectionMarker();

        para1.segments.push(image, marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newEntities: [],
            newImages: [image],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'preferTarget',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                image,
                newImage,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [image, newImage],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Link Format with preferTarget option', () => {
        const newTarget: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: '#000000',
                            },
                        },
                    ],
                    segmentFormat: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: '#000000',
                    },
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {
                fontFamily: 'Calibri',
                fontSize: '11pt',
                textColor: '#000000',
            },
        };
        const mergeLinkSourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Work Item 222824',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                underline: true,
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                            link: {
                                format: {
                                    underline: true,
                                    href: 'https://www.bing.com',
                                    anchorClass: 'bolt-link',
                                    textColor:
                                        'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                    backgroundColor: 'rgb(32, 31, 30)',
                                    borderRadius: '2px',
                                    textAlign: 'start',
                                },
                                dataset: {},
                            },
                        },
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'rgb(255, 255, 255)',
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                        },
                    ],
                    format: {},
                    isImplicit: true,
                    segmentFormat: {
                        fontFamily:
                            '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                        fontSize: '14px',
                    },
                },
            ],
        };
        mergeModel(newTarget, mergeLinkSourceModel, undefined, {
            mergeFormat: 'preferTarget',
        });

        const para = newTarget.blocks[0] as ContentModelParagraph;
        expect(para.segments[0].link).toEqual({
            format: {
                href: 'https://www.bing.com',
                anchorClass: 'bolt-link',
                borderRadius: '2px',
                textAlign: 'start',
                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                backgroundColor: 'rgb(32, 31, 30)',
                underline: true,
            },
            dataset: {},
        });
    });

    it('Merge Link Format with preferTarget option 2', () => {
        const targetModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: '#000000',
                            },
                        },
                    ],
                    segmentFormat: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: '#000000',
                    },
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {
                fontFamily: 'Calibri',
                fontSize: '11pt',
                textColor: '#000000',
            },
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Work Item 222824',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                underline: true,
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                            link: {
                                format: {
                                    underline: true,
                                    href: 'https://www.bing.com',
                                    anchorClass: 'bolt-link',
                                    textColor:
                                        'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                    backgroundColor: 'rgb(32, 31, 30)',
                                    borderRadius: '2px',
                                    textAlign: 'start',
                                },
                                dataset: {},
                            },
                        },
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'rgb(255, 255, 255)',
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                        },
                    ],
                    format: {},
                    isImplicit: true,
                    segmentFormat: {
                        fontFamily:
                            '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                        fontSize: '14px',
                    },
                },
            ],
        };

        mergeModel(targetModel, sourceModel, undefined, {
            mergeFormat: 'preferTarget',
        });

        const para = targetModel.blocks[0] as ContentModelParagraph;
        expect(para.segments[0].link).toEqual({
            format: {
                href: 'https://www.bing.com',
                anchorClass: 'bolt-link',
                borderRadius: '2px',
                textAlign: 'start',
                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                underline: true,
                backgroundColor: 'rgb(32, 31, 30)',
            },
            dataset: {},
        });
    });
    // #endregion

    // #region preferSource

    it('Use customized insert position', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const para1 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const marker1 = createSelectionMarker();
        const marker2 = createSelectionMarker({ fontSize: '10pt' });
        const marker3 = createSelectionMarker();

        para1.segments.push(marker1, text1, marker2, text2, marker3);
        majorModel.blocks.push(para1);

        const newPara = createParagraph();
        const newText = createText('new text');

        newPara.segments.push(newText);
        sourceModel.blocks.push(newPara);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                insertPosition: {
                    marker: marker2,
                    paragraph: para1,
                    path: [majorModel],
                },
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
                {
                    segmentType: 'Text',
                    text: 'test1',
                    format: {},
                },
                {
                    segmentType: 'Text',
                    text: 'new text',
                    format: {},
                },
                marker2,
                {
                    segmentType: 'Text',
                    text: 'test2',
                    format: {},
                },
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });
        expect(result).toEqual({
            marker: marker2,
            paragraph,
            path: [majorModel],
        });
    });

    it('Merge with default format paragraph and paragraph with decorator, preferSource', () => {
        const MockedFormat = {
            fontFamily: 'mocked',
            fontWeight: 'ToBeRemoved',
            italic: 'ToBeRemoved',
            underline: 'ToBeRemoved',
        } as any;
        const majorModel = createContentModelDocument(MockedFormat);
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {
                                fontFamily: 'sourceFontFamily',
                                italic: true,
                                underline: true,
                                fontSize: 'sourcefontSize',
                            },
                        },
                    ],
                    format: {},
                    decorator: {
                        tagName: 'h1',
                        format: {
                            fontWeight: 'sourceDecoratorFontWeight',
                            fontSize: 'sourceDecoratorFontSize',
                            fontFamily: 'sourceDecoratorFontName',
                        },
                    },
                },
            ],
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'preferSource',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'test',
                    format: {
                        fontWeight: 'sourceDecoratorFontWeight',
                        italic: true,
                        underline: true,
                        fontFamily: 'sourceFontFamily',
                        fontSize: 'sourcefontSize',
                    },
                },
                marker,
            ],
            format: {},
            decorator: {
                tagName: 'h1',
                format: {
                    fontWeight: 'sourceDecoratorFontWeight',
                    fontSize: 'sourceDecoratorFontSize',
                    fontFamily: 'sourceDecoratorFontName',
                },
            },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
            format: MockedFormat,
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Table + Paragraph', () => {
        const majorModel = createContentModelDocument();
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Table',
                    rows: [
                        {
                            height: 22,
                            format: {},
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                            ],
                        },
                    ],
                    format: {
                        useBorderBox: true,
                        borderCollapse: true,
                    },
                    widths: [120, 120, 120],
                    dataset: {
                        editingInfo:
                            '{"topBorderColor":"#ABABAB","bottomBorderColor":"#ABABAB","verticalBorderColor":"#ABABAB","hasHeaderRow":false,"hasFirstColumn":false,"hasBandedRows":false,"hasBandedColumns":false,"bgColorEven":null,"bgColorOdd":"#ABABAB20","headerRowColor":"#ABABAB","tableBorderFormat":0}',
                    },
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: 'black',
                                fontWeight: 'bold',
                            },
                        },
                    ],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const result = mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeFormat: 'preferSource',
            }
        );

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                {
                    segmentType: 'Text',
                    text: 'Test',
                    format: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: 'black',
                        fontWeight: 'bold',
                    },
                },
                marker,
            ],
            format: {},
            segmentFormat: { fontFamily: 'Calibri', fontSize: '11pt', textColor: 'black' },
        };

        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Table',
                    rows: [
                        {
                            height: 22,
                            format: {},
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [
                                        {
                                            blockType: 'Paragraph',
                                            segments: [
                                                {
                                                    segmentType: 'Br',
                                                    format: {},
                                                },
                                            ],
                                            format: {},
                                            isImplicit: true,
                                        },
                                    ],
                                    format: {
                                        borderTop: '1px solid rgb(171, 171, 171)',
                                        borderRight: '1px solid rgb(171, 171, 171)',
                                        borderBottom: '1px solid rgb(171, 171, 171)',
                                        borderLeft: '1px solid rgb(171, 171, 171)',
                                        width: '120px',
                                        height: '22px',
                                        useBorderBox: true,
                                    },
                                    spanLeft: false,
                                    spanAbove: false,
                                    isHeader: false,
                                    dataset: {},
                                },
                            ],
                        },
                    ],
                    format: {
                        useBorderBox: true,
                        borderCollapse: true,
                    },
                    widths: [120, 120, 120],
                    dataset: {
                        editingInfo:
                            '{"topBorderColor":"#ABABAB","bottomBorderColor":"#ABABAB","verticalBorderColor":"#ABABAB","hasHeaderRow":false,"hasFirstColumn":false,"hasBandedRows":false,"hasBandedColumns":false,"bgColorEven":null,"bgColorOdd":"#ABABAB20","headerRowColor":"#ABABAB","tableBorderFormat":0}',
                    },
                },
                paragraph,
            ],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Image', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newImages: [],
            newEntities: [],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'preferSource',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                newImage,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [newImage],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge two Images', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const newImage1: ContentModelImage = {
            segmentType: 'Image',
            src: 'test1',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage, newImage1],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const marker = createSelectionMarker();

        para1.segments.push(marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newImages: [],
            newEntities: [],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'preferSource',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                newImage,
                newImage1,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [newImage, newImage1],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge into a paragraph with image', () => {
        const majorModel = createContentModelDocument();
        const newImage: ContentModelImage = {
            segmentType: 'Image',
            src: 'test',
            format: {},
            dataset: {},
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [newImage],
                    format: {},
                },
            ],
            format: {},
        };
        const para1 = createParagraph();
        const image: ContentModelImage = {
            segmentType: 'Image',
            src: 'test1',
            format: {},
            dataset: {},
        };
        const marker = createSelectionMarker();

        para1.segments.push(image, marker);
        majorModel.blocks.push(para1);

        const context: FormatContentModelContext = {
            deletedEntities: [],
            newEntities: [],
            newImages: [image],
        };

        const result = mergeModel(majorModel, sourceModel, context, {
            mergeFormat: 'preferSource',
        });

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [
                image,
                newImage,
                {
                    segmentType: 'SelectionMarker',
                    isSelected: true,
                    format: {},
                },
            ],
            format: {},
        };
        expect(majorModel).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(context).toEqual({
            deletedEntities: [],
            newEntities: [],
            newImages: [image, newImage],
        });
        expect(result).toEqual({
            marker,
            paragraph,
            path: [majorModel],
            tableContext: undefined,
        });
    });

    it('Merge Link Format with preferSource option', () => {
        const newTarget: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: '#000000',
                            },
                        },
                    ],
                    segmentFormat: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: '#000000',
                    },
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {
                fontFamily: 'Calibri',
                fontSize: '11pt',
                textColor: '#000000',
            },
        };
        const mergeLinkSourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Work Item 222824',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                underline: true,
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                            link: {
                                format: {
                                    underline: true,
                                    href: 'https://www.bing.com',
                                    anchorClass: 'bolt-link',
                                    textColor:
                                        'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                    backgroundColor: 'rgb(32, 31, 30)',
                                    borderRadius: '2px',
                                    textAlign: 'start',
                                },
                                dataset: {},
                            },
                        },
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'rgb(255, 255, 255)',
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                        },
                    ],
                    format: {},
                    isImplicit: true,
                    segmentFormat: {
                        fontFamily:
                            '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                        fontSize: '14px',
                    },
                },
            ],
        };
        mergeModel(newTarget, mergeLinkSourceModel, undefined, {
            mergeFormat: 'preferSource',
        });

        const para = newTarget.blocks[0] as ContentModelParagraph;
        expect(para.segments[0].link).toEqual({
            format: {
                href: 'https://www.bing.com',
                anchorClass: 'bolt-link',
                borderRadius: '2px',
                textAlign: 'start',
                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                backgroundColor: 'rgb(32, 31, 30)',
                underline: true,
            },
            dataset: {},
        });
    });

    it('Merge Link Format with preferSource option 2', () => {
        const targetModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    segments: [
                        {
                            isSelected: true,
                            segmentType: 'SelectionMarker',
                            format: {
                                fontFamily: 'Calibri',
                                fontSize: '11pt',
                                textColor: '#000000',
                            },
                        },
                    ],
                    segmentFormat: {
                        fontFamily: 'Calibri',
                        fontSize: '11pt',
                        textColor: '#000000',
                    },
                    blockType: 'Paragraph',
                    format: {},
                },
            ],
            format: {
                fontFamily: 'Calibri',
                fontSize: '11pt',
                textColor: '#000000',
            },
        };
        const sourceModel: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'Work Item 222824',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                underline: true,
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                            link: {
                                format: {
                                    underline: true,
                                    href: 'https://www.bing.com',
                                    anchorClass: 'bolt-link',
                                    textColor:
                                        'var(--communication-foreground,rgba(0, 90, 158, 1))',
                                    backgroundColor: 'rgb(32, 31, 30)',
                                    borderRadius: '2px',
                                    textAlign: 'start',
                                },
                                dataset: {},
                            },
                        },
                        {
                            segmentType: 'Text',
                            text: 'Test',
                            format: {
                                fontFamily:
                                    '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                                fontSize: '14px',
                                textColor: 'rgb(255, 255, 255)',
                                italic: false,
                                backgroundColor: 'rgb(32, 31, 30)',
                            },
                        },
                    ],
                    format: {},
                    isImplicit: true,
                    segmentFormat: {
                        fontFamily:
                            '"Segoe UI VSS (Regular)", "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, "Helvetica Neue", Helvetica, Ubuntu, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
                        fontSize: '14px',
                    },
                },
            ],
        };

        mergeModel(targetModel, sourceModel, undefined, {
            mergeFormat: 'preferSource',
        });

        const para = targetModel.blocks[0] as ContentModelParagraph;
        expect(para.segments[0].link).toEqual({
            format: {
                href: 'https://www.bing.com',
                anchorClass: 'bolt-link',
                borderRadius: '2px',
                textAlign: 'start',
                textColor: 'var(--communication-foreground,rgba(0, 90, 158, 1))',
                underline: true,
                backgroundColor: 'rgb(32, 31, 30)',
            },
            dataset: {},
        });
    });

    // #endregion

    // #region Merge table with spanLeft and spanAbove

    it('table to table, merge table with spanLeft cell - should skip span cells', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        // Create a 2x3 table where columns 1-2 are merged (spanLeft)
        // Selection is in cell12 (which is spanLeft, part of merged cell01-02)
        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(true, false, false, { backgroundColor: '02' }); // spanLeft
        const cell03 = createTableCell(false, false, false, { backgroundColor: '03' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const cell12 = createTableCell(true, false, false, { backgroundColor: '12' }); // spanLeft
        const cell13 = createTableCell(false, false, false, { backgroundColor: '13' });
        const table1 = createTable(2);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell12.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell01, cell02, cell03] },
            { format: {}, height: 0, cells: [cell11, cell12, cell13] },
        ];

        majorModel.blocks.push(table1);

        // Source table has 2 cells - they should be placed at positions 1 and 2 (skipping span)
        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell(false, false, false, { backgroundColor: 'n11' });
        const newCell12 = createTableCell(false, false, false, { backgroundColor: 'n12' });
        const newTable1 = createTable(1);

        newPara1.segments.push(newText1);
        newCell11.blocks.push(newPara1);
        newTable1.rows = [{ format: {}, height: 0, cells: [newCell11, newCell12] }];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const table = majorModel.blocks[0] as ContentModelTable;

        // The first new cell should replace cell12 (at index 1), second should go to index 2
        expect(table.rows[1].cells[1]).toBe(newCell11);
        expect(table.rows[1].cells[2]).toBe(newCell12);
        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
    });

    it('table to table, merge table with spanAbove cell - should skip span cells', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        // Create a 3x2 table where rows 0-1 are merged (spanAbove) at column 1
        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(false, false, false, { backgroundColor: '02' });
        const cell11 = createTableCell(false, true, false, { backgroundColor: '11' }); // spanAbove
        const cell12 = createTableCell(false, true, false, { backgroundColor: '12' }); // spanAbove
        const cell21 = createTableCell(false, false, false, { backgroundColor: '21' });
        const cell22 = createTableCell(false, false, false, { backgroundColor: '22' });
        const table1 = createTable(3);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell12.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell01, cell02] },
            { format: {}, height: 0, cells: [cell11, cell12] },
            { format: {}, height: 0, cells: [cell21, cell22] },
        ];

        majorModel.blocks.push(table1);

        // Source table has 2 rows - they should be placed at row 1 and 2 (skipping spanAbove)
        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell(false, false, false, { backgroundColor: 'n11' });
        const newCell21 = createTableCell(false, false, false, { backgroundColor: 'n21' });
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell11.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell11] },
            { format: {}, height: 0, cells: [newCell21] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const table = majorModel.blocks[0] as ContentModelTable;

        // First new cell should replace cell12 at row 1, second should go to row 2
        expect(table.rows[1].cells[1]).toBe(newCell11);
        expect(table.rows[2].cells[1]).toBe(newCell21);
        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
    });

    it('table to table, merge 2x2 table into cell with spanLeft - should expand and skip spans', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        // Create a 2x3 table where columns 1-2 are merged (spanLeft)
        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(true, false, false, { backgroundColor: '02' }); // spanLeft
        const cell03 = createTableCell(false, false, false, { backgroundColor: '03' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const cell12 = createTableCell(true, false, false, { backgroundColor: '12' }); // spanLeft
        const cell13 = createTableCell(false, false, false, { backgroundColor: '13' });
        const table1 = createTable(2);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell12.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell01, cell02, cell03] },
            { format: {}, height: 0, cells: [cell11, cell12, cell13] },
        ];

        majorModel.blocks.push(table1);

        // Source table is 2x2
        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell(false, false, false, { backgroundColor: 'n11' });
        const newCell12 = createTableCell(false, false, false, { backgroundColor: 'n12' });
        const newCell21 = createTableCell(false, false, false, { backgroundColor: 'n21' });
        const newCell22 = createTableCell(false, false, false, { backgroundColor: 'n22' });
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell11.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell11, newCell12] },
            { format: {}, height: 0, cells: [newCell21, newCell22] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const table = majorModel.blocks[0] as ContentModelTable;

        // New cells should be placed correctly, skipping the spanLeft cell
        expect(table.rows[1].cells[1]).toBe(newCell11);
        expect(table.rows[1].cells[2]).toBe(newCell12);
        // Second row of pasted table should go to row 2
        expect(table.rows.length).toBe(3);
        expect(table.rows[2].cells[1]).toBe(newCell21);
        expect(table.rows[2].cells[2]).toBe(newCell22);
        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
    });

    it('table to table, merge 2x2 table into cell with spanAbove - should expand and skip spans', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        // Create a 3x2 table where rows 0-1 are merged (spanAbove) at column 1
        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(false, false, false, { backgroundColor: '02' });
        const cell11 = createTableCell(false, true, false, { backgroundColor: '11' }); // spanAbove
        const cell12 = createTableCell(false, true, false, { backgroundColor: '12' }); // spanAbove
        const cell21 = createTableCell(false, false, false, { backgroundColor: '21' });
        const cell22 = createTableCell(false, false, false, { backgroundColor: '22' });
        const table1 = createTable(3);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell12.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell01, cell02] },
            { format: {}, height: 0, cells: [cell11, cell12] },
            { format: {}, height: 0, cells: [cell21, cell22] },
        ];

        majorModel.blocks.push(table1);

        // Source table is 2x2
        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell11 = createTableCell(false, false, false, { backgroundColor: 'n11' });
        const newCell12 = createTableCell(false, false, false, { backgroundColor: 'n12' });
        const newCell21 = createTableCell(false, false, false, { backgroundColor: 'n21' });
        const newCell22 = createTableCell(false, false, false, { backgroundColor: 'n22' });
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell11.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell11, newCell12] },
            { format: {}, height: 0, cells: [newCell21, newCell22] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const table = majorModel.blocks[0] as ContentModelTable;

        // New cells should be placed correctly, skipping the spanAbove cell
        // Table should have expanded to 3 columns
        expect(table.rows[0].cells.length).toBe(3);
        expect(table.rows[1].cells[1]).toBe(newCell11);
        expect(table.rows[1].cells[2]).toBe(newCell12);
        expect(table.rows[2].cells[1]).toBe(newCell21);
        expect(table.rows[2].cells[2]).toBe(newCell22);
        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
    });

    it('table to table, merge table where source has spanAbove cells - should use logical offsets', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        // Create a simple 3x3 target table with selection in cell [2,2]
        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell00 = createTableCell(false, false, false, { backgroundColor: '00' });
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(false, false, false, { backgroundColor: '02' });
        const cell10 = createTableCell(false, false, false, { backgroundColor: '10' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const cell12 = createTableCell(false, false, false, { backgroundColor: '12' });
        const cell20 = createTableCell(false, false, false, { backgroundColor: '20' });
        const cell21 = createTableCell(false, false, false, { backgroundColor: '21' });
        const cell22 = createTableCell(false, false, false, { backgroundColor: '22' });
        const table1 = createTable(3);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell22.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell00, cell01, cell02] },
            { format: {}, height: 0, cells: [cell10, cell11, cell12] },
            { format: {}, height: 0, cells: [cell20, cell21, cell22] },
        ];

        majorModel.blocks.push(table1);

        // Source table has 5 physical rows but only 2 logical rows due to spanAbove
        // Row 0: actual content cells
        // Rows 1-3: spanAbove cells (continuation of vertical merge)
        // Row 4: actual content cells
        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell00 = createTableCell(false, false, false, { backgroundColor: 'n00' });
        const newCell01 = createTableCell(false, false, false, { backgroundColor: 'n01' });
        // Rows with spanAbove (part of vertical merge from row 0)
        const newCell10 = createTableCell(false, true, false, { backgroundColor: 'n10' }); // spanAbove
        const newCell11 = createTableCell(false, true, false, { backgroundColor: 'n11' }); // spanAbove
        const newCell20 = createTableCell(false, true, false, { backgroundColor: 'n20' }); // spanAbove
        const newCell21 = createTableCell(false, true, false, { backgroundColor: 'n21' }); // spanAbove
        const newCell30 = createTableCell(false, true, false, { backgroundColor: 'n30' }); // spanAbove
        const newCell31 = createTableCell(false, true, false, { backgroundColor: 'n31' }); // spanAbove
        // Row 4: actual content cells (second logical row)
        const newCell40 = createTableCell(false, false, false, { backgroundColor: 'n40' });
        const newCell41 = createTableCell(false, false, false, { backgroundColor: 'n41' });
        const newTable1 = createTable(5);

        newPara1.segments.push(newText1);
        newCell00.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell00, newCell01] },
            { format: {}, height: 0, cells: [newCell10, newCell11] },
            { format: {}, height: 0, cells: [newCell20, newCell21] },
            { format: {}, height: 0, cells: [newCell30, newCell31] },
            { format: {}, height: 0, cells: [newCell40, newCell41] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        // Main test: this should not crash when pasting table with spanAbove cells
        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const table = majorModel.blocks[0] as ContentModelTable;

        // Target table: started with 3 rows × 3 cols
        // Source table: 5 rows × 2 cols, pasting at row 2, col 2
        // getTargetColIndex(table, 2, 2, 2) = 4, extraCols = 4 - 3 = 1 → 4 cols
        // getTargetRowIndex(table, 2, 5, 2) = 7, extraRows = 7 - 3 = 4 → 7 rows
        expect(table.rows.length).toEqual(7);
        expect(table.rows[0].cells.length).toEqual(4);

        // Verify first row of source table was placed correctly at target [2,2]
        // logicalRowOffsets[0] = 0, so targetRowIndex = getTargetRowIndex(table, 2, 0, 2) = 2
        // logicalColOffsets[0] = 0, so targetColIndex = getTargetColIndex(table, 2, 2, 0) = 2
        expect(table.rows[2].cells[2]).toEqual(newCell00);

        // Second column of first row goes to col 3
        // logicalColOffsets[1] = 1, so targetColIndex = getTargetColIndex(table, 2, 2, 1) = 3
        expect(table.rows[2].cells[3]).toEqual(newCell01);

        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
    });

    it('table to table, merge table where source has spanLeft cells - should use logical offsets', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        // Create a simple 2x3 target table with selection in cell [1,1]
        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell00 = createTableCell(false, false, false, { backgroundColor: '00' });
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell02 = createTableCell(false, false, false, { backgroundColor: '02' });
        const cell10 = createTableCell(false, false, false, { backgroundColor: '10' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const cell12 = createTableCell(false, false, false, { backgroundColor: '12' });
        const table1 = createTable(2);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell11.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell00, cell01, cell02] },
            { format: {}, height: 0, cells: [cell10, cell11, cell12] },
        ];

        majorModel.blocks.push(table1);

        // Source table has 4 physical columns but only 2 logical columns due to spanLeft
        // Col 0: actual content cell
        // Cols 1-2: spanLeft cells (continuation of horizontal merge)
        // Col 3: actual content cell
        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell00 = createTableCell(false, false, false, { backgroundColor: 'n00' });
        const newCell01 = createTableCell(true, false, false, { backgroundColor: 'n01' }); // spanLeft
        const newCell02 = createTableCell(true, false, false, { backgroundColor: 'n02' }); // spanLeft
        const newCell03 = createTableCell(false, false, false, { backgroundColor: 'n03' });
        const newTable1 = createTable(1);

        newPara1.segments.push(newText1);
        newCell00.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell00, newCell01, newCell02, newCell03] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        // Main test: this should not crash when pasting table with spanLeft cells
        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const table = majorModel.blocks[0] as ContentModelTable;

        // Target table: started with 2 rows × 3 cols
        // Source table: 1 row × 4 cols, pasting at row 1, col 1
        // getTargetColIndex(table, 1, 1, 4) = 5, extraCols = 5 - 3 = 2 → 5 cols
        // getTargetRowIndex(table, 1, 1, 1) = 2, extraRows = 2 - 2 = 0 → 2 rows
        expect(table.rows.length).toEqual(2);
        expect(table.rows[0].cells.length).toEqual(5);

        // Verify first cell of source table was placed correctly at target [1,1]
        // logicalColOffsets = [0, 1, 1, 1] for source cols [0, 1, 2, 3]
        expect(table.rows[1].cells[1]).toEqual(newCell00);

        // When spanLeft cells from source are placed in target, getTargetColIndex
        // sees them as span cells on subsequent iterations and skips over them:
        // j=1: offset=1, col 1->2 (newCell01 placed, has spanLeft=true)
        // j=2: offset=1, col 1->2 (spanLeft)->3 (newCell02 placed, has spanLeft=true)
        // j=3: offset=1, col 1->2 (spanLeft)->3 (spanLeft)->4 (newCell03 placed)
        expect(table.rows[1].cells[2]).toEqual(newCell01);
        expect(table.rows[1].cells[3]).toEqual(newCell02);
        expect(table.rows[1].cells[4]).toEqual(newCell03);

        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
    });

    it('table to table, merge source table with spanAbove cells - should reset spanAbove on merged cells', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();

        // Create a simple 2x2 target table with selection in cell [0,0]
        const para1 = createParagraph();
        const text1 = createText('test1');
        const cell00 = createTableCell(false, false, false, { backgroundColor: '00' });
        const cell01 = createTableCell(false, false, false, { backgroundColor: '01' });
        const cell10 = createTableCell(false, false, false, { backgroundColor: '10' });
        const cell11 = createTableCell(false, false, false, { backgroundColor: '11' });
        const table1 = createTable(2);

        para1.segments.push(text1);
        text1.isSelected = true;
        cell00.blocks.push(para1);
        table1.rows = [
            { format: {}, height: 0, cells: [cell00, cell01] },
            { format: {}, height: 0, cells: [cell10, cell11] },
        ];

        majorModel.blocks.push(table1);

        // Source table is 2x2 where the second row cells are vertically merged (spanAbove)
        const newPara1 = createParagraph();
        const newText1 = createText('newText1');
        const newCell00 = createTableCell(false, false, false, { backgroundColor: 'n00' });
        const newCell01 = createTableCell(false, false, false, { backgroundColor: 'n01' });
        const newCell10 = createTableCell(false, true, false, { backgroundColor: 'n10' }); // spanAbove
        const newCell11 = createTableCell(false, true, false, { backgroundColor: 'n11' }); // spanAbove
        const newTable1 = createTable(2);

        newPara1.segments.push(newText1);
        newCell00.blocks.push(newPara1);
        newTable1.rows = [
            { format: {}, height: 0, cells: [newCell00, newCell01] },
            { format: {}, height: 0, cells: [newCell10, newCell11] },
        ];

        sourceModel.blocks.push(newTable1);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            {
                mergeTable: true,
            }
        );

        const table = majorModel.blocks[0] as ContentModelTable;

        // Target stays 2x2, all source cells are placed one-to-one
        expect(table.rows.length).toEqual(2);
        expect(table.rows[0].cells.length).toEqual(2);

        expect(table.rows[0].cells[0]).toBe(newCell00);
        expect(table.rows[0].cells[1]).toBe(newCell01);
        expect(table.rows[1].cells[0]).toBe(newCell10);
        expect(table.rows[1].cells[1]).toBe(newCell11);

        // The spanAbove flag from the source table must be reset so the merged cells
        // become standalone cells instead of continuations of a vertical merge
        expect(newCell10.spanAbove).toBe(false);
        expect(newCell11.spanAbove).toBe(false);
        expect(newCell00.spanAbove).toBe(false);
        expect(newCell01.spanAbove).toBe(false);

        expect(normalizeTable.normalizeTable).toHaveBeenCalledTimes(1);
    });

    it('table to table, new row should preserve spanLeft cells from the row above', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const table = createTable(3);
        const selectedParagraph = createParagraph();
        const selectedText = createText('selected');

        selectedText.isSelected = true;
        selectedParagraph.segments.push(selectedText);
        table.rows = [
            {
                format: {},
                height: 0,
                cells: [
                    createTableCell(),
                    createTableCell(),
                    createTableCell(),
                    createTableCell(),
                    createTableCell(),
                ],
            },
            {
                format: {},
                height: 0,
                cells: [
                    createTableCell(),
                    createTableCell(true),
                    createTableCell(),
                    createTableCell(),
                    createTableCell(),
                ],
            },
            {
                format: {},
                height: 0,
                cells: [
                    createTableCell(),
                    createTableCell(true),
                    createTableCell(),
                    createTableCell(),
                    createTableCell(),
                ],
            },
        ];
        table.rows[2].cells[4].blocks.push(selectedParagraph);
        majorModel.blocks.push(table);

        const sourceTable = createTable(2);
        sourceTable.rows[0].cells = [createTableCell()];
        sourceTable.rows[1].cells = [createTableCell()];
        sourceModel.blocks.push(sourceTable);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            { mergeTable: true }
        );

        expect(table.rows.length).toBe(4);
        expect(table.rows[3].cells[1].spanLeft).toBe(true);
    });

    it('table to table, new column should preserve spanAbove cells from the column to the left', () => {
        const majorModel = createContentModelDocument();
        const sourceModel = createContentModelDocument();
        const table = createTable(2);
        const selectedParagraph = createParagraph();
        const selectedText = createText('selected');

        selectedText.isSelected = true;
        selectedParagraph.segments.push(selectedText);
        table.rows = [
            {
                format: {},
                height: 0,
                cells: [createTableCell(), createTableCell()],
            },
            {
                format: {},
                height: 0,
                cells: [createTableCell(), createTableCell(false, true)],
            },
        ];
        table.rows[0].cells[1].blocks.push(selectedParagraph);
        majorModel.blocks.push(table);

        const sourceTable = createTable(1);
        sourceTable.rows[0].cells = [createTableCell(), createTableCell()];
        sourceModel.blocks.push(sourceTable);

        spyOn(applyTableFormat, 'applyTableFormat');
        spyOn(normalizeTable, 'normalizeTable');

        mergeModel(
            majorModel,
            sourceModel,
            { newEntities: [], deletedEntities: [], newImages: [] },
            { mergeTable: true }
        );

        expect(table.rows[0].cells.length).toBe(3);
        expect(table.rows[1].cells[2].spanAbove).toBe(true);
    });

    // #endregion
});
