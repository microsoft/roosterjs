import * as splitSelectedParagraphByBrModule from '../../../lib/modelApi/block/splitSelectedParagraphByBr';
import { ContentModelBlockFormat } from 'roosterjs-content-model-types';
import { setModelAlignment } from '../../../lib/modelApi/block/setModelAlignment';
import {
    contentModelToDom,
    createContentModelDocument,
    createDivider,
    createListItem,
    createListLevel,
    createModelToDomContext,
    createParagraph as originalCreateParagraph,
    createTable,
    createTableCell,
    createText,
} from 'roosterjs-content-model-dom';

describe('align divider', () => {
    let parent: HTMLDivElement;

    beforeEach(() => {
        parent = document.createElement('div');
        parent.style.width = '400px';
        document.body.appendChild(parent);
    });

    afterEach(() => {
        parent.remove();
    });

    (['hr', 'div'] as const).forEach(tagName => {
        ([undefined, 'ltr', 'rtl'] as const).forEach(direction => {
            (['left', 'center', 'right'] as const).forEach(alignment => {
                it(`align ${tagName} ${alignment} in ${direction || 'default'} direction`, () => {
                    const model = createContentModelDocument();
                    const divider = createDivider(tagName, {
                        direction,
                        display: 'block',
                        width: '50%',
                        marginTop: '10px',
                        marginLeft: '20px',
                        marginRight: '30px',
                    });
                    const unselectedDivider = createDivider(tagName);

                    divider.isSelected = true;
                    model.blocks.push(divider, unselectedDivider);

                    const result = setModelAlignment(model, alignment);
                    const alignLeft =
                        direction === 'rtl' ? alignment === 'right' : alignment === 'left';
                    const alignRight =
                        direction === 'rtl' ? alignment === 'left' : alignment === 'right';

                    expect(result).toBeTrue();
                    expect(divider.format).toEqual({
                        direction,
                        display: 'block',
                        width: '50%',
                        marginTop: '10px',
                        marginLeft: alignLeft ? '' : 'auto',
                        marginRight: alignRight ? '' : 'auto',
                    });
                    expect(divider.isSelected).toBeTrue();
                    expect(unselectedDivider.format).toEqual({});

                    parent.dir = direction || 'ltr';
                    contentModelToDom(document, parent, model, createModelToDomContext());

                    const element = parent.firstElementChild as HTMLElement;
                    const rect = element.getBoundingClientRect();
                    const availableSpace = parent.clientWidth - rect.width;
                    const expectedOffset = alignLeft
                        ? 0
                        : alignRight
                        ? availableSpace
                        : availableSpace / 2;

                    expect(element.style.display).toBe('block');
                    expect(element.style.marginLeft).toBe(alignLeft ? '0px' : 'auto');
                    expect(element.style.marginRight).toBe(alignRight ? '0px' : 'auto');
                    expect(rect.left - parent.getBoundingClientRect().left).toBeCloseTo(
                        expectedOffset,
                        1
                    );
                });
            });
        });

        it(`does not align an unselected ${tagName}`, () => {
            const model = createContentModelDocument();
            const divider = createDivider(tagName);

            model.blocks.push(divider);

            expect(setModelAlignment(model, 'center')).toBeFalse();
            expect(divider.format).toEqual({});
        });

        it(`preserves ${tagName} margins when justifying`, () => {
            const model = createContentModelDocument();
            const divider = createDivider(tagName, {
                marginLeft: '20px',
                marginRight: '30px',
            });

            divider.isSelected = true;
            model.blocks.push(divider);

            expect(setModelAlignment(model, 'justify')).toBeTrue();
            expect(divider.format).toEqual({
                marginLeft: '20px',
                marginRight: '30px',
                textAlign: 'justify',
            });
        });
    });
});

