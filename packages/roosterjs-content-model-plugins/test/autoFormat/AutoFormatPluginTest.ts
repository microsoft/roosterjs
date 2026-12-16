import * as createLink from '../../lib/autoFormat/link/createLink';
import * as formatTextSegmentBeforeSelectionMarker from 'roosterjs-content-model-api/lib/publicApi/utils/formatTextSegmentBeforeSelectionMarker';
import * as setDirection from 'roosterjs-content-model-api/lib/publicApi/block/setDirection';
import * as unlink from '../../lib/autoFormat/link/unlink';
import { AutoFormatOptions } from '../../lib/autoFormat/interface/AutoFormatOptions';
import { AutoFormatPlugin } from '../../lib/autoFormat/AutoFormatPlugin';
import { ChangeSource } from 'roosterjs-content-model-dom';
import { Editor } from 'roosterjs-content-model-core';
import { EditPlugin } from '../../lib/edit/EditPlugin';
import {
    ContentChangedEvent,
    CompositionEndEvent,
    ContentModelDocument,
    ContentModelParagraph,
    ContentModelSelectionMarker,
    ContentModelText,
    EditorInputEvent,
    FormatContentModelOptions,
    IEditor,
    KeyDownEvent,
} from 'roosterjs-content-model-types';

describe('Content Model Auto Format Plugin Test', () => {
    let editor: IEditor;
    let formatTextSegmentBeforeSelectionMarkerSpy: jasmine.Spy<typeof formatTextSegmentBeforeSelectionMarker.formatTextSegmentBeforeSelectionMarker>;
    let triggerEventSpy: jasmine.Spy;

    beforeEach(() => {
        formatTextSegmentBeforeSelectionMarkerSpy = spyOn(
            formatTextSegmentBeforeSelectionMarker,
            'formatTextSegmentBeforeSelectionMarker'
        );
        triggerEventSpy = jasmine.createSpy('triggerEvent');
        editor = ({
            focus: () => {},
            getDOMSelection: () =>
                ({
                    type: 'range',
                    range: {
                        collapsed: true,
                    },
                } as any), // Force return invalid range to go through content model code
            formatContentModel: () => {},
            triggerEvent: triggerEventSpy,
            getDocument: () => document,
        } as any) as IEditor;
    });

    describe('auto direction', () => {
        let block: HTMLDivElement;
        let textNode: Text;
        let getDOMSelectionSpy: jasmine.Spy;
        let setDirectionSpy: jasmine.Spy;

        beforeEach(() => {
            block = document.createElement('div');
            textNode = document.createTextNode('עברית');
            block.appendChild(textNode);
            block.style.direction = 'ltr';
            document.body.appendChild(block);
            getDOMSelectionSpy = jasmine.createSpy('getDOMSelection').and.returnValue({
                type: 'range',
                range: {
                    collapsed: true,
                    startContainer: textNode,
                },
            });
            setDirectionSpy = spyOn(setDirection, 'setDirection');
            editor = ({
                getDOMSelection: getDOMSelectionSpy,
                getDOMHelper: () => ({
                    findClosestElementAncestor: (_node: Node, selector: string) =>
                        block.closest(selector),
                    findClosestBlockElement: () => block,
                }),
            } as any) as IEditor;
        });

        afterEach(() => {
            block.remove();
        });

        function runEvent(event: EditorInputEvent | CompositionEndEvent) {
            const plugin = new AutoFormatPlugin({ autoDirection: true });
            plugin.initialize(editor);
            plugin.onPluginEvent(event);
        }

        it('updates direction after inserting the first RTL character', () => {
            runEvent({
                eventType: 'input',
                rawEvent: { inputType: 'insertText', data: 'ע' } as InputEvent,
            });

            expect(setDirectionSpy).toHaveBeenCalledTimes(1);
            expect(setDirectionSpy).toHaveBeenCalledWith(editor, 'auto');
            expect(getDOMSelectionSpy).toHaveBeenCalledTimes(1);
        });

        it('updates direction after composition ends', () => {
            runEvent({
                eventType: 'compositionEnd',
                rawEvent: { data: 'ע' } as CompositionEvent,
            });

            expect(setDirectionSpy).toHaveBeenCalledTimes(1);
            expect(setDirectionSpy).toHaveBeenCalledWith(editor, 'auto');
        });

        it('updates direction after deleting the first strong character', () => {
            textNode.textContent = 'English';
            block.style.direction = 'rtl';

            runEvent({
                eventType: 'input',
                rawEvent: { inputType: 'deleteContentBackward', data: null } as InputEvent,
            });

            expect(setDirectionSpy).toHaveBeenCalledTimes(1);
            expect(setDirectionSpy).toHaveBeenCalledWith(editor, 'auto');
        });

        it('does not update direction after canceling composition', () => {
            runEvent({
                eventType: 'compositionEnd',
                rawEvent: { data: '' } as CompositionEvent,
            });

            expect(setDirectionSpy).not.toHaveBeenCalled();
        });

        it('does not format the model when direction already matches', () => {
            block.style.direction = 'rtl';

            runEvent({
                eventType: 'input',
                rawEvent: { inputType: 'insertText', data: 'ע' } as InputEvent,
            });

            expect(setDirectionSpy).not.toHaveBeenCalled();
        });

        it('does not inspect the model for weak characters', () => {
            runEvent({
                eventType: 'input',
                rawEvent: { inputType: 'insertText', data: '1' } as InputEvent,
            });

            expect(setDirectionSpy).not.toHaveBeenCalled();
        });

        it('updates an RTL paragraph after inserting the first LTR character', () => {
            textNode.textContent = 'A';
            block.style.direction = 'rtl';

            runEvent({
                eventType: 'input',
                rawEvent: { inputType: 'insertText', data: 'A' } as InputEvent,
            });

            expect(setDirectionSpy).toHaveBeenCalledTimes(1);
            expect(setDirectionSpy).toHaveBeenCalledWith(editor, 'auto');
        });

        it('does not repeatedly check computed style for LTR input', () => {
            textNode.textContent = 'English';
            block.style.direction = '';
            const getComputedStyleSpy = spyOn(window, 'getComputedStyle').and.callThrough();
            const plugin = new AutoFormatPlugin({ autoDirection: true });

            plugin.initialize(editor);
            plugin.onPluginEvent({
                eventType: 'input',
                rawEvent: { inputType: 'insertText', data: 'A' } as InputEvent,
            });
            plugin.onPluginEvent({
                eventType: 'input',
                rawEvent: { inputType: 'insertText', data: 'B' } as InputEvent,
            });

            expect(getComputedStyleSpy).toHaveBeenCalledTimes(1);
            expect(setDirectionSpy).not.toHaveBeenCalled();
        });

        it('does not update direction when the option is disabled', () => {
            const plugin = new AutoFormatPlugin();
            plugin.initialize(editor);
            plugin.onPluginEvent({
                eventType: 'input',
                rawEvent: { inputType: 'insertText', data: 'ע' } as InputEvent,
            });

            expect(setDirectionSpy).not.toHaveBeenCalled();
        });
    });

    describe('automatic list direction in the editor', () => {
        let contentDiv: HTMLDivElement;
        let listEditor: Editor;

        beforeEach(() => {
            contentDiv = document.createElement('div');
            document.body.appendChild(contentDiv);
            listEditor = new Editor(contentDiv, {
                plugins: [new EditPlugin(), new AutoFormatPlugin({ autoDirection: true })],
            });
        });

        afterEach(() => {
            listEditor.dispose();
            contentDiv.remove();
        });

        function editItem(index: number, text: string, inputType: string, data: string | null) {
            const item = contentDiv.querySelectorAll('li')[index];
            const textNode = document.createTextNode(text);
            item.replaceChildren(textNode);
            const range = document.createRange();
            range.setStart(textNode, text.length);
            range.collapse(true);
            listEditor.setDOMSelection({ type: 'range', range, isReverted: false });
            contentDiv.dispatchEvent(new InputEvent('input', { inputType, data, bubbles: true }));
        }

        function selectText(node: Node, offset: number) {
            const range = document.createRange();
            range.setStart(node, offset);
            range.collapse(true);
            listEditor.setDOMSelection({ type: 'range', range, isReverted: false });
        }

        function insertHebrew(node: Node) {
            selectText(node, node.textContent!.length);
            contentDiv.dispatchEvent(
                new InputEvent('input', {
                    inputType: 'insertText',
                    data: 'ע',
                    bubbles: true,
                })
            );
        }

        it('updates a separate bullet-style list without changing the preceding list', () => {
            contentDiv.innerHTML =
                '<ul style="direction:ltr;list-style-type:disc"><li>English</li></ul>' +
                '<ul style="direction:ltr;list-style-type:square"><li>עברית</li></ul>';

            insertHebrew(contentDiv.querySelectorAll('li')[1].firstChild!);

            const lists = contentDiv.querySelectorAll('ul');
            expect(lists.length).toBe(2);
            expect(getComputedStyle(lists[0]).direction).toBe('ltr');
            expect(getComputedStyle(lists[1]).direction).toBe('rtl');
        });

        it('does not change direction for a sibling sublist of a later outer item', () => {
            contentDiv.innerHTML =
                '<ol style="direction:ltr"><li>English</li><li>Later</li>' +
                '<ol><li>עברית</li></ol></ol>';
            const formatSpy = spyOn(listEditor, 'formatContentModel').and.callThrough();

            insertHebrew(contentDiv.querySelectorAll('li')[2].firstChild!);

            expect(formatSpy).not.toHaveBeenCalled();
            contentDiv.querySelectorAll('ol').forEach(list => {
                expect(getComputedStyle(list).direction).toBe('ltr');
            });
        });

        ['td', 'th'].forEach(cellTag => {
            it(`updates a ${cellTag} paragraph independently of the outer list`, () => {
                contentDiv.innerHTML =
                    '<ul style="direction:ltr"><li>English</li><li><table><tbody><tr>' +
                    `<${cellTag}><div style="direction:ltr">עברית</div></${cellTag}>` +
                    '</tr></tbody></table></li></ul>';

                insertHebrew(contentDiv.querySelector(`${cellTag} div`)!.firstChild!);

                expect(getComputedStyle(contentDiv.querySelector('ul')!).direction).toBe('ltr');
                expect(
                    getComputedStyle(contentDiv.querySelector(`${cellTag} div`)!).direction
                ).toBe('rtl');
            });
        });

        it('ignores sublist text when detecting the first outer item direction', () => {
            contentDiv.innerHTML =
                '<ul style="direction:ltr"><li>123<ul><li>English</li></ul>' +
                '<div>עברית</div></li><li>Later</li></ul>';

            insertHebrew(contentDiv.querySelector('li > div')!.firstChild!);

            expect(getComputedStyle(contentDiv.querySelector('ul')!).direction).toBe('rtl');
        });

        it('updates direction after model-handled Backspace removes the first strong character', () => {
            contentDiv.innerHTML = '<ul style="direction:rtl"><li>אEnglish</li><li>עברית</li></ul>';
            selectText(contentDiv.querySelector('li')!.firstChild!, 1);
            const inputSpy = jasmine.createSpy('input');
            contentDiv.addEventListener('input', inputSpy);
            const event = new KeyboardEvent('keydown', {
                key: 'Backspace',
                keyCode: 8,
                which: 8,
                bubbles: true,
                cancelable: true,
            });

            contentDiv.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(inputSpy).not.toHaveBeenCalled();
            expect(contentDiv.querySelector('li')!.textContent).toBe('English');
            expect(getComputedStyle(contentDiv.querySelector('ul')!).direction).toBe('ltr');
        });

        it('updates direction after model-handled Delete removes the first strong character', () => {
            contentDiv.innerHTML =
                '<ul style="direction:rtl"><li><span>א</span>English</li><li>עברית</li></ul>';
            selectText(contentDiv.querySelector('span')!.firstChild!, 0);
            const event = new KeyboardEvent('keydown', {
                key: 'Delete',
                keyCode: 46,
                which: 46,
                bubbles: true,
                cancelable: true,
            });

            contentDiv.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(contentDiv.querySelector('li')!.textContent).toBe('English');
            expect(getComputedStyle(contentDiv.querySelector('ul')!).direction).toBe('ltr');
        });

        it('uses the LTR fallback after deletion leaves only weak characters', () => {
            contentDiv.innerHTML = '<ul style="direction:rtl"><li>א123</li><li>עברית</li></ul>';
            selectText(contentDiv.querySelector('li')!.firstChild!, 1);
            const event = new KeyboardEvent('keydown', {
                key: 'Backspace',
                keyCode: 8,
                which: 8,
                bubbles: true,
                cancelable: true,
            });

            contentDiv.dispatchEvent(event);

            expect(event.defaultPrevented).toBe(true);
            expect(contentDiv.querySelector('li')!.textContent).toBe('123');
            expect(getComputedStyle(contentDiv.querySelector('ul')!).direction).toBe('ltr');
        });

        ['ol', 'ul'].forEach((listType: 'ol' | 'ul') => {
            ['ltr', 'rtl'].forEach((direction: 'ltr' | 'rtl') => {
                it(`preserves ${direction} direction in ${listType} lists until the first item changes direction`, () => {
                    const firstText =
                        direction === 'ltr' ? 'English' : '\u05e2\u05d1\u05e8\u05d9\u05ea';
                    const laterText =
                        direction === 'ltr' ? '\u05e2\u05d1\u05e8\u05d9\u05ea' : 'English';
                    const oppositeDirection = direction === 'ltr' ? 'rtl' : 'ltr';
                    const list = document.createElement(listType);
                    list.style.direction = direction;
                    [firstText, ''].forEach(text => {
                        const item = document.createElement('li');
                        item.textContent = text;
                        list.appendChild(item);
                    });
                    contentDiv.replaceChildren(list);
                    const formatSpy = spyOn(listEditor, 'formatContentModel').and.callThrough();

                    editItem(1, laterText, 'insertText', laterText);

                    expect(formatSpy).not.toHaveBeenCalled();
                    expect(getComputedStyle(contentDiv.querySelector(listType)!).direction).toBe(
                        direction
                    );

                    const nestedList = document.createElement(listType);
                    nestedList.appendChild(document.createElement('li'));
                    contentDiv.querySelectorAll('li')[1].appendChild(nestedList);

                    editItem(2, laterText, 'insertText', laterText);

                    expect(formatSpy).not.toHaveBeenCalled();
                    expect(getComputedStyle(contentDiv.querySelector(listType)!).direction).toBe(
                        direction
                    );

                    editItem(0, laterText + firstText, 'insertText', laterText);

                    expect(formatSpy).toHaveBeenCalledTimes(1);
                    expect(getComputedStyle(contentDiv.querySelector(listType)!).direction).toBe(
                        oppositeDirection
                    );

                    editItem(0, firstText, 'deleteContentForward', null);

                    expect(formatSpy).toHaveBeenCalledTimes(2);
                    expect(getComputedStyle(contentDiv.querySelector(listType)!).direction).toBe(
                        direction
                    );
                    contentDiv.querySelectorAll('li').forEach(item => {
                        expect(getComputedStyle(item).direction).toBe(direction);
                    });
                });
            });
        });
    });

    describe('onPluginEvent - keyboardListTrigger', () => {
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            format: {},
            isSelected: true,
        };
        function runTest(
            event: EditorInputEvent,
            testBullet: boolean,
            expectResult: ContentModelDocument,
            options: AutoFormatOptions,
            shouldCallFormat: boolean
        ) {
            const plugin = new AutoFormatPlugin(options);
            plugin.initialize(editor);

            const textSegment: ContentModelText = {
                segmentType: 'Text',
                text: testBullet ? '*' : '1)',
                format: {},
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                segments: [textSegment, marker],
                format: {},
            };
            const inputModel: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [paragraph],
                format: {},
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    inputModel,
                    textSegment,
                    paragraph,
                    {},
                    { deletedEntities: [], newEntities: [], newImages: [] }
                );

                return true;
            });

            plugin.onPluginEvent(event);

            expect(formatTextSegmentBeforeSelectionMarkerSpy).toHaveBeenCalledTimes(
                shouldCallFormat ? 1 : 0
            );
            expect(inputModel).toEqual(expectResult);
        }

        it('should trigger keyboardListTrigger', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', defaultPrevented: false, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'ListItem',
                            levels: [
                                {
                                    listType: 'UL',
                                    format: {
                                        startNumberOverride: 1,
                                        direction: undefined,
                                        textAlign: undefined,
                                        marginBottom: undefined,
                                        marginTop: undefined,
                                    },
                                    dataset: {
                                        editingInfo:
                                            '{"applyListStyleFromLevel":false,"unorderedStyleType":1}',
                                    },
                                },
                            ],

                            formatHolder: {
                                segmentType: 'SelectionMarker',
                                isSelected: false,
                                format: {
                                    fontFamily: undefined,
                                    fontSize: undefined,
                                    textColor: undefined,
                                },
                            },
                            format: {},
                            blocks: [
                                {
                                    blockType: 'Paragraph',
                                    format: {},
                                    segments: [
                                        marker,
                                        {
                                            segmentType: 'Br',
                                            format: {},
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
                {
                    autoBullet: true,
                    autoNumbering: true,
                },
                true
            );
        });

        it('should not trigger keyboardListTrigger', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: '*', defaultPrevented: false, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    format: {},
                                    text: '*',
                                },
                                marker,
                            ],
                        },
                    ],
                },
                {
                    autoBullet: true,
                    autoNumbering: true,
                },
                false
            );
        });

        it('should not trigger keyboardListTrigger', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', defaultPrevented: false, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                false,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    format: {},
                                    text: '1)',
                                },
                                marker,
                            ],
                        },
                    ],
                },
                { autoBullet: false, autoNumbering: false },
                true
            );
        });

        it('should trigger keyboardListTrigger with auto bullet only', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', defaultPrevented: false, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'ListItem',
                            levels: [
                                {
                                    listType: 'UL',
                                    format: {
                                        startNumberOverride: 1,
                                        direction: undefined,
                                        textAlign: undefined,
                                        marginBottom: undefined,
                                        marginTop: undefined,
                                    },
                                    dataset: {
                                        editingInfo:
                                            '{"applyListStyleFromLevel":false,"unorderedStyleType":1}',
                                    },
                                },
                            ],

                            formatHolder: {
                                segmentType: 'SelectionMarker',
                                isSelected: false,
                                format: {
                                    fontFamily: undefined,
                                    fontSize: undefined,
                                    textColor: undefined,
                                },
                            },
                            format: {},
                            blocks: [
                                {
                                    blockType: 'Paragraph',
                                    format: {},
                                    segments: [
                                        marker,
                                        {
                                            segmentType: 'Br',
                                            format: {},
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: false },
                true
            );
        });

        it('should trigger keyboardListTrigger with auto numbering only', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', defaultPrevented: false, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                false,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'ListItem',
                            levels: [
                                {
                                    listType: 'OL',
                                    format: {
                                        startNumberOverride: 1,
                                        direction: undefined,
                                        textAlign: undefined,
                                        marginBottom: undefined,
                                        marginTop: undefined,
                                    },
                                    dataset: {
                                        editingInfo:
                                            '{"applyListStyleFromLevel":false,"orderedStyleType":3}',
                                    },
                                },
                            ],

                            formatHolder: {
                                segmentType: 'SelectionMarker',
                                isSelected: false,
                                format: {
                                    fontFamily: undefined,
                                    fontSize: undefined,
                                    textColor: undefined,
                                },
                            },
                            format: {},
                            blocks: [
                                {
                                    blockType: 'Paragraph',
                                    format: {},
                                    segments: [
                                        marker,
                                        {
                                            segmentType: 'Br',
                                            format: {},
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
                { autoBullet: false, autoNumbering: true },
                true
            );
        });

        it('should not trigger keyboardListTrigger if the input type is different from insertText', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { key: ' ', defaultPrevented: false, inputType: 'test' } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    format: {},
                                    text: '*',
                                },
                                marker,
                            ],
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: true },
                false
            );
        });

        it('should trigger keyboardListTrigger with no margins', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', defaultPrevented: false, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'ListItem',
                            levels: [
                                {
                                    listType: 'UL',
                                    format: {
                                        startNumberOverride: 1,
                                        direction: undefined,
                                        textAlign: undefined,
                                        marginBottom: '0px',
                                        marginTop: '0px',
                                    },
                                    dataset: {
                                        editingInfo:
                                            '{"applyListStyleFromLevel":false,"unorderedStyleType":1}',
                                    },
                                },
                            ],

                            formatHolder: {
                                segmentType: 'SelectionMarker',
                                isSelected: false,
                                format: {
                                    fontFamily: undefined,
                                    fontSize: undefined,
                                    textColor: undefined,
                                },
                            },
                            format: { marginBottom: '0px', marginTop: '0px' },
                            blocks: [
                                {
                                    blockType: 'Paragraph',
                                    format: {},
                                    segments: [
                                        marker,
                                        {
                                            segmentType: 'Br',
                                            format: {},
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
                {
                    autoBullet: true,
                    autoNumbering: true,
                    removeListMargins: true,
                },
                true
            );
        });
    });

    describe('onPluginEvent - [TAB] - keyboardListTrigger', () => {
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        function runTest(
            event: KeyDownEvent,
            testBullet: boolean,
            expectResult: ContentModelDocument,
            options: AutoFormatOptions,
            shouldCallFormat: boolean,
            shouldPreventDefault: boolean
        ) {
            const plugin = new AutoFormatPlugin(options);
            plugin.initialize(editor);

            const textSegment: ContentModelText = {
                segmentType: 'Text',
                text: testBullet ? '*' : '1)',
                format: {},
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                segments: [textSegment, marker],
                format: {},
            };
            const inputModel: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [paragraph],
                format: {},
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    inputModel,
                    textSegment,
                    paragraph,
                    {},
                    { newEntities: [], newImages: [], deletedEntities: [] }
                );

                return true;
            });

            plugin.onPluginEvent(event);

            expect(formatTextSegmentBeforeSelectionMarkerSpy).toHaveBeenCalledTimes(
                shouldCallFormat ? 1 : 0
            );
            expect(inputModel).toEqual(expectResult);
            expect(event.rawEvent.preventDefault).toHaveBeenCalledTimes(
                shouldPreventDefault ? 1 : 0
            );
        }

        it('[TAB] should trigger keyboardListTrigger bullet ', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'ListItem',
                            blocks: [
                                {
                                    blockType: 'Paragraph',
                                    segments: [marker, { segmentType: 'Br', format: {} }],
                                    format: {},
                                },
                            ],
                            levels: [
                                {
                                    listType: 'UL',
                                    format: {
                                        startNumberOverride: 1,
                                        direction: undefined,
                                        textAlign: undefined,
                                        marginBottom: undefined,
                                        marginTop: undefined,
                                    },
                                    dataset: {
                                        editingInfo:
                                            '{"applyListStyleFromLevel":false,"unorderedStyleType":1}',
                                    },
                                },
                            ],
                            formatHolder: {
                                segmentType: 'SelectionMarker',
                                isSelected: false,
                                format: {
                                    fontFamily: undefined,
                                    fontSize: undefined,
                                    textColor: undefined,
                                },
                            },
                            format: {},
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: false },
                true,
                true
            );
        });

        it('[TAB] should trigger keyboardListTrigger numbering ', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                false,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'ListItem',
                            blocks: [
                                {
                                    blockType: 'Paragraph',
                                    segments: [marker, { segmentType: 'Br', format: {} }],
                                    format: {},
                                },
                            ],
                            levels: [
                                {
                                    listType: 'OL',
                                    format: {
                                        startNumberOverride: 1,
                                        direction: undefined,
                                        textAlign: undefined,
                                        marginBottom: undefined,
                                        marginTop: undefined,
                                    },
                                    dataset: {
                                        editingInfo:
                                            '{"applyListStyleFromLevel":false,"orderedStyleType":3}',
                                    },
                                },
                            ],
                            formatHolder: {
                                segmentType: 'SelectionMarker',
                                isSelected: false,
                                format: {
                                    fontFamily: undefined,
                                    fontSize: undefined,
                                    textColor: undefined,
                                },
                            },
                            format: {},
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: true },
                true,
                true
            );
        });

        it('[TAB] should not trigger keyboardListTrigger numbering ', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                false,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '1)',
                                    format: {},
                                },
                                marker,
                            ],
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: false },
                true,
                false
            );
        });

        it('[TAB] should not trigger keyboardListTrigger bullet ', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '*',
                                    format: {},
                                },
                                marker,
                            ],
                        },
                    ],
                },
                { autoBullet: false, autoNumbering: false },
                true,
                false
            );
        });

        it('[TAB] should not trigger keyboardListTrigger - not tab ', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Ctrl',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '*',
                                    format: {},
                                },
                                marker,
                            ],
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: true },
                false,
                false
            );
        });

        it('[TAB] should not trigger keyboardListTrigger - default prevented ', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: true,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '*',
                                    format: {},
                                },
                                marker,
                            ],
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: true },
                false,
                false
            );
        });

        it('[TAB] should not trigger keyboardListTrigger - handledByEditFeature', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
                handledByEditFeature: true,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '*',
                                    format: {},
                                },
                                marker,
                            ],
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: true },
                false,
                false
            );
        });

        it('[TAB] should not trigger keyboardListTrigger - shift key', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    shiftKey: true,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
                handledByEditFeature: true,
            };
            runTest(
                event,
                true,
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '*',
                                    format: {},
                                },
                                marker,
                            ],
                        },
                    ],
                },
                { autoBullet: true, autoNumbering: true },
                false,
                false
            );
        });
    });

    describe('onPluginEvent - createLink', () => {
        let createLinkSpy: jasmine.Spy;

        beforeEach(() => {
            createLinkSpy = spyOn(createLink, 'createLink');
        });

        function runTest(
            event: ContentChangedEvent,
            shouldCallTrigger: boolean,
            options: AutoFormatOptions
        ) {
            const plugin = new AutoFormatPlugin(options as AutoFormatOptions);
            plugin.initialize(editor);

            plugin.onPluginEvent(event);

            if (shouldCallTrigger) {
                expect(createLinkSpy).toHaveBeenCalledWith(editor, options);
            } else {
                expect(createLinkSpy).not.toHaveBeenCalled();
            }
        }

        it('should call createLink', () => {
            const event: ContentChangedEvent = {
                eventType: 'contentChanged',
                source: 'Paste',
            };
            runTest(event, true, {
                autoLink: true,
                autoMailto: true,
                autoTel: true,
            });
        });

        it('should not  call createLink - autoLink disabled', () => {
            const event: ContentChangedEvent = {
                eventType: 'contentChanged',
                source: 'Paste',
            };
            runTest(event, false, { autoLink: false, autoMailto: false, autoTel: false });
        });

        it('should not  call createLink - not paste', () => {
            const event: ContentChangedEvent = {
                eventType: 'contentChanged',
                source: 'Format',
            };
            runTest(event, false, {
                autoLink: true,
                autoMailto: true,
                autoTel: true,
            });
        });
    });

    describe('onPluginEvent - unlink', () => {
        let unlinkSpy: jasmine.Spy;

        beforeEach(() => {
            unlinkSpy = spyOn(unlink, 'unlink');
        });

        function runTest(
            event: KeyDownEvent,
            shouldCallTrigger: boolean,
            options?: {
                autoUnlink: boolean;
            }
        ) {
            const plugin = new AutoFormatPlugin(options as AutoFormatOptions);
            plugin.initialize(editor);

            plugin.onPluginEvent(event);

            if (shouldCallTrigger) {
                expect(unlinkSpy).toHaveBeenCalledWith(editor, event.rawEvent);
            } else {
                expect(unlinkSpy).not.toHaveBeenCalled();
            }
        }

        it('should call unlink', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: { key: 'Backspace', preventDefault: () => {} } as any,
            };
            runTest(event, true, {
                autoUnlink: true,
            });
        });

        it('should not call unlink - disable options', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: { key: 'Backspace', preventDefault: () => {} } as any,
            };
            runTest(event, false, {
                autoUnlink: false,
            });
        });

        it('should not call unlink - not backspace', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: { key: ' ', preventDefault: () => {} } as any,
            };
            runTest(event, false);
        });
    });

    describe('onPluginEvent - promoteLink', () => {
        function runTest(
            event: EditorInputEvent,
            text: string,
            expectResult: ContentModelParagraph,
            options: AutoFormatOptions,
            shouldCallFormat: boolean,
            expectedOptions: FormatContentModelOptions
        ) {
            const plugin = new AutoFormatPlugin(options as AutoFormatOptions);
            plugin.initialize(editor);

            const segment: ContentModelText = {
                segmentType: 'Text',
                text,
                format: {},
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                segments: [segment],
                format: {},
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    null!,
                    segment,
                    paragraph,
                    {},
                    { deletedEntities: [], newEntities: [], newImages: [] }
                );

                expect(options?.changeSource).toEqual(expectedOptions.changeSource);
                expect(options?.apiName).toEqual(expectedOptions.apiName);
                expect(JSON.stringify(options?.getChangeData?.())).toEqual(
                    JSON.stringify(expectedOptions.getChangeData?.())
                );

                return true;
            });

            plugin.onPluginEvent(event);

            expect(formatTextSegmentBeforeSelectionMarkerSpy).toHaveBeenCalledTimes(
                shouldCallFormat ? 1 : 0
            );
            expect(paragraph).toEqual(expectResult);
        }

        it('should call promoteLink', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            const link = document.createElement('a');
            link.href = 'www.test.com';
            link.textContent = 'www.test.com';
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                            isSelected: undefined,
                            link: {
                                format: {
                                    href: 'http://www.test.com',
                                    underline: true,
                                },
                                dataset: {},
                            },
                        },
                    ],
                },
                {
                    autoLink: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('should call promoteLink | autoTel', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };

            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoTel: true,
                },
                true,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });

        it('should call promoteLink with telephone | autoTel', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            const link = document.createElement('a');
            link.href = 'tel:9999999';
            link.textContent = 'tel:9999999';
            runTest(
                event,
                'tel:9999999',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'tel:9999999',
                            format: {},
                            isSelected: undefined,
                            link: {
                                dataset: {},
                                format: {
                                    href: 'tel:9999999',
                                    underline: true,
                                },
                            },
                        },
                    ],
                },
                {
                    autoTel: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('should call promoteLink | autoMailto', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoMailto: true,
                },
                true,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });

        it('should call promoteLink with mailto | autoMailto', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            const link = document.createElement('a');
            link.href = 'mailto:test@mail.com';
            link.textContent = 'mailto:test@mail.com';
            runTest(
                event,
                'mailto:test@mail.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'mailto:test@mail.com',
                            format: {},
                            isSelected: undefined,
                            link: {
                                dataset: {},
                                format: {
                                    href: 'mailto:test@mail.com',
                                    underline: true,
                                },
                            },
                        },
                    ],
                },
                {
                    autoMailto: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('should not call promoteLink - disable options', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoLink: false,
                },
                true,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });

        it('should not call promoteLink - not space', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: 'Backspace',
                    preventDefault: () => {},
                    inputType: 'insertText',
                } as any,
            };
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoLink: true,
                },
                false,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: undefined,
                }
            );
        });
    });

    describe('onPluginEvent [TAB/Enter] - promoteLink', () => {
        function runTest(
            event: KeyDownEvent,
            text: string,
            expectResult: ContentModelParagraph,
            options: AutoFormatOptions,
            shouldCallFormat: boolean,
            expectedOptions: FormatContentModelOptions
        ) {
            const plugin = new AutoFormatPlugin(options as AutoFormatOptions);
            plugin.initialize(editor);

            const segment: ContentModelText = {
                segmentType: 'Text',
                text,
                format: {},
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                segments: [segment],
                format: {},
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    null!,
                    segment,
                    paragraph,
                    {},
                    { deletedEntities: [], newEntities: [], newImages: [] }
                );

                expect(options?.changeSource).toEqual(expectedOptions.changeSource);
                expect(options?.apiName).toEqual(expectedOptions.apiName);
                expect(JSON.stringify(options?.getChangeData?.())).toEqual(
                    JSON.stringify(expectedOptions.getChangeData?.())
                );

                return true;
            });

            plugin.onPluginEvent(event);

            expect(formatTextSegmentBeforeSelectionMarkerSpy).toHaveBeenCalledTimes(
                shouldCallFormat ? 1 : 0
            );
            expect(paragraph).toEqual(expectResult);
        }

        it('[TAB] should call promoteLink ', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            const link = document.createElement('a');
            link.href = 'www.test.com';
            link.textContent = 'www.test.com';
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                            isSelected: undefined,
                            link: {
                                format: {
                                    href: 'http://www.test.com',
                                    underline: true,
                                },
                                dataset: {},
                            },
                        },
                    ],
                },
                {
                    autoLink: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('[TAB] should call promoteLink | autoTel', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoTel: true,
                },
                true,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });

        it('[TAB] should call promoteLink with telephone | autoTel', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            const link = document.createElement('a');
            link.href = 'tel:9999999';
            link.textContent = 'tel:9999999';
            runTest(
                event,
                'tel:9999999',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'tel:9999999',
                            format: {},
                            isSelected: undefined,
                            link: {
                                dataset: {},
                                format: {
                                    href: 'tel:9999999',
                                    underline: true,
                                },
                            },
                        },
                    ],
                },
                {
                    autoTel: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('[TAB] should call promoteLink | autoMailto', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoMailto: true,
                },
                true,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });

        it('[TAB] should call promoteLink with mailto | autoMailto', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Tab',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            const link = document.createElement('a');
            link.href = 'mailto:test@mail.com';
            link.textContent = 'mailto:test@mail.com';
            runTest(
                event,
                'mailto:test@mail.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'mailto:test@mail.com',
                            format: {},
                            isSelected: undefined,
                            link: {
                                dataset: {},
                                format: {
                                    href: 'mailto:test@mail.com',
                                    underline: true,
                                },
                            },
                        },
                    ],
                },
                {
                    autoMailto: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('[Enter] should call promoteLink ', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            const link = document.createElement('a');
            link.href = 'www.test.com';
            link.textContent = 'www.test.com';
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                            isSelected: undefined,
                            link: {
                                format: {
                                    href: 'http://www.test.com',
                                    underline: true,
                                },
                                dataset: {},
                            },
                        },
                    ],
                },
                {
                    autoLink: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('[Enter] should call promoteLink | autoTel', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoTel: true,
                },
                true,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });

        it('[Enter] should call promoteLink with telephone | autoTel', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            const link = document.createElement('a');
            link.href = 'tel:9999999';
            link.textContent = 'tel:9999999';
            runTest(
                event,
                'tel:9999999',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'tel:9999999',
                            format: {},
                            isSelected: undefined,
                            link: {
                                dataset: {},
                                format: {
                                    href: 'tel:9999999',
                                    underline: true,
                                },
                            },
                        },
                    ],
                },
                {
                    autoTel: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('[Enter] should call promoteLink | autoMailto', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoMailto: true,
                },
                true,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });

        it('[Enter] should call promoteLink with mailto | autoMailto', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            const link = document.createElement('a');
            link.href = 'mailto:test@mail.com';
            link.textContent = 'mailto:test@mail.com';
            runTest(
                event,
                'mailto:test@mail.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'mailto:test@mail.com',
                            format: {},
                            isSelected: undefined,
                            link: {
                                dataset: {},
                                format: {
                                    href: 'mailto:test@mail.com',
                                    underline: true,
                                },
                            },
                        },
                    ],
                },
                {
                    autoMailto: true,
                },
                true,
                {
                    changeSource: ChangeSource.AutoLink,
                    apiName: 'autoLink',
                    getChangeData: () => link,
                }
            );
        });

        it('should not call promoteLink - disable options', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoLink: false,
                },
                true,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });

        it('should not call promoteLink - not ENTER OR TAB', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'k',
                    defaultPrevented: false,
                    handledByEditFeature: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                'www.test.com',
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'www.test.com',
                            format: {},
                        },
                    ],
                },
                {
                    autoLink: true,
                },
                false,
                {
                    changeSource: '',
                    apiName: '',
                    getChangeData: undefined,
                }
            );
        });
    });

    describe('onPluginEvent - transformHyphen', () => {
        function runTest(
            event: EditorInputEvent,
            expectedResult: ContentModelDocument,
            options: AutoFormatOptions,
            shouldCallFormat: boolean
        ) {
            const plugin = new AutoFormatPlugin(options);
            plugin.initialize(editor);

            const segment: ContentModelText = {
                segmentType: 'Text',
                text: 'test--test ',
                format: {},
            };
            const selectionMarker: ContentModelSelectionMarker = {
                segmentType: 'SelectionMarker',
                format: {},
                isSelected: true,
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                segments: [segment, selectionMarker],
                format: {},
            };
            const model: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [paragraph],
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    model,
                    segment,
                    paragraph,
                    {},
                    { newEntities: [], newImages: [], deletedEntities: [] }
                );

                return true;
            });

            plugin.onPluginEvent(event);

            expect(formatTextSegmentBeforeSelectionMarkerSpy).toHaveBeenCalledTimes(
                shouldCallFormat ? 1 : 0
            );
            expect(model).toEqual(expectedResult);
        }

        it('should call transformHyphen', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                {
                    blockGroupType: 'Document',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'test—test',
                                    format: {},
                                    isSelected: undefined,
                                },
                                {
                                    segmentType: 'Text',
                                    text: ' ',
                                    format: {},
                                    isSelected: undefined,
                                },
                                {
                                    segmentType: 'SelectionMarker',
                                    format: {},
                                    isSelected: true,
                                },
                            ],
                            format: {},
                        },
                    ],
                },
                {
                    autoHyphen: true,
                },
                true
            );
        });

        it('should not call transformHyphen - disable options', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                {
                    blockGroupType: 'Document',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'test--test ',
                                    format: {},
                                },
                                {
                                    segmentType: 'SelectionMarker',
                                    format: {},
                                    isSelected: true,
                                },
                            ],
                            format: {},
                        },
                    ],
                },
                {
                    autoHyphen: false,
                },
                true
            );
        });

        it('should not call transformHyphen - not space', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: 'Backspace',
                    preventDefault: () => {},
                    inputType: 'insertText',
                } as any,
            };
            runTest(
                event,
                {
                    blockGroupType: 'Document',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: 'test--test ',
                                    format: {},
                                },
                                {
                                    segmentType: 'SelectionMarker',
                                    format: {},
                                    isSelected: true,
                                },
                            ],
                            format: {},
                        },
                    ],
                },
                {
                    autoHyphen: true,
                },
                false
            );
        });
    });

    describe('onPluginEvent - transformFraction', () => {
        function runTest(
            event: EditorInputEvent,
            expectResult: ContentModelDocument,
            options: AutoFormatOptions,
            shouldCallFormat: boolean
        ) {
            const plugin = new AutoFormatPlugin(options);
            plugin.initialize(editor);

            const segment: ContentModelText = {
                segmentType: 'Text',
                text: '1/2 ',
                format: {},
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                format: {},
                segments: [segment],
            };
            const model: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [paragraph],
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    model,
                    segment,
                    paragraph,
                    {},
                    { newEntities: [], newImages: [], deletedEntities: [] }
                );

                return true;
            });

            plugin.onPluginEvent(event);

            expect(formatTextSegmentBeforeSelectionMarkerSpy).toHaveBeenCalledTimes(
                shouldCallFormat ? 1 : 0
            );
            expect(model).toEqual(expectResult);
        }

        it('should call transformFraction', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                {
                    blockGroupType: 'Document',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '½',
                                    format: {},
                                    isSelected: undefined,
                                },
                                {
                                    segmentType: 'Text',
                                    text: ' ',
                                    format: {},
                                    isSelected: undefined,
                                },
                            ],
                        },
                    ],
                },
                {
                    autoFraction: true,
                },
                true
            );
        });

        it('should not call transformFraction - disable options', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                {
                    blockGroupType: 'Document',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [{ segmentType: 'Text', text: '1/2 ', format: {} }],
                        },
                    ],
                },
                {
                    autoFraction: false,
                },
                true
            );
        });
    });

    describe('onPluginEvent - transformOrdinals', () => {
        function runTest(
            event: EditorInputEvent,
            expectResult: ContentModelDocument,
            options: AutoFormatOptions,
            shouldCallFormat: boolean
        ) {
            const plugin = new AutoFormatPlugin(options);
            plugin.initialize(editor);

            const segment: ContentModelText = {
                segmentType: 'Text',
                text: '1st ',
                format: {},
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                format: {},
                segments: [segment],
            };
            const model: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [paragraph],
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    model,
                    segment,
                    paragraph,
                    {},
                    { newEntities: [], newImages: [], deletedEntities: [] }
                );

                return true;
            });

            plugin.onPluginEvent(event);

            expect(formatTextSegmentBeforeSelectionMarkerSpy).toHaveBeenCalledTimes(
                shouldCallFormat ? 1 : 0
            );
            expect(model).toEqual(expectResult);
        }

        it('should call transformOrdinals', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                {
                    blockGroupType: 'Document',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '1',
                                    format: {},
                                    isSelected: undefined,
                                },
                                {
                                    segmentType: 'Text',
                                    text: 'st',
                                    format: { superOrSubScriptSequence: 'super' },
                                    isSelected: undefined,
                                },
                                {
                                    segmentType: 'Text',
                                    text: ' ',
                                    format: {},
                                    isSelected: undefined,
                                },
                            ],
                        },
                    ],
                },
                {
                    autoOrdinals: true,
                },
                true
            );
        });

        it('should not call transformOrdinals - disable options', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: { data: ' ', preventDefault: () => {}, inputType: 'insertText' } as any,
            };
            runTest(
                event,
                {
                    blockGroupType: 'Document',
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            format: {},
                            segments: [{ segmentType: 'Text', text: '1st ', format: {} }],
                        },
                    ],
                },
                {
                    autoOrdinals: false,
                },
                true
            );
        });
    });

    describe('onPluginEvent - [Enter] - autoHorizontalLine', () => {
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        function runTest(
            event: KeyDownEvent,
            stringInSegment: string,
            expectResult: ContentModelDocument,
            options: AutoFormatOptions
        ) {
            const plugin = new AutoFormatPlugin(options);
            plugin.initialize(editor);

            const textSegment: ContentModelText = {
                segmentType: 'Text',
                text: stringInSegment,
                format: {},
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                segments: [textSegment, marker],
                format: {},
            };
            const inputModel: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [paragraph],
                format: {},
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    inputModel,
                    textSegment,
                    paragraph,
                    {},
                    { newEntities: [], newImages: [], deletedEntities: [] }
                );

                return true;
            });

            plugin.onPluginEvent(event);

            expect(inputModel).toEqual(expectResult);
        }

        it('Add divider ---', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                '---',
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Divider',
                            tagName: 'hr',
                            format: {
                                borderTop: '1px none',
                                borderRight: '1px none',
                                borderBottom: '1px solid',
                                borderLeft: '1px none',
                                width: '98%',
                                display: 'inline-block',
                            },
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
                },
                { autoHorizontalLine: true }
            );
        });

        it('Add divider ===', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                '===',
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Divider',
                            tagName: 'hr',
                            format: {
                                borderTop: '3pt double',
                                borderRight: '3pt none',
                                borderBottom: '3pt none',
                                borderLeft: '3pt none',
                                width: '98%',
                                display: 'inline-block',
                            },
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
                },
                { autoHorizontalLine: true }
            );
        });

        it('Add divider ___', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                '___',
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Divider',
                            tagName: 'hr',
                            format: {
                                borderTop: '1px solid',
                                borderRight: '1px none',
                                borderBottom: '1px solid',
                                borderLeft: '1px none',
                                width: '98%',
                                display: 'inline-block',
                            },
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
                },
                { autoHorizontalLine: true }
            );
        });

        it('Dont add divider _-_', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                '_-_',
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '_-_',
                                    format: {},
                                },
                                { segmentType: 'SelectionMarker', isSelected: true, format: {} },
                            ],
                            format: {},
                        },
                    ],
                },
                { autoHorizontalLine: true }
            );
        });

        it('Dont add divider __', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                '__',
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '__',
                                    format: {},
                                },
                                { segmentType: 'SelectionMarker', isSelected: true, format: {} },
                            ],
                            format: {},
                        },
                    ],
                },
                { autoHorizontalLine: true }
            );
        });

        it('Dont add divider ___, option disabled', () => {
            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };
            runTest(
                event,
                '___',
                {
                    blockGroupType: 'Document',
                    format: {},
                    blocks: [
                        {
                            blockType: 'Paragraph',
                            segments: [
                                {
                                    segmentType: 'Text',
                                    text: '___',
                                    format: {},
                                },
                                { segmentType: 'SelectionMarker', isSelected: true, format: {} },
                            ],
                            format: {},
                        },
                    ],
                },
                { autoHorizontalLine: false }
            );
        });
    });

    describe('shouldHandleInputEventExclusively', () => {
        function runTest(
            event: EditorInputEvent,
            stringInSegment: string,
            expectResult: boolean,
            options: AutoFormatOptions
        ) {
            const marker: ContentModelSelectionMarker = {
                segmentType: 'SelectionMarker',
                format: {},
                isSelected: true,
            };
            const plugin = new AutoFormatPlugin(options);
            plugin.initialize(editor);

            const textSegment: ContentModelText = {
                segmentType: 'Text',
                text: stringInSegment,
                format: {},
            };
            const paragraph: ContentModelParagraph = {
                blockType: 'Paragraph',
                segments: [textSegment, marker],
                format: {},
            };
            const inputModel: ContentModelDocument = {
                blockGroupType: 'Document',
                blocks: [paragraph],
                format: {},
            };

            formatTextSegmentBeforeSelectionMarkerSpy.and.callFake((editor, callback, options) => {
                callback(
                    inputModel,
                    textSegment,
                    paragraph,
                    {},
                    { newEntities: [], newImages: [], deletedEntities: [] }
                );

                return true;
            });

            const result = plugin.willHandleEventExclusively(event);

            expect(result).toEqual(expectResult);
        }

        it('should handle auto numbering with letter and dot', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'a.', true, { autoNumbering: true });
        });

        it('should handle auto bullet list', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, '*', true, { autoBullet: true });
        });

        it('should handle auto link with URL', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'https://example.com', true, { autoLink: true });
        });

        it('should handle auto link with www URL', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'www.example.com', true, { autoLink: true });
        });

        it('should handle auto mailto', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'mailto:test@example.com', true, { autoMailto: true });
        });

        it('should handle auto tel', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'tel:+1234567890', true, { autoTel: true });
        });

        it('should not handle when no auto features enabled', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'a.', false, {
                autoNumbering: false,
                autoBullet: false,
                autoLink: false,
            });
        });

        it('should not handle when input type is not insertText', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'deleteContentBackward',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'a.', false, { autoNumbering: true });
        });

        it('should not handle when input data is not space', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: 'x',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'a.', false, { autoNumbering: true });
        });

        it('should not handle normal text without patterns', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'normal text', false, {
                autoNumbering: true,
                autoBullet: true,
                autoLink: true,
            });
        });

        it('should handle mixed options - numbering enabled, bullet disabled', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'a.', true, { autoNumbering: true, autoBullet: false });
        });

        it('should handle mixed options - bullet enabled, numbering disabled', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, '*', true, { autoNumbering: false, autoBullet: true });
        });

        it('should handle uppercase letters for numbering', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'A.', true, { autoNumbering: true });
        });

        it('should handle different numbered list formats', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, '1)', true, { autoNumbering: true });
        });

        it('should not handle invalid letter patterns', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'ab.', false, { autoNumbering: true });
        });

        it('should not handle numbers without markers', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, '123', false, { autoNumbering: true });
        });

        it('should not handle incomplete mailto', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'mailto:', false, { autoMailto: true });
        });

        it('should not handle incomplete tel', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'tel:', false, { autoTel: true });
        });

        it('should handle multiple auto features enabled', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'a.', true, {
                autoNumbering: true,
                autoBullet: true,
                autoLink: true,
                autoTel: true,
                autoMailto: true,
            });
        });

        it('should handle FTP URL', () => {
            const event: EditorInputEvent = {
                eventType: 'input',
                rawEvent: {
                    data: ' ',
                    inputType: 'insertText',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            runTest(event, 'ftp://files.example.com', true, { autoLink: true });
        });

        it('should return false for non-input events ', () => {
            const plugin = new AutoFormatPlugin({ autoNumbering: true });
            plugin.initialize(editor);

            const event: KeyDownEvent = {
                eventType: 'keyDown',
                rawEvent: {
                    key: 'Enter',
                    defaultPrevented: false,
                    preventDefault: jasmine.createSpy('preventDefault'),
                } as any,
            };

            const result = plugin.willHandleEventExclusively(event);
            expect(result).toBe(false);
        });
    });
});
