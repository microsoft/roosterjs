import { toggleListWithStyles } from '../../../lib/publicApi/list/toggleListWithStyles';
import {
    BulletListType,
    createBr,
    createContentModelDocument,
    createListItem,
    createListLevel,
    createParagraph,
    createSelectionMarker,
    createText,
    getListMetadata,
    isBlockGroupOfType,
    NumberingListType,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelDocument,
    ContentModelListItem,
    FormatContentModelContext,
    IEditor,
    ListMetadataFormat,
} from 'roosterjs-content-model-types';

describe('toggleListWithStyles', () => {
    function paragraph(text: string, selected = true) {
        const result = createParagraph();
        const segment = createText(text, { fontWeight: 'bold' });
        segment.isSelected = selected;
        result.segments.push(segment);
        return result;
    }

    function listItem(text: string, listType: 'UL' | 'OL', selected = true) {
        const result = createListItem([createListLevel(listType)]);
        result.blocks.push(paragraph(text, selected));
        return result;
    }

    function apply(
        model: ContentModelDocument,
        listType: 'UL' | 'OL',
        style: ListMetadataFormat,
        removeMargins = false,
        expectedResult = true
    ) {
        const context: FormatContentModelContext = {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        };
        const editor = jasmine.createSpyObj<IEditor>('editor', ['focus', 'formatContentModel']);
        editor.formatContentModel.and.callFake((callback, options) => {
            expect(options.apiName).toBe('toggleListWithStyles');
            const result = callback(model, context);
            expect(result).toBe(expectedResult);
            return result;
        });

        toggleListWithStyles(editor, listType, style, removeMargins);

        expect(editor.focus).toHaveBeenCalledTimes(1);
        expect(editor.formatContentModel).toHaveBeenCalledTimes(1);
        return context;
    }

    const cases: { listType: 'UL' | 'OL'; style: ListMetadataFormat }[] = [
        { listType: 'UL', style: { unorderedStyleType: BulletListType.Square } },
        { listType: 'OL', style: { orderedStyleType: NumberingListType.UpperRoman } },
    ];

    cases.forEach(({ listType, style }) => {
        [false, true].forEach(removeMargins => {
            it(`creates a styled ${listType} with removeMargins=${removeMargins}`, () => {
                const model = createContentModelDocument();
                const content = paragraph('selected');
                const unselected = paragraph('unselected', false);
                model.blocks = [content, unselected];

                const context = apply(model, listType, style, removeMargins);

                expect(context.newPendingFormat).toBe('preserve');
                expect(model.blocks.length).toBe(2);
                const block = model.blocks[0];
                expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
                if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                    expect(block.levels.length).toBe(1);
                    expect(block.levels[0].listType).toBe(listType);
                    expect(getListMetadata(block.levels[0])).toEqual(
                        jasmine.objectContaining(style)
                    );
                    expect(block.format.marginTop).toBe(removeMargins ? '0px' : undefined);
                    expect(block.format.marginBottom).toBe(removeMargins ? '0px' : undefined);
                    expect(block.blocks).toEqual([content]);
                }
                expect(content.segments[0].isSelected).toBe(true);
                expect(content.segments[0].format.fontWeight).toBe('bold');
                expect(model.blocks[1]).toBe(unselected);
            });
        });

        [false, true].forEach(collapsed => {
            it(`styles the existing ${listType} thread without toggling it off, collapsed=${collapsed}`, () => {
                const model = createContentModelDocument();
                const first = listItem('first', listType, false);
                const current = listItem('current', listType, !collapsed);
                if (collapsed) {
                    const content = current.blocks[0];
                    if (content.blockType == 'Paragraph') {
                        content.segments.push(createSelectionMarker());
                    }
                }
                const last = listItem('last', listType, false);
                model.blocks = [first, current, last];

                apply(model, listType, style);
                apply(model, listType, style);

                expect(model.blocks).toEqual([first, current, last]);
                [first, current, last].forEach(item => {
                    expect(item.levels.length).toBe(1);
                    expect(item.levels[0].listType).toBe(listType);
                    expect(getListMetadata(item.levels[0])).toEqual(
                        jasmine.objectContaining(style)
                    );
                });
            });
        });

        it(`creates a styled ${listType} at an empty caret`, () => {
            const model = createContentModelDocument();
            const content = createParagraph();
            content.segments.push(createSelectionMarker(), createBr());
            model.blocks.push(content);

            apply(model, listType, style);

            const block = model.blocks[0];
            expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
            if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                expect(block.levels[0].listType).toBe(listType);
                expect(getListMetadata(block.levels[0])).toEqual(jasmine.objectContaining(style));
                expect(block.blocks[0]).toEqual(content);
            }
        });

        it(`converts an existing list to styled ${listType}`, () => {
            const model = createContentModelDocument();
            const item = listItem('selected', listType == 'UL' ? 'OL' : 'UL');
            model.blocks.push(item);

            apply(model, listType, style);

            expect(model.blocks).toEqual([item]);
            expect(item.levels.length).toBe(1);
            expect(item.levels[0].listType).toBe(listType);
            expect(getListMetadata(item.levels[0])).toEqual(jasmine.objectContaining(style));
        });
    });

    it('does not style other selected list threads', () => {
        const model = createContentModelDocument();
        const first = listItem('first', 'UL');
        const separator = paragraph('separator', false);
        const second = listItem('second', 'UL');
        model.blocks = [first, separator, second];

        apply(model, 'UL', { unorderedStyleType: BulletListType.Square });

        expect(getListMetadata(first.levels[0]).unorderedStyleType).toBe(BulletListType.Square);
        expect(getListMetadata(second.levels[0])).toBeNull();
        expect(model.blocks).toEqual([first, separator, second]);
    });

    it('keeps existing bullets when splitting a selected blank line', () => {
        const model = createContentModelDocument();
        const item = listItem('bullet', 'UL');
        const content = createParagraph();
        const br = createBr();
        br.isSelected = true;
        const marker = createSelectionMarker();
        const tail = createText('tail');
        content.segments.push(br, marker, tail);
        model.blocks = [item, content];

        apply(model, 'UL', { unorderedStyleType: BulletListType.Square });

        expect(item.levels.length).toBe(1);
        expect(getListMetadata(item.levels[0]).unorderedStyleType).toBe(BulletListType.Square);
        expect(model.blocks).toEqual([
            item,
            { blockType: 'Paragraph', segments: [br], format: {} },
            { blockType: 'Paragraph', segments: [marker, tail], format: {} },
        ]);
    });

    it('leaves numbering restarts to the existing list helpers', () => {
        const model = createContentModelDocument();
        const restarted = listItem('restarted', 'OL');
        restarted.levels[0].format.startNumberOverride = 5;
        model.blocks = [paragraph('plain'), restarted];

        apply(model, 'OL', { orderedStyleType: NumberingListType.UpperRoman });

        expect(restarted.levels[0].format.startNumberOverride).toBe(5);
        expect(getListMetadata(restarted.levels[0])).toEqual({
            applyListStyleFromLevel: true,
        });
    });

    it('leaves unselected content unchanged', () => {
        const model = createContentModelDocument();
        const item = listItem('unselected', 'UL', false);
        model.blocks.push(item);

        apply(model, 'UL', { unorderedStyleType: BulletListType.Square }, false, false);

        expect(model.blocks).toEqual([item]);
        expect(getListMetadata(item.levels[0])).toBeNull();
    });
});
