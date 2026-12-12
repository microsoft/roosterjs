import * as applyFormat from '../../../lib/modelToDom/utils/applyFormat';
import * as handleBlockGroupChildren from '../../../lib/modelToDom/handlers/handleBlockGroupChildren';
import * as handleList from '../../../lib/modelToDom/handlers/handleList';
import { createListItem } from '../../../lib/modelApi/creators/createListItem';
import { createListLevel } from '../../../lib/modelApi/creators/createListLevel';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { createParagraph } from '../../../lib/modelApi/creators/createParagraph';
import { createTable, createTableCell, createText } from '../../../lib';
import { expectHtml } from '../../testUtils';
import { handleListItem } from '../../../lib/modelToDom/handlers/handleListItem';
import {
    ContentModelBlockGroup,
    ContentModelListItem,
    ModelToDomContext,
    ContentModelBlockHandler,
    ContentModelHandler,
    ListMetadataFormat,
    ContentModelListItemFormat,
    ApplyMetadata,
} from 'roosterjs-content-model-types';

describe('handleListItem without format handler', () => {
    let context: ModelToDomContext;
    let handleBlockGroupChildrenSpy: jasmine.Spy<ContentModelHandler<ContentModelBlockGroup>>;
    let handleListSpy: jasmine.Spy<ContentModelBlockHandler<ContentModelListItem>>;
    let listItemMetadataApplier: jasmine.Spy<ApplyMetadata<
        ListMetadataFormat,
        ContentModelListItemFormat
    >>;

    beforeEach(() => {
        handleBlockGroupChildrenSpy = spyOn(handleBlockGroupChildren, 'handleBlockGroupChildren');
        handleListSpy = spyOn(handleList, 'handleList').and.callThrough();
        listItemMetadataApplier = jasmine.createSpy('listItemMetadataApplier');

        context = createModelToDomContext(undefined, {
            modelHandlerOverride: {
                blockGroupChildren: handleBlockGroupChildrenSpy,
                list: handleListSpy,
            },
            formatApplierOverride: {
                listItemThread: null,
            },
            metadataAppliers: {
                listItem: { applierFunction: listItemMetadataApplier },
            },
        });

        spyOn(applyFormat, 'applyFormat').and.callThrough();
    });

    it('not an OL or UL', () => {
        const parent = document.createElement('div');
        const listItem = createListItem([]);
        const paragraph = createParagraph(true /*isImplicit*/);

        listItem.blocks.push(paragraph);

        handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe('<div></div>');
        expect(context.listFormat).toEqual({
            threadItemCounts: [],
            nodeStack: [
                {
                    node: parent,
                    refNode: null,
                },
            ],
            currentLevel: 0,
        });
        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(applyFormat.applyFormat).not.toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            document.createElement('li'),
            listItem,
            context
        );
        expect(paragraph.isImplicit).toBeFalse();
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [document.createElement('li')],
            removedBlockElements: [],
        });
    });

    it('OL parent', () => {
        const fragment = document.createDocumentFragment();
        const parent = document.createElement('ol');
        const listItem = createListItem([createListLevel('OL')]);

        fragment.appendChild(parent);
        context.listFormat.threadItemCounts = [0];
        context.listFormat.nodeStack = [
            {
                node: fragment,
                refNode: null,
            },
            {
                node: parent,
                listType: 'OL',
                refNode: null,
            },
        ];

        handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe('<ol><li></li></ol>');
        expect(context.listFormat).toEqual({
            threadItemCounts: [0],
            nodeStack: [
                {
                    node: fragment,
                    refNode: null,
                },
                {
                    node: parent,
                    listType: 'OL',
                    refNode: null,
                },
            ],
            currentLevel: 0,
        });
        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(applyFormat.applyFormat).toHaveBeenCalledTimes(3);
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemElement,
            listItem.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.segment,
            listItem.formatHolder.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemThread,
            listItem.levels[0].format,
            context
        );
        expect(listItemMetadataApplier).toHaveBeenCalledWith(null, listItem.format, context);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            parent.firstChild as HTMLElement,
            listItem,
            context
        );
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [parent.firstChild as HTMLElement],
            removedBlockElements: [],
        });
    });

    it('UL parent', () => {
        const fragment = document.createDocumentFragment();
        const parent = document.createElement('ul');
        const listItem = createListItem([createListLevel('UL')]);

        fragment.appendChild(parent);
        context.listFormat.threadItemCounts = [0];
        context.listFormat.nodeStack = [
            {
                node: fragment,
                refNode: null,
            },
            {
                node: parent,
                listType: 'UL',
                refNode: null,
            },
        ];

        handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe('<ul><li></li></ul>');
        expect(context.listFormat).toEqual({
            threadItemCounts: [0],
            nodeStack: [
                {
                    node: fragment,
                    refNode: null,
                },
                {
                    node: parent,
                    listType: 'UL',
                    refNode: null,
                },
            ],
            currentLevel: 0,
        });
        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(applyFormat.applyFormat).toHaveBeenCalledTimes(3);
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemElement,
            listItem.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.segment,
            listItem.formatHolder.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemThread,
            listItem.levels[0].format,
            context
        );
        expect(listItemMetadataApplier).toHaveBeenCalledWith(null, listItem.format, context);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            parent.firstChild as HTMLElement,
            listItem,
            context
        );
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [parent.firstChild as HTMLElement],
            removedBlockElements: [],
        });
    });

    it('UL with refNode', () => {
        const listItem = createListItem([createListLevel('UL')]);
        const br = document.createElement('br');
        const parent = document.createElement('div');

        parent.appendChild(br);

        const result = handleListItem(document, parent, listItem, context, br);

        expect(parent.outerHTML).toBe('<div><ul><li></li></ul><br></div>');
        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, br);
        expect(applyFormat.applyFormat).toHaveBeenCalled();
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            parent.firstChild!.firstChild as HTMLElement,
            listItem,
            context
        );
        expect(result).toBe(br);
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [parent.firstChild!.firstChild as HTMLElement],
            removedBlockElements: [],
        });
    });

    it('UL with same format on list and segment', () => {
        const listItem = createListItem([createListLevel('UL')], {
            fontFamily: 'Arial',
            fontSize: '10pt',
            textColor: 'red',
        });
        const para = createParagraph();
        const text = createText('test', {
            fontFamily: 'Arial',
            fontSize: '10pt',
            textColor: 'red',
        });

        para.segments.push(text);
        listItem.blocks.push(para);

        handleBlockGroupChildrenSpy.and.callThrough();

        const parent = document.createElement('div');
        const result = handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe(
            '<div><ul><li style="font-family: Arial; font-size: 10pt; color: red;"><div role="presentation">test</div></li></ul></div>'
        );
        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(applyFormat.applyFormat).toHaveBeenCalled();
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            parent.firstChild!.firstChild as HTMLElement,
            listItem,
            context
        );
        expect(result).toBe(null);

        const li = parent.firstChild!.firstChild as HTMLElement;

        expect(li.tagName).toBe('LI');

        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [li, li.firstChild as HTMLElement],
            removedBlockElements: [],
        });
    });

    it('UL with different format on list and segment', () => {
        const listItem = createListItem([createListLevel('UL')], {
            fontFamily: 'Arial',
            fontSize: '10pt',
            textColor: 'red',
        });
        const para = createParagraph();
        const text = createText('test', {
            fontFamily: 'Arial',
            fontSize: '12pt',
            textColor: 'green',
        });

        para.segments.push(text);
        listItem.blocks.push(para);

        handleBlockGroupChildrenSpy.and.callThrough();

        const parent = document.createElement('div');
        const result = handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe(
            '<div><ul><li style="font-family: Arial; font-size: 10pt; color: red;"><div role="presentation"><span style="font-size: 12pt; color: green;">test</span></div></li></ul></div>'
        );
        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(applyFormat.applyFormat).toHaveBeenCalled();
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            parent.firstChild!.firstChild as HTMLElement,
            listItem,
            context
        );
        expect(result).toBe(null);

        const li = parent.firstChild!.firstChild as HTMLElement;

        expect(li.tagName).toBe('LI');

        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [li, li.firstChild as HTMLElement],
            removedBlockElements: [],
        });
    });

    it('UL with italic and underline on list and segment', () => {
        const format = { fontWeight: 'bold', italic: true, underline: true };
        const listItem = createListItem([createListLevel('UL')], format);
        const para = createParagraph();

        para.segments.push(createText('test', format));
        listItem.blocks.push(para);

        handleBlockGroupChildrenSpy.and.callThrough();

        const parent = document.createElement('div');

        handleListItem(document, parent, listItem, context, null);

        // The LI shows bold and italic as its own styles, so its text doesn't repeat them. Underline stays on the text
        expect(parent.outerHTML).toBe(
            '<div><ul><li style="font-style: italic; font-weight: bold;"><div role="presentation"><u>test</u></div></li></ul></div>'
        );
    });

    it('UL with underline on list but not on one segment', () => {
        const listItem = createListItem([createListLevel('UL')], { underline: true });
        const para = createParagraph();

        para.segments.push(
            createText('under', { underline: true }),
            createText('lined', { underline: false })
        );
        listItem.blocks.push(para);

        handleBlockGroupChildrenSpy.and.callThrough();

        const parent = document.createElement('div');

        handleListItem(document, parent, listItem, context, null);

        // An underline on the LI would draw under all its text, so the text that turned it off must stay plain
        expect(parent.outerHTML).toBe(
            '<div><ul><li><div role="presentation"><u>under</u>lined</div></li></ul></div>'
        );
        expect(parent.querySelector('li')!.style.textDecoration).toBe('');
    });

    it('UL with italic turned off on list but on for segment, inside italic content', () => {
        const listItem = createListItem([createListLevel('UL')], { italic: false });
        const para = createParagraph();

        para.segments.push(createText('test', { italic: true }));
        listItem.blocks.push(para);
        context.implicitFormat.italic = true;

        handleBlockGroupChildrenSpy.and.callThrough();

        const parent = document.createElement('div');

        handleListItem(document, parent, listItem, context, null);

        // The LI shows italic: false as font-style: normal, so the text must write its own <i>
        expect(parent.outerHTML).toBe(
            '<div><ul><li style="font-style: normal;"><div role="presentation"><i>test</i></div></li></ul></div>'
        );
    });

    it('UL with underline turned off on list but on for segment, inside underlined content', () => {
        const listItem = createListItem([createListLevel('UL')], { underline: false });
        const para = createParagraph();

        para.segments.push(createText('test', { underline: true }));
        listItem.blocks.push(para);
        context.implicitFormat.underline = true;

        handleBlockGroupChildrenSpy.and.callThrough();

        const parent = document.createElement('div');

        handleListItem(document, parent, listItem, context, null);

        // The LI shows underline: false as text-decoration: none, so the text must write its own <u>
        expect(parent.outerHTML).toBe(
            '<div><ul><li style="text-decoration: none;"><div role="presentation"><u>test</u></div></li></ul></div>'
        );
    });

    it('With onNodeCreated', () => {
        const listLevel0 = createListLevel('OL');
        const listItem: ContentModelListItem = {
            blockType: 'BlockGroup',
            blockGroupType: 'ListItem',
            blocks: [],
            format: {},
            formatHolder: {
                segmentType: 'SelectionMarker',
                format: {},
                isSelected: false,
            },
            levels: [listLevel0],
        };
        const parent = document.createElement('div');

        const onNodeCreated = jasmine.createSpy('onNodeCreated');

        context.onNodeCreated = onNodeCreated;

        handleListItem(document, parent, listItem, context, null);

        expect(
            ['<ol start="1"><li></li></ol>', '<ol start="1"><li></li></ol>'].indexOf(
                parent.innerHTML
            ) >= 0
        ).toBeTrue();
        expect(onNodeCreated).toHaveBeenCalledTimes(2);
        expect(onNodeCreated.calls.argsFor(0)[0]).toBe(listLevel0);
        expect(onNodeCreated.calls.argsFor(0)[1]).toBe(parent.querySelector('ol'));
        expect(onNodeCreated.calls.argsFor(1)[0]).toBe(listItem);
        expect(onNodeCreated.calls.argsFor(1)[1]).toBe(parent.querySelector('li'));
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [parent.firstChild!.firstChild as HTMLElement],
            removedBlockElements: [],
        });
    });

    it('Dont apply role=presentation to table inside list', () => {
        const listLevel0 = createListLevel('OL');
        const listItem: ContentModelListItem = {
            blockType: 'BlockGroup',
            blockGroupType: 'ListItem',
            blocks: [],
            format: {},
            formatHolder: {
                segmentType: 'SelectionMarker',
                format: {},
                isSelected: false,
            },
            levels: [listLevel0],
        };

        const para1 = createParagraph();
        const para2 = createParagraph();
        const para3 = createParagraph();
        const text1 = createText('test1');
        const text2 = createText('test2');
        const text3 = createText('test3');
        const text4 = createText('test4');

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

        listItem.blocks.push(table);
        listItem.blocks.push(para4);

        const parent = document.createElement('div');

        handleBlockGroupChildrenSpy.and.callThrough();

        handleListItem(document, parent, listItem, context, null);

        expect(parent.innerHTML).toEqual(
            '<ol start="1"><li><div role="presentation">test1</div><div role="presentation">test2</div><div role="presentation">test3</div><table><tbody><tr><td></td><td></td></tr></tbody></table><div role="presentation">test4</div></li></ol>'
        );
    });

    (['ltr', 'rtl'] as const).forEach(direction => {
        it(`Applies inline start margin only to direct children in ${direction} lists`, () => {
            const parent = document.createElement('div');
            const listItem = createListItem([createListLevel('UL')]);
            const paragraph = createParagraph();
            const table = createTable(1);

            context.experimentalFeatures = ['WordLikeStyles'];
            listItem.format.direction = direction;
            paragraph.segments.push(createText('test', { fontWeight: 'bold' }));
            table.rows[0].cells.push(createTableCell(1, 1, false));
            listItem.blocks.push(paragraph, table);
            handleBlockGroupChildrenSpy.and.callThrough();

            handleListItem(document, parent, listItem, context, null);

            const child = parent.querySelector<HTMLDivElement>('li > div')!;
            const tableElement = parent.querySelector('table')!;
            const nestedChild = child.querySelector('b')!;

            const marginKey = direction == 'rtl' ? 'marginRight' : 'marginLeft';
            const oppositeMarginKey = direction == 'rtl' ? 'marginLeft' : 'marginRight';

            expect(paragraph.format[marginKey]).toBe('8px');
            expect(table.format[marginKey]).toBe('8px');
            expect(listItem.format.marginBottom).toBe('2px');
            expect(child.style[marginKey]).toBe('8px');
            expect(tableElement.style[marginKey]).toBe('8px');
            expect(listItem.cachedElement?.style.marginBottom).toBe('2px');
            expect(nestedChild.style.marginInlineStart).toBe('');
            expect(child.style[oppositeMarginKey]).toBe('');
            expect(child.getAttribute('role')).toBe('presentation');
            expect(tableElement.hasAttribute('role')).toBeFalse();
        });
    });

    ['list level', 'context'].forEach(source => {
        it(`Uses RTL direction inherited from the ${source} for model spacing`, () => {
            const parent = document.createElement('div');
            const level = createListLevel('UL');
            const listItem = createListItem([level]);
            const paragraph = createParagraph();

            if (source == 'list level') {
                listItem.levels[0].format.direction = 'rtl';
            } else {
                context.implicitFormat.direction = 'rtl';
            }

            paragraph.segments.push(createText('test'));
            listItem.blocks.push(paragraph);
            context.experimentalFeatures = ['WordLikeStyles'];
            handleBlockGroupChildrenSpy.and.callThrough();

            handleListItem(document, parent, listItem, context, null);

            expect(paragraph.format.marginRight).toBe('8px');
            expect(paragraph.format.marginLeft).toBeUndefined();
            expect(paragraph.format.direction).toBe('rtl');
            expect(parent.querySelector<HTMLDivElement>('li > div')!.style.marginRight).toBe('8px');
        });
    });

    it('Respects an explicit paragraph direction for model spacing', () => {
        const parent = document.createElement('div');
        const listItem = createListItem([createListLevel('UL')]);
        const paragraph = createParagraph();

        listItem.format.direction = 'rtl';
        paragraph.format.direction = 'ltr';
        paragraph.segments.push(createText('test'));
        listItem.blocks.push(paragraph);
        context.experimentalFeatures = ['WordLikeStyles'];

        handleListItem(document, parent, listItem, context, null);

        expect(paragraph.format.marginLeft).toBe('8px');
        expect(paragraph.format.marginRight).toBeUndefined();
    });

    it('Wraps a mixed-format implicit paragraph with WordLikeStyles without spacing inline runs', () => {
        const parent = document.createElement('div');
        const listItem = createListItem([createListLevel('UL')]);
        const paragraph = createParagraph(true /*isImplicit*/);

        paragraph.segments.push(
            createText('foo'),
            createText('bar', { fontWeight: 'bold' }),
            createText('baz')
        );
        listItem.blocks.push(paragraph);
        context.experimentalFeatures = ['WordLikeStyles'];
        handleBlockGroupChildrenSpy.and.callThrough();

        handleListItem(document, parent, listItem, context, null);

        expectHtml(listItem.cachedElement!.outerHTML, [
            '<li style="margin-bottom: 2px;"><div role="presentation" style="margin-left: 8px;">foo<b>bar</b>baz</div></li>',
            '<li style="margin-bottom: 2px;"><div style="margin-left: 8px;" role="presentation">foo<b>bar</b>baz</div></li>',
        ]);
    });

    it('Wraps a plain-text implicit paragraph with WordLikeStyles to apply the inset', () => {
        const parent = document.createElement('div');
        const listItem = createListItem([createListLevel('UL')]);
        const paragraph = createParagraph(true /*isImplicit*/);

        paragraph.segments.push(createText('foobarbaz'));
        listItem.blocks.push(paragraph);
        context.experimentalFeatures = ['WordLikeStyles'];
        handleBlockGroupChildrenSpy.and.callThrough();

        handleListItem(document, parent, listItem, context, null);

        expectHtml(listItem.cachedElement!.outerHTML, [
            '<li style="margin-bottom: 2px;"><div role="presentation" style="margin-left: 8px;">foobarbaz</div></li>',
            '<li style="margin-bottom: 2px;"><div style="margin-left: 8px;" role="presentation">foobarbaz</div></li>',
        ]);
        expect(listItem.format.marginBottom).toBe('2px');
        expect(paragraph.format.marginLeft).toBe('8px');
        expect(paragraph.isImplicit).toBeFalse();
    });

    it('Keeps a mixed-format paragraph implicit without WordLikeStyles', () => {
        const parent = document.createElement('div');
        const listItem = createListItem([createListLevel('UL')]);
        const paragraph = createParagraph(true /*isImplicit*/);

        paragraph.segments.push(
            createText('foo'),
            createText('bar', { fontWeight: 'bold' }),
            createText('baz')
        );
        listItem.blocks.push(paragraph);
        handleBlockGroupChildrenSpy.and.callThrough();

        handleListItem(document, parent, listItem, context, null);

        expect(listItem.cachedElement?.outerHTML).toBe('<li>foo<b>bar</b>baz</li>');
        expect(paragraph.isImplicit).toBeTrue();
    });

    ['12px', '0px'].forEach(marginBottom => {
        it(`Preserves the model bottom margin ${marginBottom} on a cached list item`, () => {
            const parent = document.createElement('div');
            const listItem = createListItem([createListLevel('OL')]);
            const li = document.createElement('li');

            context.experimentalFeatures = ['WordLikeStyles'];
            li.style.marginBottom = '20px';
            listItem.cachedElement = li;
            listItem.format.marginBottom = marginBottom;

            handleListItem(document, parent, listItem, context, null);

            expect(listItem.cachedElement).toBe(li);
            expect(listItem.format.marginBottom).toBe(marginBottom);
            expect(li.style.marginBottom).toBe(marginBottom);
            expect(parent.querySelector('li')).toBe(li);
        });
    });

    ['16px', '0px'].forEach(marginLeft => {
        it(`Preserves the model start margin ${marginLeft}`, () => {
            const parent = document.createElement('div');
            const listItem = createListItem([createListLevel('UL')]);
            const paragraph = createParagraph();

            paragraph.segments.push(createText('test'));
            paragraph.format.marginLeft = marginLeft;
            listItem.blocks.push(paragraph);
            context.experimentalFeatures = ['WordLikeStyles'];
            handleBlockGroupChildrenSpy.and.callThrough();

            handleListItem(document, parent, listItem, context, null);

            expect(paragraph.format.marginLeft).toBe(marginLeft);
            expect(parent.querySelector<HTMLDivElement>('li > div')!.style.marginLeft).toBe(
                marginLeft
            );
        });
    });

    it('Updates a cached paragraph when adding default spacing to its model', () => {
        const parent = document.createElement('div');
        const listItem = createListItem([createListLevel('UL')]);
        const paragraph = createParagraph();
        const cachedParagraph = document.createElement('div');

        paragraph.segments.push(createText('test'));
        paragraph.cachedElement = cachedParagraph;
        listItem.blocks.push(paragraph);
        context.experimentalFeatures = ['WordLikeStyles'];
        context.allowCacheElement = true;
        handleBlockGroupChildrenSpy.and.callThrough();

        handleListItem(document, parent, listItem, context, null);

        expect(paragraph.format.marginLeft).toBe('8px');
        expect(paragraph.cachedElement).not.toBe(cachedParagraph);
        expect(paragraph.cachedElement?.style.marginLeft).toBe('8px');
    });

    [undefined, [], ['ShadowDom']].forEach(experimentalFeatures => {
        it(`Does not apply Word-like spacing without the gate: ${experimentalFeatures}`, () => {
            const parent = document.createElement('div');
            const listItem = createListItem([createListLevel('UL')]);
            const child = document.createElement('div');
            const li = document.createElement('li');

            context.experimentalFeatures = experimentalFeatures;
            listItem.cachedElement = li;
            listItem.format.marginBottom = '12px';
            child.style.marginInlineStart = '16px';
            handleBlockGroupChildrenSpy.and.callFake((_doc, node) => {
                node.appendChild(child);
            });

            handleListItem(document, parent, listItem, context, null);

            expect(li.style.marginBottom).toBe('12px');
            expect(child.style.marginInlineStart).toBe('16px');
            expect(child.getAttribute('role')).toBe('presentation');
        });
    });

    it('List item with RTL direction propagates direction into implicitFormat for children', () => {
        const parent = document.createElement('div');
        const listItem = createListItem([createListLevel('OL')]);
        listItem.format.direction = 'rtl';
        listItem.blocks.push(createParagraph());

        let capturedDirection: string | undefined;
        handleBlockGroupChildrenSpy.and.callFake((_doc, _node, _group, ctx) => {
            capturedDirection = ctx.implicitFormat.direction;
        });

        handleListItem(document, parent, listItem, context, null);

        expect(capturedDirection).toBe('rtl');
        // implicitFormat must be restored after stackFormat
        expect(context.implicitFormat.direction).toBeUndefined();
    });

    it('List item without direction does not change implicitFormat for children', () => {
        const parent = document.createElement('div');
        const listItem = createListItem([createListLevel('OL')]);
        listItem.blocks.push(createParagraph());

        let capturedDirection: string | undefined;
        context.implicitFormat.direction = 'rtl';
        handleBlockGroupChildrenSpy.and.callFake((_doc, _node, _group, ctx) => {
            capturedDirection = ctx.implicitFormat.direction;
        });

        handleListItem(document, parent, listItem, context, null);

        expect(capturedDirection).toBe('rtl');
    });
});