describe('align left', () => {
    const mockedCachedElement = 'CACHE' as any;
    let splitSelectedParagraphByBrSpy: jasmine.Spy;

    beforeEach(() => {
        splitSelectedParagraphByBrSpy = spyOn(
            splitSelectedParagraphByBrModule,
            'splitSelectedParagraphByBr'
        ).and.callThrough();
    });

    function createParagraph(isImplicit?: boolean, format?: ContentModelBlockFormat) {
        const result = originalCreateParagraph(isImplicit, format);

        result.cachedElement = mockedCachedElement;

        return result;
    }

    it('Empty group', () => {
        const group = createContentModelDocument();

        const result = setModelAlignment(group, 'left');

        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [],
        });
        expect(result).toBeFalse();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('Group without selection', () => {
        const group = createContentModelDocument();
        const para = createParagraph();

        group.blocks.push(para);

        const result = setModelAlignment(group, 'left');
        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [para],
        });
        expect(result).toBeFalse();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('Group with selected paragraph', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');

        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);
        group.blocks.push(para1);
        group.blocks.push(para2);
        group.blocks.push(para3);

        text2.isSelected = true;

        const result = setModelAlignment(group, 'left');
        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [text1],
                    cachedElement: mockedCachedElement,
                },
                {
                    blockType: 'Paragraph',
                    format: {
                        textAlign: 'start',
                    },
                    segments: [text2],
                },
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [text3],
                    cachedElement: mockedCachedElement,
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('Group with multiple selected paragraph', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');

        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);
        group.blocks.push(para1);
        group.blocks.push(para2);
        group.blocks.push(para3);

        text1.isSelected = true;
        text2.isSelected = true;
        text3.isSelected = true;

        const result = setModelAlignment(group, 'left');
        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {
                        textAlign: 'start',
                    },
                    segments: [text1],
                },
                {
                    blockType: 'Paragraph',
                    format: {
                        textAlign: 'start',
                    },
                    segments: [text2],
                },
                {
                    blockType: 'Paragraph',
                    format: {
                        textAlign: 'start',
                    },
                    segments: [text3],
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('Group with selected  paragraph in RTL', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph(false, {
            direction: 'rtl',
        });
        const text1 = createText('test1');

        para1.segments.push(text1);
        group.blocks.push(para1);

        text1.isSelected = true;

        const result = setModelAlignment(group, 'left');
        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {
                        textAlign: 'end',
                        direction: 'rtl',
                    },
                    segments: [text1],
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('Group with paragraph under OL', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');
        const listItem = createListItem([createListLevel('OL')]);

        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);
        listItem.blocks.push(para1);
        listItem.blocks.push(para2);
        listItem.blocks.push(para3);
        group.blocks.push(listItem);

        text2.isSelected = true;

        const result = setModelAlignment(group, 'left');

        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockGroupType: 'ListItem',
                    blockType: 'BlockGroup',
                    levels: [{ listType: 'OL', dataset: {}, format: {} }],
                    blocks: [para1, para2, para3],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {
                        textAlign: 'start',
                    },
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('align table, list, paragraph left', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');
        const text4 = createText('test4');
        const listItem = createListItem([createListLevel('OL')]);
        const table = createTable(2);
        table.rows[0].cells.push(createTableCell(1, 1, false));
        table.rows[0].cells.push(createTableCell(1, 1, false));
        const para4 = createParagraph();
        para4.segments.push(text4);

        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);

        listItem.blocks.push(para1);
        listItem.blocks.push(para2);
        listItem.blocks.push(para3);
        group.blocks.push(listItem);
        group.blocks.push(table);
        group.blocks.push(para4);

        text1.isSelected = true;
        text2.isSelected = true;
        text3.isSelected = true;
        text4.isSelected = true;
        table.rows.every(row => row.cells.every(cell => (cell.isSelected = true)));

        const result = setModelAlignment(group, 'left');

        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockGroupType: 'ListItem',
                    blockType: 'BlockGroup',
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    blocks: [para1, para2, para3],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {
                        textAlign: 'start',
                    },
                },
                {
                    blockType: 'Table',
                    rows: [
                        {
                            format: {},
                            height: 0,
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                            ],
                        },
                        { format: {}, height: 0, cells: [] },
                    ],
                    format: {
                        marginLeft: '',
                        marginRight: 'auto',
                    },
                    widths: [],
                    dataset: {},
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test4',
                            format: {},
                            isSelected: true,
                        },
                    ],
                    format: {
                        textAlign: 'start',
                    },
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('align table, list, paragraph center', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');
        const text4 = createText('test4');
        const listItem = createListItem([createListLevel('OL')]);
        const table = createTable(2);
        table.rows[0].cells.push(createTableCell(1, 1, false));
        table.rows[0].cells.push(createTableCell(1, 1, false));
        const para4 = createParagraph();
        para4.segments.push(text4);

        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);

        listItem.blocks.push(para1);
        listItem.blocks.push(para2);
        listItem.blocks.push(para3);
        group.blocks.push(listItem);
        group.blocks.push(table);
        group.blocks.push(para4);

        text1.isSelected = true;
        text2.isSelected = true;
        text3.isSelected = true;
        text4.isSelected = true;
        table.rows.every(row => row.cells.every(cell => (cell.isSelected = true)));

        const result = setModelAlignment(group, 'center');

        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockGroupType: 'ListItem',
                    blockType: 'BlockGroup',
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    blocks: [para1, para2, para3],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: { textAlign: 'center' },
                },
                {
                    blockType: 'Table',
                    rows: [
                        {
                            format: {},
                            height: 0,
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                            ],
                        },
                        { format: {}, height: 0, cells: [] },
                    ],
                    format: {
                        marginLeft: 'auto',
                        marginRight: 'auto',
                    },
                    widths: [],
                    dataset: {},
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test4',
                            format: {},
                            isSelected: true,
                        },
                    ],
                    format: {
                        textAlign: 'center',
                    },
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('align table, list, paragraph right', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');
        const text4 = createText('test4');
        const listItem = createListItem([createListLevel('OL')]);
        const table = createTable(2);
        table.rows[0].cells.push(createTableCell(1, 1, false));
        table.rows[0].cells.push(createTableCell(1, 1, false));
        const para4 = createParagraph();
        para4.segments.push(text4);

        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);

        listItem.blocks.push(para1);
        listItem.blocks.push(para2);
        listItem.blocks.push(para3);
        group.blocks.push(listItem);
        group.blocks.push(table);
        group.blocks.push(para4);

        text1.isSelected = true;
        text2.isSelected = true;
        text3.isSelected = true;
        text4.isSelected = true;
        table.rows.every(row => row.cells.every(cell => (cell.isSelected = true)));

        const result = setModelAlignment(group, 'right');

        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockGroupType: 'ListItem',
                    blockType: 'BlockGroup',
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    blocks: [para1, para2, para3],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: { textAlign: 'end' },
                },
                {
                    blockType: 'Table',
                    rows: [
                        {
                            format: {},
                            height: 0,
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                            ],
                        },
                        { format: {}, height: 0, cells: [] },
                    ],
                    format: {
                        marginLeft: 'auto',
                        marginRight: '',
                    },
                    widths: [],
                    dataset: {},
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test4',
                            format: {},
                            isSelected: true,
                        },
                    ],
                    format: {
                        textAlign: 'end',
                    },
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('[RTL] align table, list, paragraph left', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');
        const text4 = createText('test4');
        const listItem = createListItem([createListLevel('OL')]);
        const table = createTable(2);
        table.rows[0].cells.push(createTableCell(1, 1, false));
        table.rows[0].cells.push(createTableCell(1, 1, false));
        const para4 = createParagraph();
        para4.segments.push(text4);
        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);

        listItem.blocks.push(para1);
        listItem.blocks.push(para2);
        listItem.blocks.push(para3);
        group.blocks.push(listItem);
        group.blocks.push(table);
        group.blocks.push(para4);

        listItem.format.direction = 'rtl';
        table.format.direction = 'rtl';
        para4.format.direction = 'rtl';
        text1.isSelected = true;
        text2.isSelected = true;
        text3.isSelected = true;
        text4.isSelected = true;
        table.rows.every(row => row.cells.every(cell => (cell.isSelected = true)));

        const result = setModelAlignment(group, 'left');

        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockGroupType: 'ListItem',
                    blockType: 'BlockGroup',
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    blocks: [para1, para2, para3],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {
                        direction: 'rtl',
                        textAlign: 'end',
                    },
                },
                {
                    blockType: 'Table',
                    rows: [
                        {
                            format: {},
                            height: 0,
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                            ],
                        },
                        { format: {}, height: 0, cells: [] },
                    ],
                    format: {
                        marginLeft: 'auto',
                        marginRight: '',
                        direction: 'rtl',
                    },
                    widths: [],
                    dataset: {},
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test4',
                            format: {},
                            isSelected: true,
                        },
                    ],
                    format: {
                        textAlign: 'end',
                        direction: 'rtl',
                    },
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('[RTL] align table, list, paragraph center', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');
        const text4 = createText('test4');
        const listItem = createListItem([createListLevel('OL')]);
        const table = createTable(2);
        table.rows[0].cells.push(createTableCell(1, 1, false));
        table.rows[0].cells.push(createTableCell(1, 1, false));
        const para4 = createParagraph();
        para4.segments.push(text4);
        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);
        para4.format.direction = 'rtl';

        listItem.blocks.push(para1);
        listItem.blocks.push(para2);
        listItem.blocks.push(para3);
        group.blocks.push(listItem);
        group.blocks.push(table);
        group.blocks.push(para4);

        listItem.format.direction = 'rtl';
        table.format.direction = 'rtl';
        text1.isSelected = true;
        text2.isSelected = true;
        text3.isSelected = true;
        text4.isSelected = true;
        table.rows.every(row => row.cells.every(cell => (cell.isSelected = true)));

        const result = setModelAlignment(group, 'center');

        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockGroupType: 'ListItem',
                    blockType: 'BlockGroup',
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    blocks: [para1, para2, para3],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {
                        direction: 'rtl',
                        textAlign: 'center',
                    },
                },
                {
                    blockType: 'Table',
                    rows: [
                        {
                            format: {},
                            height: 0,
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                            ],
                        },
                        { format: {}, height: 0, cells: [] },
                    ],
                    format: {
                        marginLeft: 'auto',
                        marginRight: 'auto',
                        direction: 'rtl',
                    },
                    widths: [],
                    dataset: {},
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test4',
                            format: {},
                            isSelected: true,
                        },
                    ],
                    format: {
                        textAlign: 'center',
                        direction: 'rtl',
                    },
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('[RTL] align table, list, paragraph right', () => {
        const group = createContentModelDocument();
        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');
        const text4 = createText('test4');
        const listItem = createListItem([createListLevel('OL')]);
        const table = createTable(2);
        table.rows[0].cells.push(createTableCell(1, 1, false));
        table.rows[0].cells.push(createTableCell(1, 1, false));
        const para4 = createParagraph();
        para4.segments.push(text4);
        para1.segments.push(text1);
        para2.segments.push(text2);
        para3.segments.push(text3);

        listItem.blocks.push(para1);
        listItem.blocks.push(para2);
        listItem.blocks.push(para3);
        group.blocks.push(listItem);
        group.blocks.push(table);
        group.blocks.push(para4);

        listItem.format.direction = 'rtl';
        table.format.direction = 'rtl';

        para4.format.direction = 'rtl';
        text1.isSelected = true;
        text2.isSelected = true;
        text3.isSelected = true;
        text4.isSelected = true;
        table.rows.every(row => row.cells.every(cell => (cell.isSelected = true)));

        const result = setModelAlignment(group, 'right');

        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockGroupType: 'ListItem',
                    blockType: 'BlockGroup',
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    blocks: [para1, para2, para3],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: {
                        direction: 'rtl',
                        textAlign: 'start',
                    },
                },
                {
                    blockType: 'Table',
                    rows: [
                        {
                            format: {},
                            height: 0,
                            cells: [
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                                {
                                    blockGroupType: 'TableCell',
                                    blocks: [],
                                    spanAbove: false,
                                    spanLeft: false,
                                    format: {},
                                    dataset: {},
                                    isHeader: false,
                                    isSelected: true,
                                },
                            ],
                        },
                        { format: {}, height: 0, cells: [] },
                    ],
                    format: {
                        marginLeft: '',
                        marginRight: 'auto',
                        direction: 'rtl',
                    },
                    widths: [],
                    dataset: {},
                },
                {
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test4',
                            format: {},
                            isSelected: true,
                        },
                    ],
                    format: {
                        textAlign: 'start',
                        direction: 'rtl',
                    },
                },
            ],
        });
        expect(result).toBeTrue();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('align justify paragraph', () => {
        const group = createContentModelDocument();
        const para = createParagraph();
        const text = createText('test');
        text.isSelected = true;
        para.segments.push(text);

        group.blocks.push(para);

        const result = setModelAlignment(group, 'justify');
        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {
                        textAlign: 'justify',
                    },
                    segments: [text],
                },
            ],
        });
        expect(result).toBeTruthy();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });

    it('align justify list item', () => {
        const group = createContentModelDocument();
        const listLevel = createListLevel('OL');
        const listItem = createListItem([listLevel]);
        const para = createParagraph();
        const para2 = createParagraph();
        const text = createText('test');
        const text2 = createText('test2');
        text.isSelected = true;
        text2.isSelected = true;
        para.segments.push(text);
        para2.segments.push(text2);

        listItem.blocks.push(para, para2);

        group.blocks.push(listItem);

        const result = setModelAlignment(group, 'justify');
        expect(group).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockGroupType: 'ListItem',
                    blockType: 'BlockGroup',
                    levels: [
                        {
                            listType: 'OL',
                            dataset: {},
                            format: {},
                        },
                    ],
                    blocks: [para, para2],
                    formatHolder: {
                        segmentType: 'SelectionMarker',
                        isSelected: false,
                        format: {},
                    },
                    format: { textAlign: 'justify' },
                },
            ],
        });
        expect(result).toBeTruthy();
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledTimes(1);
        expect(splitSelectedParagraphByBrSpy).toHaveBeenCalledWith(group);
    });
});
