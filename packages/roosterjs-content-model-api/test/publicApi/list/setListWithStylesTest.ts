import { setListWithStyles } from '../../../lib/publicApi/list/setListWithStyles';
import {
    BulletListType,
    createContentModelDocument,
    createListItem,
    createListLevel,
    createParagraph,
    createSelectionMarker,
    createText,
    NumberingListType,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelDocument,
    ContentModelListItem,
    FormatContentModelContext,
    IEditor,
    ListMetadataFormat,
} from 'roosterjs-content-model-types';

describe('setListWithStyles', () => {
    // Neighboring items only render as one list when these strings are identical, key order included
    const squareBullets = {
        editingInfo: JSON.stringify({
            applyListStyleFromLevel: false,
            unorderedStyleType: BulletListType.Square,
        }),
    };
    const upperRomanNumbers = {
        editingInfo: JSON.stringify({
            applyListStyleFromLevel: false,
            orderedStyleType: NumberingListType.UpperRoman,
        }),
    };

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
            expect(options.apiName).toBe('setListWithStyles');
            const result = callback(model, context);
            expect(result).toBe(expectedResult);
            return result;
        });

        setListWithStyles(editor, listType, style, removeMargins);

        expect(editor.focus).toHaveBeenCalledTimes(1);
        expect(editor.formatContentModel).toHaveBeenCalledTimes(1);
        return context;
    }

    it('creates a bulleted list from plain text and leaves unselected text alone', () => {
        const model = createContentModelDocument();
        model.blocks = [paragraph('selected'), paragraph('unselected', false)];

        const context = apply(model, 'UL', { unorderedStyleType: BulletListType.Square });

        const item = model.blocks[0] as ContentModelListItem;

        expect(context.newPendingFormat).toBe('preserve');
        expect(item.levels.length).toBe(1);
        expect(item.levels[0].listType).toBe('UL');
        expect(item.levels[0].dataset).toEqual(squareBullets);
        expect(item.blocks).toEqual([paragraph('selected')]);
        expect(model.blocks.slice(1)).toEqual([paragraph('unselected', false)]);
    });

    it('creates a numbered list with margins removed', () => {
        const model = createContentModelDocument();
        model.blocks = [paragraph('selected')];

        apply(model, 'OL', { orderedStyleType: NumberingListType.UpperRoman }, true);

        const item = model.blocks[0] as ContentModelListItem;

        expect(model.blocks.length).toBe(1);
        expect(item.levels).toEqual([
            {
                listType: 'OL',
                format: {
                    startNumberOverride: 1,
                    direction: undefined,
                    textAlign: undefined,
                    marginBottom: '0px',
                    marginTop: '0px',
                },
                dataset: upperRomanNumbers,
            },
        ]);
        expect(item.format).toEqual({ marginBottom: '0px', marginTop: '0px' });
        expect(item.blocks).toEqual([paragraph('selected')]);
    });

    it('converts a numbered list to bullets', () => {
        const model = createContentModelDocument();
        const first = listItem('first', 'OL');
        const second = listItem('second', 'OL');
        model.blocks = [first, second];

        apply(model, 'UL', { unorderedStyleType: BulletListType.Square });

        expect(model.blocks).toEqual([first, second]);
        [first, second].forEach(item => {
            expect(item.levels).toEqual([createListLevel('UL', {}, squareBullets)]);
        });
    });

    it('restyles a matching list with the caret in one item', () => {
        const model = createContentModelDocument();
        const first = listItem('first', 'UL', false);
        const current = listItem('current', 'UL', false);
        const last = listItem('last', 'UL', false);
        const content = paragraph('current', false);
        content.segments.push(createSelectionMarker());
        current.blocks = [content];
        model.blocks = [first, current, last];

        apply(model, 'UL', { unorderedStyleType: BulletListType.Square });

        expect(model.blocks).toEqual([first, current, last]);
        [first, current, last].forEach(item => {
            expect(item.levels).toEqual([createListLevel('UL', {}, squareBullets)]);
        });
    });

    it('makes one styled list from a matching item and plain text', () => {
        const model = createContentModelDocument();
        model.blocks = [listItem('first', 'OL'), paragraph('second')];

        apply(model, 'OL', { orderedStyleType: NumberingListType.UpperRoman });

        const items = model.blocks as ContentModelListItem[];

        expect(items.length).toBe(2);
        items.forEach(item => {
            expect(item.levels.length).toBe(1);
            expect(item.levels[0].listType).toBe('OL');
            expect(item.levels[0].dataset).toEqual(upperRomanNumbers);
            expect(item.levels[0].format.startNumberOverride).toBeUndefined();
        });
        expect(items[1].blocks).toEqual([paragraph('second')]);
    });

    it('changes nothing when nothing is selected', () => {
        const model = createContentModelDocument();
        model.blocks = [listItem('item', 'UL', false), paragraph('plain', false)];

        apply(model, 'UL', { unorderedStyleType: BulletListType.Square }, false, false);

        expect(model.blocks).toEqual([listItem('item', 'UL', false), paragraph('plain', false)]);
    });

    describe('custom marker', () => {
        const starBullets = {
            editingInfo: JSON.stringify({
                applyListStyleFromLevel: false,
                customMarkerStyle: '★',
            }),
        };

        it('creates a bulleted list with a custom marker from plain text', () => {
            const model = createContentModelDocument();
            model.blocks = [paragraph('selected')];

            apply(model, 'UL', { customMarkerStyle: '★' });

            const item = model.blocks[0] as ContentModelListItem;

            expect(item.levels.length).toBe(1);
            expect(item.levels[0].listType).toBe('UL');
            expect(item.levels[0].dataset).toEqual(starBullets);
            expect(item.blocks).toEqual([paragraph('selected')]);
        });

        it('sets a custom marker on an existing numbered list', () => {
            const model = createContentModelDocument();
            const first = createListItem([createListLevel('OL', {}, upperRomanNumbers)]);
            const current = createListItem([createListLevel('OL', {}, upperRomanNumbers)]);
            const content = paragraph('current', false);
            content.segments.push(createSelectionMarker());
            first.blocks = [paragraph('first', false)];
            current.blocks = [content];
            model.blocks = [first, current];

            apply(model, 'OL', { customMarkerStyle: '★' });

            const expectedDataset = {
                editingInfo: JSON.stringify({
                    applyListStyleFromLevel: false,
                    orderedStyleType: NumberingListType.UpperRoman,
                    customMarkerStyle: '★',
                }),
            };

            expect(model.blocks).toEqual([first, current]);
            [first, current].forEach(item => {
                expect(item.levels).toEqual([createListLevel('OL', {}, expectedDataset)]);
            });
        });

        it('converts a numbered list to bullets with a custom marker', () => {
            const model = createContentModelDocument();
            const first = createListItem([createListLevel('OL', {}, upperRomanNumbers)]);
            const second = createListItem([createListLevel('OL', {}, upperRomanNumbers)]);
            first.blocks = [paragraph('first')];
            second.blocks = [paragraph('second')];
            model.blocks = [first, second];

            apply(model, 'UL', { customMarkerStyle: '✓' });

            const expectedDataset = {
                editingInfo: JSON.stringify({
                    applyListStyleFromLevel: false,
                    orderedStyleType: NumberingListType.UpperRoman,
                    customMarkerStyle: '✓',
                }),
            };

            expect(model.blocks).toEqual([first, second]);
            [first, second].forEach(item => {
                expect(item.levels).toEqual([createListLevel('UL', {}, expectedDataset)]);
            });
        });

        it('converts a bulleted list with a custom marker to numbers and clears the marker', () => {
            const model = createContentModelDocument();
            const first = createListItem([createListLevel('UL', {}, starBullets)]);
            const second = createListItem([createListLevel('UL', {}, starBullets)]);
            first.blocks = [paragraph('first')];
            second.blocks = [paragraph('second')];
            model.blocks = [first, second];

            apply(model, 'OL', { orderedStyleType: NumberingListType.UpperRoman });

            expect(model.blocks).toEqual([first, second]);
            [first, second].forEach(item => {
                expect(item.levels).toEqual([createListLevel('OL', {}, upperRomanNumbers)]);
            });
        });
    });
});
