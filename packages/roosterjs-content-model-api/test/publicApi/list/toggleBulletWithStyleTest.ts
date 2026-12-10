import { toggleBullet } from '../../../lib/publicApi/list/toggleBullet';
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
    updateListMetadata,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelDocument,
    ContentModelListItem,
    FormatContentModelContext,
    IEditor,
    ListMetadataFormat,
} from 'roosterjs-content-model-types';

describe('toggleBullet with style', () => {
    const styles: ListMetadataFormat[] = [
        { unorderedStyleType: BulletListType.Disc },
        { unorderedStyleType: BulletListType.Dash },
        { unorderedStyleType: BulletListType.Square },
        { unorderedStyleType: BulletListType.ShortArrow },
        { unorderedStyleType: BulletListType.LongArrow },
        { unorderedStyleType: BulletListType.UnfilledArrow },
        { unorderedStyleType: BulletListType.Hyphen },
        { unorderedStyleType: BulletListType.Circle },
        { customBullet: '*' },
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

    function apply(model: ContentModelDocument, style?: ListMetadataFormat, removeMargins = false) {
        const context: FormatContentModelContext = {
            newEntities: [],
            deletedEntities: [],
            newImages: [],
        };
        const editor = jasmine.createSpyObj<IEditor>('editor', ['focus', 'formatContentModel']);
        editor.formatContentModel.and.callFake((callback, options) => {
            expect(options.apiName).toBe('toggleBullet');
            return callback(model, context);
        });

        toggleBullet(editor, removeMargins, style);

        expect(editor.focus).toHaveBeenCalledTimes(1);
        expect(editor.formatContentModel).toHaveBeenCalledTimes(1);
        return context;
    }

    it('still toggles existing bullets off when style is omitted', () => {
        const model = createContentModelDocument();
        model.blocks.push(listItem('bullet'));

        apply(model);

        expect(model.blocks.length).toBe(1);
        expect(model.blocks[0].blockType).toBe('Paragraph');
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

    it('preserves partial selection and styles the existing list thread', () => {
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
        model.blocks = [text, item, last];

        apply(model, { unorderedStyleType: BulletListType.Square });

        expect(prefix.isSelected).toBeUndefined();
        expect(suffix.isSelected).toBeUndefined();
        model.blocks.forEach(block => {
            expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
            if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                expect(getListMetadata(block.levels[0]).unorderedStyleType).toBe(
                    BulletListType.Square
                );
            }
        });
        expect(text.segments.map(segment => segment.isSelected)).toEqual([undefined, true]);
        expect(content.blockType == 'Paragraph' && content.segments).toEqual([
            jasmine.objectContaining({ text: 'selected bullet text', isSelected: true }),
            suffix,
        ]);
    });

    [{ unorderedStyleType: BulletListType.Square }, { customBullet: '*' }].forEach(
        (style: ListMetadataFormat) => {
            it(`styles every selected thread with ${JSON.stringify(style)}`, () => {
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
                        customBullet: '+',
                        unorderedStyleType: BulletListType.Disc,
                    }))
                );
                model.blocks = [paragraph('plain'), first, empty, second, last];

                apply(model, style);

                model.blocks.forEach(block => {
                    if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
                        expect(getListMetadata(block.levels[0])).toEqual(
                            jasmine.objectContaining(style)
                        );
                        const metadata = getListMetadata(block.levels[0]);
                        expect(
                            style.customBullet ? metadata.unorderedStyleType : metadata.customBullet
                        ).toBeUndefined();
                    }
                });
                expect(model.blocks[2]).toEqual(empty);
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

    it('keeps existing bullets and nested levels without toggling them off', () => {
        const model = createContentModelDocument();
        const first = listItem('first');
        const nested = listItem('nested', ['UL', 'UL']);
        const last = listItem('last', ['UL'], false);
        model.blocks = [first, nested, last];

        const context = apply(model, { customBullet: '*' });

        expect(context.newPendingFormat).toBeUndefined();
        expect(model.blocks).toEqual([first, nested, last]);
        expect(nested.levels.length).toBe(2);
        expect(first.levels[0].listType).toBe('UL');
        expect(getListMetadata(first.levels[0]).customBullet).toBe('*');
        expect(getListMetadata(nested.levels[0]).customBullet).toBe('*');
        expect(getListMetadata(nested.levels[1]).customBullet).toBe('*');
        expect(getListMetadata(last.levels[0]).customBullet).toBe('*');
    });

    it('creates bullets for plain text and leaves unselected plain text alone', () => {
        const model = createContentModelDocument();
        const unselected = paragraph('unselected', false);
        model.blocks = [unselected, paragraph('selected')];

        apply(model, { customBullet: '*' });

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

        const context = apply(model, { customBullet: '*' });

        expect(context.newPendingFormat).toBeUndefined();
        expect(model.blocks).toEqual([item, empty]);
        expect(item.levels.length).toBe(1);
        expect(getListMetadata(item.levels[0]).customBullet).toBe('*');
    });

    it('creates a bullet at a collapsed caret in an empty paragraph', () => {
        const model = createContentModelDocument();
        const empty = createParagraph();
        empty.segments.push(createSelectionMarker(), createBr());
        model.blocks.push(empty);

        const context = apply(model, { customBullet: '*' });

        expect(context.newPendingFormat).toBe('preserve');
        expect(model.blocks.length).toBe(1);
        const block = model.blocks[0];
        expect(isBlockGroupOfType(block, 'ListItem')).toBe(true);
        if (isBlockGroupOfType<ContentModelListItem>(block, 'ListItem')) {
            expect(block.levels[0].listType).toBe('UL');
            expect(getListMetadata(block.levels[0]).customBullet).toBe('*');
        }
    });
});
