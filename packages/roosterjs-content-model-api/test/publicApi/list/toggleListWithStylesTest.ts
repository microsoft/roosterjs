import * as collectSelections from 'roosterjs-content-model-dom/lib/modelApi/selection/collectSelections';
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
    updateListMetadata,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelDocument,
    ContentModelListItem,
    FormatContentModelContext,
    IEditor,
    ListMetadataFormat,
} from 'roosterjs-content-model-types';

describe('toggleListWithStyles', () => {
    const styles: ListMetadataFormat[] = [
        { unorderedStyleType: BulletListType.Disc },
        { unorderedStyleType: BulletListType.Dash },
        { unorderedStyleType: BulletListType.Square },
        { unorderedStyleType: BulletListType.ShortArrow },
        { unorderedStyleType: BulletListType.LongArrow },
        { unorderedStyleType: BulletListType.UnfilledArrow },
        { unorderedStyleType: BulletListType.Hyphen },
        { unorderedStyleType: BulletListType.Circle },
        { customMarkerStyle: '*' },
    ];

    function paragraph(text: string, selected = true) {
        const result = createParagraph();
        const segment = createText(text, { fontWeight: 'bold' });
        segment.isSelected = selected;
        result.segments.push(segment);
        return result;
    }

    function listItem(text: string, types: ('OL' | 'UL')[] = ['UL'], selected = true) {
        const result = createListItem(types.map(type => createListLevel(type)));
        result.blocks.push(paragraph(text, selected));
        return result;
    }

    function apply(
        model: ContentModelDocument,
        style: ListMetadataFormat,
        removeMargins = false,
        expectedResult = true,
        listType: 'UL' | 'OL' = 'UL'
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

    (['UL', 'OL'] as const).forEach(listType => {
        it(`collects operational blocks once when restyling existing ${listType} items`, () => {
            const model = createContentModelDocument();
            const selected = listItem('selected', [listType]);
            const unselected = listItem('unselected', [listType], false);
            model.blocks = [selected, unselected];
            const getOperationalBlocksSpy = spyOn(
                collectSelections,
                'getOperationalBlocks'
            ).and.callThrough();

            const context = apply(model, { customMarkerStyle: '*' }, false, true, listType);

            expect(getOperationalBlocksSpy).toHaveBeenCalledTimes(1);
            expect(context.newPendingFormat).toBeUndefined();
            expect(model.blocks).toEqual([selected, unselected]);
            expect(selected.levels[0].listType).toBe(listType);
            expect(getListMetadata(selected.levels[0]).customMarkerStyle).toBe('*');
            expect(getListMetadata(unselected.levels[0])).toBeNull();
        });
    });

    it('collects operational blocks again after splitting and converting paragraphs', () => {
        const model = createContentModelDocument();
        const content = paragraph('first');
        const br = createBr();
        const second = createText('second');
        br.isSelected = true;
        second.isSelected = true;
        content.segments.push(br, second);
        model.blocks.push(content);
        const getOperationalBlocksSpy = spyOn(
            collectSelections,
            'getOperationalBlocks'
        ).and.callThrough();

        const context = apply(model, { customMarkerStyle: '*' });

        expect(getOperationalBlocksSpy).toHaveBeenCalledTimes(3);
        expect(context.newPendingFormat).toBe('preserve');
        expect(model.blocks.length).toBe(2);
        model.blocks.forEach((block, index) => {
            expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
            if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                expect(block.levels[0].listType).toBe('UL');
                expect(getListMetadata(block.levels[0]).customMarkerStyle).toBe('*');
                expect(block.blocks).toEqual([
                    {
                        blockType: 'Paragraph',
                        format: {},
                        segments: [index == 0 ? content.segments[0] : second],
                    },
                ]);
            }
        });
    });

    it('leaves unselected content unchanged', () => {
        const model = createContentModelDocument();
        const item = listItem('unselected', ['UL'], false);
        model.blocks.push(item);

        const context = apply(model, { customMarkerStyle: '*' }, false, false);

        expect(model.blocks).toEqual([item]);
        expect(item.levels.length).toBe(1);
        expect(getListMetadata(item.levels[0])).toBeNull();
        expect(context.newPendingFormat).toBeUndefined();
    });

    it('does not toggle existing bullets off when style is an empty object', () => {
        const model = createContentModelDocument();
        const item = listItem('bullet');
        model.blocks.push(item);

        apply(model, {});

        expect(model.blocks).toEqual([item]);
        expect(item.levels.length).toBe(1);
    });

    [false, true].forEach(removeMargins => {
        it(`honors removeMargins=${removeMargins} when applying a style`, () => {
            const model = createContentModelDocument();
            model.blocks.push(paragraph('plain'));

            apply(model, { unorderedStyleType: BulletListType.Square }, removeMargins);

            const block = model.blocks[0];
            expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
            if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                expect(block.format.marginTop).toBe(removeMargins ? '0px' : undefined);
                expect(block.format.marginBottom).toBe(removeMargins ? '0px' : undefined);
                expect(block.levels[0].format.marginTop).toBe(removeMargins ? '0px' : undefined);
                expect(block.levels[0].format.marginBottom).toBe(removeMargins ? '0px' : undefined);
                expect(getListMetadata(block.levels[0]).unorderedStyleType).toBe(
                    BulletListType.Square
                );
            }
        });
    });

    [false, true].forEach(listFirst => {
        styles.forEach(style => {
            it(`applies ${JSON.stringify(
                style
            )} to mixed text and bullets, listFirst=${listFirst}`, () => {
                const model = createContentModelDocument();
                const text = paragraph('plain');
                const item = listItem('bullet');
                item.levels[0].format.startNumberOverride = 1;
                updateListMetadata(item.levels[0], () => ({
                    unorderedStyleType:
                        style.unorderedStyleType == BulletListType.Circle
                            ? BulletListType.Square
                            : BulletListType.Circle,
                }));
                model.blocks = listFirst ? [item, text] : [text, item];

                const context = apply(model, style);

                expect(context.newPendingFormat).toBe('preserve');
                expect(model.blocks.length).toBe(2);
                model.blocks.forEach(block => {
                    expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
                    if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                        expect(block.levels.length).toBe(1);
                        expect(block.levels[0].listType).toBe('UL');
                        expect(getListMetadata(block.levels[0])).toEqual(
                            jasmine.objectContaining(style)
                        );
                        const content = block.blocks[0];
                        expect(content.blockType).toBe('Paragraph');
                        if (content.blockType == 'Paragraph') {
                            expect(content.segments[0].isSelected).toBe(true);
                            expect(content.segments[0].format.fontWeight).toBe('bold');
                        }
                    }
                });
            });
        });
    });

    it('preserves partial selection and leaves unselected items in the thread unchanged', () => {
        const model = createContentModelDocument();
        const text = paragraph('selected text');
        const prefix = createText('unselected prefix ');
        text.segments.unshift(prefix);
        const item = listItem('selected bullet text');
        const suffix = createText(' unselected suffix');
        const content = item.blocks[0];
        if (content.blockType == 'Paragraph') {
            content.segments.push(suffix);
        }
        item.levels[0].format.startNumberOverride = 1;
        const last = listItem('unselected bullet', ['UL'], false);
        const lastLevel = JSON.parse(JSON.stringify(last.levels[0]));
        model.blocks = [text, item, last];

        apply(model, { unorderedStyleType: BulletListType.Square });

        expect(prefix.isSelected).toBeUndefined();
        expect(suffix.isSelected).toBeUndefined();
        model.blocks.slice(0, 2).forEach(block => {
            expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
            if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                expect(getListMetadata(block.levels[0]).unorderedStyleType).toBe(
                    BulletListType.Square
                );
            }
        });
        expect(model.blocks[2]).toBe(last);
        expect(last.levels).toEqual([lastLevel]);
        expect(text.segments.map(segment => segment.isSelected)).toEqual([undefined, true]);
        expect(content.blockType == 'Paragraph' && content.segments).toEqual([
            jasmine.objectContaining({ text: 'selected bullet text', isSelected: true }),
            suffix,
        ]);
    });

    [{ unorderedStyleType: BulletListType.Square }, { customMarkerStyle: '*' }].forEach(
        (style: ListMetadataFormat) => {
            it(`styles selected items in every thread with ${JSON.stringify(style)}`, () => {
                const model = createContentModelDocument();
                const first = listItem('first');
                const second = listItem('second');
                const last = listItem('unselected continuation', ['UL'], false);
                const empty = createParagraph();
                const br = createBr();
                br.isSelected = true;
                empty.segments.push(br);
                first.levels[0].format.startNumberOverride = 1;
                second.levels[0].format.startNumberOverride = 1;
                [first, second, last].forEach(item =>
                    updateListMetadata(item.levels[0], () => ({
                        customMarkerStyle: '+',
                        unorderedStyleType: BulletListType.Disc,
                    }))
                );
                model.blocks = [paragraph('plain'), first, empty, second, last];

                apply(model, style);

                [first, second].forEach(item => {
                    const metadata = getListMetadata(item.levels[0]);
                    expect(metadata).toEqual(jasmine.objectContaining(style));
                    expect(
                        style.customMarkerStyle
                            ? metadata.unorderedStyleType
                            : metadata.customMarkerStyle
                    ).toBeUndefined();
                });
                expect(model.blocks[2]).toEqual(empty);
                expect(getListMetadata(last.levels[0])).toEqual(
                    jasmine.objectContaining({
                        customMarkerStyle: '+',
                        unorderedStyleType: BulletListType.Disc,
                    })
                );
            });
        }
    );

    it('converts numbered items even when the first selected item is bulleted', () => {
        const model = createContentModelDocument();
        model.blocks = [listItem('bullet'), listItem('number', ['OL'])];

        apply(model, { unorderedStyleType: BulletListType.Square });

        model.blocks.forEach(block => {
            expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
            if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                expect(block.levels[0].listType).toBe('UL');
                expect(getListMetadata(block.levels[0])).toEqual(
                    jasmine.objectContaining({ unorderedStyleType: BulletListType.Square })
                );
            }
        });
    });

    it('keeps bullets and styles only the first selected level of selected items on repeated calls', () => {
        const model = createContentModelDocument();
        const first = listItem('first');
        const nested = listItem('nested', ['UL', 'UL']);
        const last = listItem('last', ['UL'], false);
        model.blocks = [first, nested, last];

        const context = apply(model, { customMarkerStyle: '*' });
        apply(model, { customMarkerStyle: '*' });

        expect(context.newPendingFormat).toBeUndefined();
        expect(model.blocks).toEqual([first, nested, last]);
        expect(nested.levels.length).toBe(2);
        expect(first.levels[0].listType).toBe('UL');
        expect(getListMetadata(first.levels[0]).customMarkerStyle).toBe('*');
        expect(getListMetadata(nested.levels[0]).customMarkerStyle).toBe('*');
        expect(getListMetadata(nested.levels[1])).toBeNull();
        expect(getListMetadata(last.levels[0])).toBeNull();
    });

    const descendantStyles: { listType: 'UL' | 'OL'; style: ListMetadataFormat }[] = [
        { listType: 'UL', style: { unorderedStyleType: BulletListType.Square } },
        { listType: 'UL', style: { customMarkerStyle: '*' } },
        { listType: 'OL', style: { orderedStyleType: NumberingListType.UpperRoman } },
        { listType: 'OL', style: { customMarkerStyle: '*' } },
    ];
    descendantStyles.forEach(({ listType, style }) => {
        it(`keeps unselected descendants attached when applying ${listType} ${JSON.stringify(
            style
        )}`, () => {
            const model = createContentModelDocument();
            const parent = listItem('parent');
            const nested = listItem('nested', ['UL', 'OL'], false);
            const deeper = listItem('deeper', ['UL', 'OL', 'UL'], false);
            const next = listItem('next', ['UL'], false);
            updateListMetadata(nested.levels[1], () => ({
                orderedStyleType: NumberingListType.LowerAlpha,
            }));
            updateListMetadata(deeper.levels[2], () => ({ customMarkerStyle: '+' }));
            const nestedLevels = JSON.parse(JSON.stringify(nested.levels.slice(1)));
            const deeperLevels = JSON.parse(JSON.stringify(deeper.levels.slice(1)));
            const nextLevels = JSON.parse(JSON.stringify(next.levels));
            model.blocks = [parent, nested, deeper, next];

            apply(model, style, false, true, listType);

            expect(nested.levels[0].listType).toBe(listType);
            expect(nested.levels[0].dataset).toEqual(parent.levels[0].dataset);
            expect(nested.levels[0].format.listStyleType).toBe(
                parent.levels[0].format.listStyleType
            );
            expect(deeper.levels[0].dataset).toEqual(parent.levels[0].dataset);
            expect(deeper.levels[0].listType).toBe(listType);
            expect(nested.levels.slice(1)).toEqual(nestedLevels);
            expect(deeper.levels.slice(1)).toEqual(deeperLevels);
            expect(next.levels).toEqual(nextLevels);
            expect(model.blocks).toEqual([parent, nested, deeper, next]);
            [nested, deeper].forEach(item => {
                const block = item.blocks[0];
                expect(block.blockType == 'Paragraph' && block.segments[0].isSelected).toBeFalse();
            });
        });
    });

    it('preserves nested list structure and line breaks when applying a style', () => {
        const model = createContentModelDocument();
        const item = listItem('selected', ['UL', 'UL']);
        const content = item.blocks[0];
        const br = createBr();
        const secondLine = createText('second line');
        if (content.blockType == 'Paragraph') {
            content.segments.push(br, secondLine);
        }
        model.blocks.push(item);

        const context = apply(model, { customMarkerStyle: '*' });

        expect(context.newPendingFormat).toBeUndefined();
        expect(model.blocks).toEqual([item]);
        expect(item.levels.map(level => level.listType)).toEqual(['UL', 'UL']);
        expect(item.blocks).toEqual([content]);
        expect(content.blockType).toBe('Paragraph');
        if (content.blockType == 'Paragraph') {
            expect(content.segments).toEqual([
                jasmine.objectContaining({ text: 'selected', isSelected: true }),
                br,
                secondLine,
            ]);
        }
        expect(getListMetadata(item.levels[1]).customMarkerStyle).toBe('*');
    });

    it('creates bullets for plain text and leaves unselected plain text alone', () => {
        const model = createContentModelDocument();
        const unselected = paragraph('unselected', false);
        model.blocks = [unselected, paragraph('selected')];

        apply(model, { customMarkerStyle: '*' });

        expect(model.blocks[0]).toBe(unselected);
        expect(isBlockGroupOfType(model.blocks[1], 'ListItem')).toBe(true);
    });

    it('does not toggle off bullets when selected with an empty paragraph', () => {
        const model = createContentModelDocument();
        const item = listItem('bullet');
        const empty = createParagraph();
        const br = createBr();
        br.isSelected = true;
        empty.segments.push(br);
        model.blocks = [item, empty];

        const context = apply(model, { customMarkerStyle: '*' });

        expect(context.newPendingFormat).toBeUndefined();
        expect(model.blocks).toEqual([item, empty]);
        expect(item.levels.length).toBe(1);
        expect(getListMetadata(item.levels[0]).customMarkerStyle).toBe('*');
    });

    [{ unorderedStyleType: BulletListType.Square }, { customMarkerStyle: '*' }].forEach(
        (style: ListMetadataFormat) => {
            it(`keeps existing bullets after splitting a selected blank line with ${JSON.stringify(
                style
            )}`, () => {
                const model = createContentModelDocument();
                const item = listItem('bullet');
                const content = createParagraph();
                const br = createBr();
                const marker = createSelectionMarker();
                const tail = createText('tail');
                br.isSelected = true;
                content.segments.push(br, marker, tail);
                model.blocks = [item, content];

                const context = apply(model, style);

                expect(context.newPendingFormat).toBe('preserve');
                expect(model.blocks.length).toBe(3);
                expect(model.blocks[0]).toBe(item);
                expect(item.levels.length).toBe(1);
                expect(item.levels[0].listType).toBe('UL');
                expect(getListMetadata(item.levels[0])).toEqual(jasmine.objectContaining(style));
                expect(model.blocks.slice(1)).toEqual([
                    { blockType: 'Paragraph', segments: [br], format: {} },
                    { blockType: 'Paragraph', segments: [marker, tail], format: {} },
                ]);
                expect(br.isSelected).toBe(true);
                expect(marker.isSelected).toBe(true);
                expect(tail.isSelected).toBeUndefined();
            });
        }
    );

    it('styles the whole thread at a collapsed caret in an existing list', () => {
        const model = createContentModelDocument();
        const first = listItem('first', ['UL'], false);
        const current = createListItem([createListLevel('UL')]);
        const content = createParagraph();
        content.segments.push(createText('current'), createSelectionMarker());
        current.blocks.push(content);
        const last = listItem('last', ['UL'], false);
        model.blocks = [first, current, last];

        const context = apply(model, { unorderedStyleType: BulletListType.Square });

        expect(context.newPendingFormat).toBeUndefined();
        expect(model.blocks).toEqual([first, current, last]);
        [first, current, last].forEach(item =>
            expect(getListMetadata(item.levels[0]).unorderedStyleType).toBe(BulletListType.Square)
        );
    });

    it('creates a bullet at a collapsed caret in an empty paragraph', () => {
        const model = createContentModelDocument();
        const empty = createParagraph();
        empty.segments.push(createSelectionMarker(), createBr());
        model.blocks.push(empty);

        const context = apply(model, { customMarkerStyle: '*' });

        expect(context.newPendingFormat).toBe('preserve');
        expect(model.blocks.length).toBe(1);
        const block = model.blocks[0];
        expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
        if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
            expect(block.levels[0].listType).toBe('UL');
            expect(getListMetadata(block.levels[0]).customMarkerStyle).toBe('*');
        }
    });

    describe('numbering', () => {
        const orderedStyle: ListMetadataFormat = {
            orderedStyleType: NumberingListType.UpperRomanParenthesis,
        };

        function expectNumbered(block: ContentModelDocument['blocks'][number]) {
            expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
            if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                expect(block.levels.length).toBe(1);
                expect(block.levels[0].listType).toBe('OL');
                expect(getListMetadata(block.levels[0])).toEqual(
                    jasmine.objectContaining(orderedStyle)
                );
            }
        }

        it('creates a styled numbered list from plain text', () => {
            const model = createContentModelDocument();
            model.blocks.push(paragraph('plain'));

            const context = apply(model, orderedStyle, false, true, 'OL');

            expect(context.newPendingFormat).toBe('preserve');
            expect(model.blocks.length).toBe(1);
            expectNumbered(model.blocks[0]);
        });

        it('converts selected bullets to styled numbering', () => {
            const model = createContentModelDocument();
            model.blocks = [listItem('first'), listItem('second')];

            apply(model, orderedStyle, false, true, 'OL');

            model.blocks.forEach(expectNumbered);
        });

        it('keeps numbering and restyles it on repeated calls', () => {
            const model = createContentModelDocument();
            const first = listItem('first', ['OL']);
            const second = listItem('second', ['OL']);
            model.blocks = [first, second];

            const context = apply(model, orderedStyle, false, true, 'OL');
            apply(model, orderedStyle, false, true, 'OL');

            expect(context.newPendingFormat).toBeUndefined();
            expect(model.blocks).toEqual([first, second]);
            model.blocks.forEach(expectNumbered);
        });

        it('keeps an existing numbered list numbered when applying a custom marker', () => {
            const model = createContentModelDocument();
            const first = listItem('first', ['OL']);
            const second = listItem('second', ['OL'], false);
            updateListMetadata(first.levels[0], () => orderedStyle);
            updateListMetadata(second.levels[0], () => orderedStyle);
            model.blocks = [first, second];

            const context = apply(model, { customMarkerStyle: '★' }, false, true, 'OL');

            expect(context.newPendingFormat).toBeUndefined();
            expect(model.blocks).toEqual([first, second]);
            [first, second].forEach(item => expect(item.levels[0].listType).toBe('OL'));
            expect(getListMetadata(first.levels[0])).toEqual({
                orderedStyleType: NumberingListType.UpperRomanParenthesis,
                customMarkerStyle: '★',
            });
            expect(getListMetadata(second.levels[0])).toEqual(orderedStyle);
        });

        it('styles selected numbered items and continues numbering without joining lists', () => {
            const model = createContentModelDocument();
            const first = listItem('first', ['OL']);
            const unselected = listItem('unselected', ['OL'], false);
            first.levels[0].format.startNumberOverride = 1;
            model.blocks = [paragraph('plain'), first, unselected];

            apply(model, orderedStyle, false, true, 'OL');

            expect(model.blocks.length).toBe(3);
            expectNumbered(model.blocks[0]);
            expectNumbered(first);
            const converted = model.blocks[0];
            if (isBlockGroupOfType<ContentModelListItem>(converted, 'ListItem')) {
                expect(converted.levels[0].format.startNumberOverride).toBe(1);
            }
            expect(first.levels[0].format.startNumberOverride).toBe(2);
            expect(unselected.levels[0].format.startNumberOverride).toBeUndefined();
            expect(getListMetadata(unselected.levels[0])).toBeNull();
        });

        it('keeps the restart of a selected numbered list when no block is converted', () => {
            const model = createContentModelDocument();
            const first = listItem('first', ['OL']);
            const restarted = listItem('restarted', ['OL']);
            first.levels[0].format.startNumberOverride = 1;
            restarted.levels[0].format.startNumberOverride = 5;
            model.blocks = [first, restarted];

            apply(model, orderedStyle, false, true, 'OL');

            [first, restarted].forEach(expectNumbered);
            expect(restarted.levels[0].format.startNumberOverride).toBe(5);
        });

        it('creates a numbered list with a custom marker from plain text', () => {
            const model = createContentModelDocument();
            model.blocks.push(paragraph('plain'));

            apply(model, { customMarkerStyle: '★' }, false, true, 'OL');

            const block = model.blocks[0];
            expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
            if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                expect(block.levels[0].listType).toBe('OL');
                expect(getListMetadata(block.levels[0]).customMarkerStyle).toBe('★');
            }
        });

        it('numbers only plain text selected after a nested bullet, then restyles only the top level', () => {
            const model = createContentModelDocument();
            const parent = listItem('parent', ['UL'], false);
            const nested = listItem('nested', ['UL', 'UL']);
            const nestedLevels = JSON.parse(JSON.stringify(nested.levels));
            model.blocks = [parent, nested, paragraph('plain')];

            const context = apply(model, orderedStyle, false, true, 'OL');

            expect(context.newPendingFormat).toBe('preserve');
            expect(model.blocks.length).toBe(3);
            expect(nested.levels).toEqual(nestedLevels);
            expect(getListMetadata(parent.levels[0])).toBeNull();
            const converted = model.blocks[2];
            expectNumbered(converted);
            if (isBlockGroupOfType<ContentModelListItem>(converted, 'ListItem')) {
                expect(converted.levels[0].format.startNumberOverride).toBe(1);
            }

            const newStyle: ListMetadataFormat = {
                orderedStyleType: NumberingListType.LowerAlpha,
            };
            const secondContext = apply(model, newStyle, false, true, 'OL');

            expect(secondContext.newPendingFormat).toBeUndefined();
            expect(nested.levels).toEqual(nestedLevels);
            if (isBlockGroupOfType<ContentModelListItem>(converted, 'ListItem')) {
                expect(converted.levels[0].listType).toBe('OL');
                expect(getListMetadata(converted.levels[0])).toEqual(
                    jasmine.objectContaining(newStyle)
                );
            }
        });

        it('keeps nested items in their selected parent list when numbering with plain text', () => {
            const model = createContentModelDocument();
            const parent = listItem('parent');
            const nested = listItem('nested', ['UL', 'UL']);
            model.blocks = [parent, nested, paragraph('plain')];

            apply(model, orderedStyle, false, true, 'OL');

            expectNumbered(parent);
            expectNumbered(model.blocks[2]);
            expect(nested.levels.map(level => level.listType)).toEqual(['OL', 'UL']);
            expect(nested.levels[0].dataset).toEqual(parent.levels[0].dataset);
            expect(getListMetadata(nested.levels[1])).toBeNull();
        });

        it('styles the nested level when only a nested item is selected', () => {
            const model = createContentModelDocument();
            const parent = listItem('parent', ['OL'], false);
            const nested = listItem('nested', ['OL', 'OL']);
            model.blocks = [parent, nested];

            apply(model, orderedStyle, false, true, 'OL');

            expect(getListMetadata(nested.levels[0])).toBeNull();
            expect(getListMetadata(nested.levels[1])).toEqual(
                jasmine.objectContaining(orderedStyle)
            );
        });
    });
});
