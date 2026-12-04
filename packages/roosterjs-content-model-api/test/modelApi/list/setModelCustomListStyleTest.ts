import { ContentModelListItem } from 'roosterjs-content-model-types';
import { setModelCustomListStyle } from '../../../lib/modelApi/list/setModelCustomListStyle';
import {
    BulletListType,
    createContentModelDocument,
    createListItem,
    createListLevel,
    createParagraph,
    createSelectionMarker,
    createText,
    getListMetadata,
    updateListMetadata,
} from 'roosterjs-content-model-dom';

describe('setModelCustomListStyle', () => {
    function createItem(listType: 'UL' | 'OL' = 'UL', selected = false): ContentModelListItem {
        const item = createListItem([createListLevel(listType)]);
        const paragraph = createParagraph();

        paragraph.segments.push(createText('item'));
        if (selected) {
            paragraph.segments.push(createSelectionMarker());
        }
        item.blocks.push(paragraph);

        return item;
    }

    it('updates the whole thread, clears overriding styles and invalidates caches', () => {
        const model = createContentModelDocument();
        const first = createItem();
        const selected = createItem('UL', true);
        const last = createItem();
        const selection = selected.blocks[0];

        model.blocks.push(first, selected, last);
        model.blocks.forEach(item => {
            if (item.blockType == 'BlockGroup' && item.blockGroupType == 'ListItem') {
                item.cachedElement = document.createElement('li');
                item.levels[0].cachedElement = document.createElement('ul');
                item.format.listStyleType = '"old"';
                updateListMetadata(item.levels[0], () => ({
                    unorderedStyleType: BulletListType.Dash,
                    orderedStyleType: 1,
                    applyListStyleFromLevel: true,
                }));
            }
        });

        expect(setModelCustomListStyle(model, '\u2605 ')).toBe(true);

        [first, selected, last].forEach(item => {
            expect(item.levels[0].format.listStyleType).toBe('"\u2605 "');
            expect(getListMetadata(item.levels[0])).toEqual({ orderedStyleType: 1 });
            expect(item.format.listStyleType).toBeUndefined();
            expect(item.cachedElement).toBeUndefined();
            expect(item.levels[0].cachedElement).toBeUndefined();
        });
        expect(selected.blocks[0]).toBe(selection);
    });

    it('updates ancestor levels without changing nested markers or separated lists', () => {
        const model = createContentModelDocument();
        const selected = createItem('UL', true);
        const nested = createItem();
        const last = createItem();
        const separate = createItem();

        nested.levels.push(createListLevel('OL', { listStyleType: 'lower-alpha' }));
        nested.format.listStyleType = '"nested"';
        model.blocks.push(selected, nested, last, createParagraph(), separate);

        expect(setModelCustomListStyle(model, '-> ')).toBe(true);

        [selected, nested, last].forEach(item => {
            expect(item.levels[0].format.listStyleType).toBe('"-> "');
        });
        expect(nested.levels[1].format.listStyleType).toBe('lower-alpha');
        expect(nested.format.listStyleType).toBe('"nested"');
        expect(separate.levels[0].format.listStyleType).toBeUndefined();
    });

    it('changes only the current nested thread', () => {
        const model = createContentModelDocument();
        const parent = createItem();
        const nested = createItem('UL', true);
        const sibling = createItem();
        const lastParent = createItem();

        nested.levels.push(createListLevel('UL'));
        sibling.levels.push(createListLevel('UL'));
        model.blocks.push(parent, nested, sibling, lastParent);

        setModelCustomListStyle(model, 'x');

        expect(nested.levels[1].format.listStyleType).toBe('"x"');
        expect(sibling.levels[1].format.listStyleType).toBe('"x"');
        [parent, nested, sibling, lastParent].forEach(item => {
            expect(item.levels[0].format.listStyleType).toBeUndefined();
        });
    });

    it('leaves ordered lists unchanged', () => {
        const model = createContentModelDocument();
        const item = createItem('OL', true);

        model.blocks.push(item);

        expect(setModelCustomListStyle(model, '*')).toBe(false);
        expect(item.levels[0].format).toEqual({});
        expect(item.levels[0].dataset).toEqual({});
    });

    it('does nothing outside a list', () => {
        const model = createContentModelDocument();
        const paragraph = createParagraph();

        paragraph.segments.push(createSelectionMarker());
        model.blocks.push(paragraph);

        expect(setModelCustomListStyle(model, '*')).toBe(false);
        expect(model.blocks).toEqual([paragraph]);
    });

    [
        { marker: '\u{1f680} ', expected: '"\u{1f680} "' },
        { marker: '"\\', expected: '"\\22 \\5c "' },
        { marker: '\n\r\f', expected: '"\\a \\d \\c "' },
        { marker: 'none; color: red', expected: '"none; color: red"' },
    ].forEach(({ marker, expected }) => {
        it('escapes literal marker ' + JSON.stringify(marker), () => {
            const model = createContentModelDocument();
            const item = createItem('UL', true);

            model.blocks.push(item);
            setModelCustomListStyle(model, marker);

            expect(item.levels[0].format.listStyleType).toBe(expected);
        });
    });
});