describe('handleListItem with cache', () => {
    let context: ModelToDomContext;
    let handleBlockGroupChildrenSpy: jasmine.Spy<ContentModelHandler<ContentModelBlockGroup>>;
    let handleListSpy: jasmine.Spy<ContentModelBlockHandler<ContentModelListItem>>;
    let listItemMetadataApplier: jasmine.Spy<ApplyMetadata<
        ListMetadataFormat,
        ContentModelListItemFormat
    >>;
    let onNodeCreatedSpy: jasmine.Spy;

    beforeEach(() => {
        handleBlockGroupChildrenSpy = spyOn(handleBlockGroupChildren, 'handleBlockGroupChildren');
        handleListSpy = spyOn(handleList, 'handleList').and.callThrough();
        onNodeCreatedSpy = jasmine.createSpy('onNodeCreated');
        listItemMetadataApplier = jasmine.createSpy('listItemMetadataApplier');
        context = createModelToDomContext(undefined, {
            modelHandlerOverride: {
                blockGroupChildren: handleBlockGroupChildrenSpy,
                list: handleListSpy,
            },
            formatApplierOverride: {
                listItemThread: null,
            },
            metadataAppliers: {
                listItem: { applierFunction: listItemMetadataApplier },
            },
        });
        context.onNodeCreated = onNodeCreatedSpy;
        spyOn(applyFormat, 'applyFormat').and.callThrough();
    });

    it('Reuse cached LI', () => {
        const fragment = document.createDocumentFragment();
        const parent = document.createElement('ol');
        const listItem = createListItem([createListLevel('OL')]);
        const cachedLI = document.createElement('li');

        listItem.cachedElement = cachedLI;
        fragment.appendChild(parent);
        context.listFormat.threadItemCounts = [0];
        context.listFormat.nodeStack = [
            {
                node: fragment,
                refNode: null,
            },
            {
                node: parent,
                listType: 'OL',
                refNode: null,
            },
        ];
        handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe('<ol><li></li></ol>');
        expect(context.listFormat).toEqual({
            threadItemCounts: [0],
            nodeStack: [
                {
                    node: fragment,
                    refNode: null,
                },
                {
                    node: parent,
                    listType: 'OL',
                    refNode: null,
                },
            ],
            currentLevel: 0,
        });
        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(applyFormat.applyFormat).toHaveBeenCalledTimes(3);
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemElement,
            listItem.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.segment,
            listItem.formatHolder.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemThread,
            listItem.levels[0].format,
            context
        );
        expect(listItemMetadataApplier).toHaveBeenCalledWith(null, listItem.format, context);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            parent.firstChild as HTMLElement,
            listItem,
            context
        );
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [],
            removedBlockElements: [],
        });
        expect(onNodeCreatedSpy).not.toHaveBeenCalled();
    });

    it('No cached LI', () => {
        const fragment = document.createDocumentFragment();
        const parent = document.createElement('ol');
        const listItem = createListItem([createListLevel('OL')]);

        fragment.appendChild(parent);
        context.listFormat.threadItemCounts = [0];
        context.listFormat.nodeStack = [
            {
                node: fragment,
                refNode: null,
            },
            {
                node: parent,
                listType: 'OL',
                refNode: null,
            },
        ];
        handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe('<ol><li></li></ol>');
        expect(context.listFormat).toEqual({
            threadItemCounts: [0],
            nodeStack: [
                {
                    node: fragment,
                    refNode: null,
                },
                {
                    node: parent,
                    listType: 'OL',
                    refNode: null,
                },
            ],
            currentLevel: 0,
        });
        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(applyFormat.applyFormat).toHaveBeenCalledTimes(3);
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemElement,
            listItem.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.segment,
            listItem.formatHolder.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemThread,
            listItem.levels[0].format,
            context
        );
        expect(listItemMetadataApplier).toHaveBeenCalledWith(null, listItem.format, context);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            parent.firstChild as HTMLElement,
            listItem,
            context
        );
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [parent.firstChild as HTMLElement],
            removedBlockElements: [],
        });
        expect(onNodeCreatedSpy).toHaveBeenCalledWith(listItem, parent.firstChild as HTMLElement);
        expect(listItem.cachedElement).toBe(parent.firstChild as HTMLLIElement);
    });

    it('Reuse cached LI when LI is in DOM', () => {
        const fragment = document.createDocumentFragment();
        const parent = document.createElement('ol');
        const listItem = createListItem([createListLevel('OL')]);
        const cachedLI = document.createElement('li');

        listItem.cachedElement = cachedLI;
        fragment.appendChild(parent);
        parent.appendChild(cachedLI);

        context.listFormat.threadItemCounts = [0];
        context.listFormat.nodeStack = [
            {
                node: fragment,
                refNode: null,
            },
            {
                node: parent,
                listType: 'OL',
                refNode: cachedLI,
            },
        ];

        handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe('<ol><li></li></ol>');
        expect(context.listFormat).toEqual({
            threadItemCounts: [0],
            nodeStack: [
                {
                    node: fragment,
                    refNode: null,
                },
                {
                    node: parent,
                    listType: 'OL',
                    refNode: cachedLI.nextSibling,
                },
            ],
            currentLevel: 0,
        });

        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(applyFormat.applyFormat).toHaveBeenCalledTimes(3);
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemElement,
            listItem.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.segment,
            listItem.formatHolder.format,
            context
        );
        expect(applyFormat.applyFormat).toHaveBeenCalledWith(
            parent.firstChild as HTMLElement,
            context.formatAppliers.listItemThread,
            listItem.levels[0].format,
            context
        );
        expect(listItemMetadataApplier).toHaveBeenCalledWith(null, listItem.format, context);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledTimes(1);
        expect(handleBlockGroupChildrenSpy).toHaveBeenCalledWith(
            document,
            parent.firstChild as HTMLElement,
            listItem,
            context
        );
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [],
            removedBlockElements: [],
        });
        expect(onNodeCreatedSpy).not.toHaveBeenCalled();
    });

    it('Reuse cached LI when LI is not in current place', () => {
        const fragment = document.createDocumentFragment();
        const parent = document.createElement('ol');
        const child = document.createElement('ul');
        const listItem = createListItem([createListLevel('OL')]);
        const cachedLI = document.createElement('li');

        listItem.cachedElement = cachedLI;
        fragment.appendChild(parent);
        parent.appendChild(child);
        parent.appendChild(cachedLI);

        context.listFormat.threadItemCounts = [0];
        context.listFormat.nodeStack = [
            {
                node: fragment,
                refNode: null,
            },
            {
                node: parent,
                listType: 'OL',
                refNode: child,
            },
        ];

        handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe('<ol><li></li></ol>');
        expect(context.listFormat).toEqual({
            threadItemCounts: [0],
            nodeStack: [
                {
                    node: fragment,
                    refNode: null,
                },
                {
                    node: parent,
                    listType: 'OL',
                    refNode: cachedLI.nextSibling,
                },
            ],
            currentLevel: 0,
        });

        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [],
            removedBlockElements: [child],
        });
        expect(onNodeCreatedSpy).not.toHaveBeenCalled();
    });

    it('Reuse cached LI when LI is already in a different level', () => {
        const fragment = document.createDocumentFragment();
        const parent = document.createElement('ol');
        const child = document.createElement('ul');
        const listItem = createListItem([createListLevel('OL'), createListLevel('UL')]);
        const cachedLI = document.createElement('li');
        const li2 = document.createElement('li');

        cachedLI.textContent = 'level 1 item';
        li2.textContent = 'level 2 item';

        listItem.cachedElement = cachedLI;
        fragment.appendChild(parent);
        parent.appendChild(child);
        parent.appendChild(cachedLI);
        parent.appendChild(li2);

        context.listFormat.threadItemCounts = [0];
        context.listFormat.nodeStack = [
            {
                node: fragment,
                refNode: null,
            },
            {
                node: parent,
                listType: 'OL',
                refNode: cachedLI,
            },
            {
                node: child,
                listType: 'UL',
                refNode: null,
            },
        ];

        handleListItem(document, parent, listItem, context, null);

        expect(parent.outerHTML).toBe(
            '<ol><ul><li>level 1 item</li></ul><li>level 2 item</li></ol>'
        );
        expect(context.listFormat).toEqual({
            threadItemCounts: [0],
            nodeStack: [
                {
                    node: fragment,
                    refNode: null,
                },
                {
                    node: parent,
                    listType: 'OL',
                    refNode: li2,
                },
                {
                    node: child,
                    listType: 'UL',
                    refNode: null,
                },
            ],
            currentLevel: 1,
        });

        expect(handleListSpy).toHaveBeenCalledTimes(1);
        expect(handleListSpy).toHaveBeenCalledWith(document, parent, listItem, context, null);
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [],
            removedBlockElements: [],
        });
        expect(onNodeCreatedSpy).not.toHaveBeenCalled();
    });
});
