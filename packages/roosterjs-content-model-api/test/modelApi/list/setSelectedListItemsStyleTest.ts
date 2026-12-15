import { setSelectedListItemsStyle } from '../../../lib/modelApi/list/setSelectedListItemsStyle';
import {
    BulletListType,
    createContentModelDocument,
    createListItem,
    createListLevel,
    createParagraph,
    createText,
    getListMetadata,
    NumberingListType,
} from 'roosterjs-content-model-dom';
import type { ContentModelListItem } from 'roosterjs-content-model-types';

describe('setSelectedListItemsStyle', () => {
    function listItem(text: string, selected: boolean, types: ('OL' | 'UL')[] = ['UL']) {
        const result = createListItem(types.map(type => createListLevel(type)));
        const para = createParagraph();
        const segment = createText(text);

        segment.isSelected = selected;
        para.segments.push(segment);
        result.blocks.push(para);

        return result;
    }

    function styleOf(item: ContentModelListItem, levelIndex = 0) {
        return getListMetadata(item.levels[levelIndex])?.unorderedStyleType;
    }

    it('returns false and changes nothing when no list item is selected', () => {
        const model = createContentModelDocument();
        const item = listItem('unselected', false);
        model.blocks.push(item);

        const result = setSelectedListItemsStyle(
            model,
            {
                unorderedStyleType: BulletListType.Square,
            },
            1
        );

        expect(result).toBeFalse();
        expect(getListMetadata(item.levels[0])).toBeNull();
    });

    it('styles selected items in every thread and leaves unselected items unchanged', () => {
        const model = createContentModelDocument();
        const before = listItem('before', false);
        const first = listItem('first', true);
        const second = listItem('second', true);
        const after = listItem('after', false);
        const separator = createParagraph();
        const otherThread = listItem('other thread', true);
        const separatorText = createText('separator');

        separatorText.isSelected = true;
        separator.segments.push(separatorText);
        model.blocks = [before, first, second, after, separator, otherThread];

        const result = setSelectedListItemsStyle(
            model,
            {
                unorderedStyleType: BulletListType.Square,
            },
            1
        );

        expect(result).toBeTrue();
        expect(styleOf(first)).toBe(BulletListType.Square);
        expect(styleOf(second)).toBe(BulletListType.Square);
        expect(styleOf(otherThread)).toBe(BulletListType.Square);
        expect(getListMetadata(before.levels[0])).toBeNull();
        expect(getListMetadata(after.levels[0])).toBeNull();
    });

    it('styles items at the given level count and syncs nested items under a selected parent', () => {
        const model = createContentModelDocument();
        const first = listItem('first', true, ['OL']);
        const nested = listItem('nested', true, ['UL', 'UL']);
        model.blocks = [first, nested];

        setSelectedListItemsStyle(model, { orderedStyleType: NumberingListType.UpperRoman }, 1);

        expect(getListMetadata(first.levels[0]).orderedStyleType).toBe(
            NumberingListType.UpperRoman
        );
        expect(nested.levels.map(level => level.listType)).toEqual(['OL', 'UL']);
        expect(nested.levels[0].dataset).toEqual(first.levels[0].dataset);
        expect(getListMetadata(nested.levels[1])).toBeNull();
    });

    it('leaves nested items unchanged when their parent is not selected', () => {
        const model = createContentModelDocument();
        const parent = listItem('parent', false);
        const nested = listItem('nested', true, ['UL', 'UL']);
        const top = listItem('top', true, ['OL']);
        const nestedLevels = JSON.parse(JSON.stringify(nested.levels));
        model.blocks = [parent, nested, top];

        const result = setSelectedListItemsStyle(
            model,
            { orderedStyleType: NumberingListType.UpperRoman },
            1
        );

        expect(result).toBeTrue();
        expect(nested.levels).toEqual(nestedLevels);
        expect(getListMetadata(parent.levels[0])).toBeNull();
        expect(getListMetadata(top.levels[0]).orderedStyleType).toBe(NumberingListType.UpperRoman);
    });

    it('syncs only contiguous descendants of the selected nested parent', () => {
        const model = createContentModelDocument();
        const outer = listItem('outer', false);
        const parent = listItem('parent', true, ['UL', 'UL']);
        const child = listItem('child', false, ['UL', 'UL', 'OL']);
        const sibling = listItem('sibling', false, ['UL', 'UL']);
        const siblingChild = listItem('sibling child', true, ['UL', 'UL', 'OL']);
        const separator = createParagraph();
        const separated = listItem('separated', false, ['UL', 'UL', 'OL']);
        model.blocks = [outer, parent, child, sibling, siblingChild, separator, separated];
        const unchanged = [outer, sibling, siblingChild, separated].map(item =>
            JSON.parse(JSON.stringify(item.levels))
        );

        const result = setSelectedListItemsStyle(
            model,
            { unorderedStyleType: BulletListType.Square },
            2
        );

        expect(result).toBeTrue();
        expect(child.levels[1].dataset).toEqual(parent.levels[1].dataset);
        expect(getListMetadata(child.levels[1]).unorderedStyleType).toBe(BulletListType.Square);
        expect(getListMetadata(child.levels[0])).toBeNull();
        expect(getListMetadata(child.levels[2])).toBeNull();
        [outer, sibling, siblingChild, separated].forEach((item, index) =>
            expect(item.levels).toEqual(unchanged[index])
        );
    });

    it('does not sync descendants across an unselected non-list block', () => {
        const model = createContentModelDocument();
        const parent = listItem('parent', true);
        const separated = listItem('separated', false, ['UL', 'UL']);
        model.blocks = [parent, createParagraph(), separated];

        setSelectedListItemsStyle(model, { unorderedStyleType: BulletListType.Square }, 1);

        expect(getListMetadata(parent.levels[0]).unorderedStyleType).toBe(BulletListType.Square);
        expect(getListMetadata(separated.levels[0])).toBeNull();
    });

    it('styles the nested level when only nested items are selected', () => {
        const model = createContentModelDocument();
        const parent = listItem('parent', false);
        const nested = listItem('nested', true, ['UL', 'UL']);
        model.blocks = [parent, nested];

        setSelectedListItemsStyle(model, { unorderedStyleType: BulletListType.Square }, 2);

        expect(getListMetadata(nested.levels[0])).toBeNull();
        expect(getListMetadata(nested.levels[1]).unorderedStyleType).toBe(BulletListType.Square);
    });
});
