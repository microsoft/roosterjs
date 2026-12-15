import { HorizontalLineEditPlugin } from '../../lib/horizontalLineEdit/HorizontalLineEditPlugin';
import { EditPlugin } from '../../lib/edit/EditPlugin';
import { initEditor, removeElement } from '../TestHelper';
import {
    cloneModel,
    createDomToModelContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';
import { redo, undo } from 'roosterjs-content-model-core';
import { setAlignment } from 'roosterjs-content-model-api';
import type { HorizontalLineEditOptions } from '../../lib/horizontalLineEdit/HorizontalLineEditOptions';
import type { ContentModelDivider, EditorPlugin, IEditor } from 'roosterjs-content-model-types';

describe('HorizontalLineEditPlugin', () => {
    let editor: IEditor;
    let plugin: HorizontalLineEditPlugin;
    let root: HTMLElement;

    function initialize(options?: HorizontalLineEditOptions, plugins: EditorPlugin[] = []) {
        plugin = new HorizontalLineEditPlugin(options);
        editor = initEditor('horizontalLineEditTest', [...plugins, plugin]);
        root = document.getElementById('horizontalLineEditTest')!;
        root.innerHTML =
            '<hr style="width:200px;height:4px;border:1px solid black">' +
            '<div>Text</div><hr style="width:100px;height:2px;border:0">';
    }

    function selectLine(index: number = 0) {
        const line = root.querySelectorAll('hr')[index];
        line.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
        line.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
        return line;
    }

    function getHost() {
        return root.querySelector<HTMLSpanElement>('[data-horizontal-line-edit]')!;
    }

    function getHandle(direction: string = 'se') {
        return getHost().shadowRoot!.querySelector<HTMLElement>(
            '[data-resize-handle="' + direction + '"]'
        )!;
    }

    function drag(deltaX: number, deltaY: number, direction: string = 'se') {
        getHandle(direction).dispatchEvent(
            new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 })
        );
        document.dispatchEvent(
            new MouseEvent('mousemove', { clientX: 100 + deltaX, clientY: 100 + deltaY })
        );
        document.dispatchEvent(
            new MouseEvent('mouseup', { clientX: 100 + deltaX, clientY: 100 + deltaY })
        );
    }

    function key(key: string, shiftKey: boolean = false, direction: string = 'se') {
        getHandle(direction).dispatchEvent(
            new KeyboardEvent('keydown', {
                key,
                shiftKey,
                bubbles: true,
                cancelable: true,
                composed: true,
            })
        );
    }

    function expectThickness(line: HTMLHRElement, thickness: number) {
        const style = getComputedStyle(line);
        const adjustment =
            parseFloat(style.borderTopWidth) +
            parseFloat(style.borderBottomWidth) +
            parseFloat(style.paddingTop) +
            parseFloat(style.paddingBottom);
        expect(line.style.display).toBe('table');
        expect(style.height).toBe(
            thickness - (style.boxSizing == 'border-box' ? 0 : adjustment) + 'px'
        );
        expect(line.getBoundingClientRect().height).toBe(thickness);
    }

    afterEach(() => {
        editor.dispose();
        removeElement('horizontalLineEditTest');
    });

    it('exposes its plugin name', () => {
        initialize();
        expect(plugin.getName()).toBe('HorizontalLineEdit');
    });

    it('formats the clicked line and supports undo and redo', () => {
        initialize();
        const originalContent = root.innerHTML;
        selectLine();

        formatHorizontalLine(editor, {
            width: '150px',
            height: '8px',
            useBorderBox: true,
            backgroundColor: 'red',
            borderTop: '1px solid red',
            borderRight: '1px solid red',
            borderBottom: '1px solid red',
            borderLeft: '1px solid red',
            marginLeft: 'auto',
            marginRight: '0',
        });

        const line = root.querySelector('hr')!;
        expect(getHost()).toBeNull();
        expect(line.style.width).toBe('150px');
        expect(line.style.height).toBe('8px');
        expect(line.style.backgroundColor).toBe('red');
        expect(line.style.borderTopColor).toBe('red');
        expect(line.style.marginLeft).toBe('auto');
        expect(line.style.marginRight).toBe('0px');
        expect(line.style.boxSizing).toBe('border-box');
        expect(root.querySelectorAll('hr')[1].style.width).toBe('100px');
        expect(root.querySelector('div')!.textContent).toBe('Text');
        const formattedContent = root.innerHTML;

        undo(editor);
        expect(root.innerHTML).toBe(originalContent);

        redo(editor);
        expect(root.innerHTML).toBe(formattedContent);
    });

    [false, true].forEach(useBorderBox => {
        it(
            'preserves applied formatting throughout resizing with border-box ' + useBorderBox,
            () => {
                initialize();
                selectLine();
                const format = {
                    width: '200px',
                    height: '30px',
                    backgroundColor: 'red',
                    borderTop: '3px dashed blue',
                    borderRight: '2px dotted green',
                    borderBottom: '5px solid black',
                    borderLeft: '4px solid purple',
                    paddingTop: '4px',
                    paddingBottom: '6px',
                    marginLeft: 'auto',
                    marginRight: '0px',
                };
                formatHorizontalLine(editor, { ...format, useBorderBox });
                const formattedContent = root.innerHTML;
                const before = root.querySelector('hr')!.getBoundingClientRect();
                selectLine();
                drag(30, 10);
                const preview = getHost().shadowRoot!.querySelector('hr')!;
                expect(preview.style.backgroundColor).toBe('red');
                expect(preview.style.borderTop).toBe(format.borderTop);
                expect(preview.style.borderBottom).toBe(format.borderBottom);
                expect(preview.style.paddingTop).toBe(format.paddingTop);
                expect(preview.style.paddingBottom).toBe(format.paddingBottom);
                expect(preview.getBoundingClientRect().width).toBe(before.width + 30);
                expect(preview.getBoundingClientRect().height).toBe(before.height + 10);
                key('Enter');
                const line = root.querySelector('hr')!;
                expect(line.getBoundingClientRect().width).toBe(before.width + 30);
                expect(line.getBoundingClientRect().height).toBe(before.height + 10);
                const divider = editor
                    .getContentModelCopy('clean')
                    .blocks.find(
                        (block): block is ContentModelDivider => block.blockType == 'Divider'
                    )!;
                expect(divider.format).toEqual(
                    jasmine.objectContaining({
                        ...format,
                        width: '230px',
                        height: '40px',
                    })
                );
                expect(divider.format.useBorderBox).toBe(useBorderBox || undefined);
                const resizedContent = root.innerHTML;
                undo(editor);
                expect(root.innerHTML).toBe(formattedContent);
                redo(editor);
                expect(root.innerHTML).toBe(resizedContent);

                selectLine();
                drag(0, -100, 's');
                expect(
                    getHost().shadowRoot!.querySelector('hr')!.getBoundingClientRect().height
                ).toBe(18);
                key('Enter');
                expect(root.querySelector('hr')!.getBoundingClientRect().height).toBe(18);
                expect(root.querySelector('hr')!.style.backgroundColor).toBe('red');
                expect(root.querySelector('hr')!.style.borderTop).toBe(format.borderTop);
            }
        );
    });

    ['0', 'none'].forEach(border => {
        [false, true].forEach(useBorderBox => {
            it(
                'uses default borders when resizing ' + border + ', border-box ' + useBorderBox,
                () => {
                    initialize();
                    const line = root.querySelector('hr')!;
                    line.style.border = border;
                    line.style.backgroundColor = 'red';
                    line.style.height = '30px';
                    line.style.boxSizing = useBorderBox ? 'border-box' : 'content-box';
                    const before = line.getBoundingClientRect();
                    selectLine();
                    const preview = getHost().shadowRoot!.querySelector('hr')!;
                    expect(getComputedStyle(preview).borderTopWidth).toBe('0px');
                    drag(30, 0, 'e');
                    expect(preview.style.borderTop).toBe('1px solid gray');
                    expect(preview.style.borderRight).toBe('1px solid gray');
                    expect(preview.style.borderBottom).toBe('1px solid gray');
                    expect(preview.style.borderLeft).toBe('1px solid gray');
                    expect(preview.style.backgroundColor).toBe('red');
                    expect(preview.getBoundingClientRect().width).toBe(before.width + 30);
                    expect(preview.getBoundingClientRect().height).toBe(before.height);
                    drag(-30, 0, 'e');
                    expect(getComputedStyle(preview).borderTopWidth).toBe('0px');
                    expect(preview.getBoundingClientRect().width).toBe(before.width);
                    expect(preview.getBoundingClientRect().height).toBe(before.height);
                    drag(30, 0, 'e');
                    key('Enter', false, 'e');
                    const result = root.querySelector('hr')!;
                    expect(result.style.borderTop).toBe('1px solid gray');
                    expect(result.style.borderRight).toBe('1px solid gray');
                    expect(result.style.borderBottom).toBe('1px solid gray');
                    expect(result.style.borderLeft).toBe('1px solid gray');
                    expect(result.style.backgroundColor).toBe('red');
                    expect(result.getBoundingClientRect().width).toBe(before.width + 30);
                    expect(result.getBoundingClientRect().height).toBe(before.height);
                    selectLine();
                    drag(0, 10, 's');
                    key('Enter', false, 's');
                    expectThickness(root.querySelector('hr')!, before.height + 10);
                    expect(root.querySelector('hr')!.style.borderTop).toBe('1px solid gray');
                    expect(root.querySelector('hr')!.style.backgroundColor).toBe('red');
                }
            );
        });
    });

    it('moves selection when editing another line', () => {
        initialize();
        selectLine();
        selectLine(1);

        const dividers = editor
            .getContentModelCopy('disconnected')
            .blocks.filter((block): block is ContentModelDivider => block.blockType == 'Divider');

        expect(dividers.length).toBe(2);
        expect(dividers[0].isSelected).not.toBeTrue();
        expect(dividers[1].isSelected).toBeTrue();
    });

    it('keeps the editing line selected when focus moves between resize handles', () => {
        initialize();
        selectLine();
        getHandle().dispatchEvent(
            new FocusEvent('focusout', {
                bubbles: true,
                composed: true,
                relatedTarget: getHandle('e'),
            })
        );

        const divider = editor
            .getContentModelCopy('disconnected')
            .blocks.find((block): block is ContentModelDivider => block.blockType == 'Divider')!;

        expect(getHost()).not.toBeNull();
        expect(divider.isSelected).toBeTrue();
    });

    it('aligns the editing line without changing another line', () => {
        initialize();
        selectLine();

        setAlignment(editor, 'right');

        const lines = root.querySelectorAll('hr');
        expect(lines[0].style.marginLeft).toBe('auto');
        expect(lines[0].style.marginRight).toBe('0px');
        expect(lines[1].style.marginLeft).toBe('');
        expect(lines[1].style.marginRight).toBe('');
        expect(getHost()).toBeNull();
        const divider = editor
            .getContentModelCopy('disconnected')
            .blocks.find((block): block is ContentModelDivider => block.blockType == 'Divider')!;
        expect(divider.isSelected).toBeTrue();
    });

    it('hides the caret while editing and restores the existing caret color afterward', () => {
        initialize();
        editor.setEditorStyle('customCaretColor', 'caret-color: rgb(12, 34, 56);');
        expect(getComputedStyle(root).caretColor).toBe('rgb(12, 34, 56)');
        selectLine();
        expect(getComputedStyle(root).caretColor).toBe('rgba(0, 0, 0, 0)');
        key('ArrowRight');
        expect(getComputedStyle(root).caretColor).toBe('rgba(0, 0, 0, 0)');
        key('Enter');
        expect(getComputedStyle(root).caretColor).toBe('rgb(12, 34, 56)');
    });

    [
        { name: 'cancelling', finish: () => key('Escape') },
        { name: 'pressing Tab', finish: () => key('Tab') },
        {
            name: 'clicking elsewhere',
            finish: () =>
                root
                    .querySelector('div')!
                    .dispatchEvent(new MouseEvent('mousedown', { bubbles: true })),
        },
        {
            name: 'losing focus',
            finish: () =>
                root.dispatchEvent(new FocusEvent('blur', { relatedTarget: document.body })),
        },
        {
            name: 'replacing content',
            finish: () => plugin.onPluginEvent({ eventType: 'beforeSetContent', newContent: '' }),
        },
        { name: 'taking a snapshot', finish: () => editor.takeSnapshot() },
        { name: 'formatting the line', finish: () => setAlignment(editor, 'center') },
        {
            name: 'changing logical root',
            finish: () => editor.setLogicalRoot(root.querySelector('div')!),
        },
        { name: 'disposing', finish: () => plugin.dispose() },
    ].forEach(({ name, finish }) => {
        it('restores the caret when ' + name, () => {
            initialize();
            const originalCaretColor = getComputedStyle(root).caretColor;
            selectLine();
            expect(getComputedStyle(root).caretColor).toBe('rgba(0, 0, 0, 0)');
            finish();
            expect(getHost()).toBeNull();
            expect(getComputedStyle(root).caretColor).toBe(originalCaretColor);
        });
    });

    it('keeps the caret hidden when switching lines', () => {
        initialize();
        const originalCaretColor = getComputedStyle(root).caretColor;
        selectLine();
        selectLine(1);
        expect(getComputedStyle(root).caretColor).toBe('rgba(0, 0, 0, 0)');
        key('Enter');
        expect(getComputedStyle(root).caretColor).toBe(originalCaretColor);
    });

    it('keeps the same wrapper and pending dimensions across repeated drags', () => {
        initialize();
        const line = selectLine();
        const host = getHost();
        const handle = getHandle();
        const format = spyOn(editor, 'formatContentModel').and.callThrough();
        drag(20, 10);
        expect(getHost()).toBe(host);
        expect(getHandle()).toBe(handle);
        expect(line.style.width).toBe('200px');
        expect(line.style.height).toBe('4px');
        expect(getComputedStyle(root).caretColor).toBe('rgba(0, 0, 0, 0)');
        expectThickness(host.shadowRoot!.querySelector('hr')!, 16);
        drag(30, 2);
        expect(getHost()).toBe(host);
        expect(host.shadowRoot!.firstElementChild!.getBoundingClientRect().width).toBe(252);
        expectThickness(host.shadowRoot!.querySelector('hr')!, 18);
        expect(format).not.toHaveBeenCalled();
        key('Enter');
        expect(root.querySelector('hr')!.style.width).toBe('250px');
        expectThickness(root.querySelector('hr')!, 18);
        expect(getHost()).toBeNull();
        expect(format.calls.count()).toBe(1);
    });

    it('keeps pending drag changes when clicking or tapping the same line again', () => {
        initialize();
        const line = selectLine();
        const host = getHost();
        const format = spyOn(editor, 'formatContentModel').and.callThrough();
        drag(20, 10);
        selectLine();
        expect(getHost()).toBe(host);
        line.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }));
        expect(getHost()).toBe(host);
        expect(format).not.toHaveBeenCalled();
        expect(line.style.width).toBe('200px');
        expectThickness(host.shadowRoot!.querySelector('hr')!, 16);
        key('Enter');
        expect(root.querySelector('hr')!.style.width).toBe('220px');
        expectThickness(root.querySelector('hr')!, 16);
    });

    [
        {
            name: 'clicking elsewhere',
            dismiss: () =>
                root
                    .querySelector('div')!
                    .dispatchEvent(new MouseEvent('mousedown', { bubbles: true })),
        },
        {
            name: 'editor blur',
            dismiss: () =>
                root.dispatchEvent(new FocusEvent('blur', { relatedTarget: document.body })),
        },
        {
            name: 'blur without a related target',
            dismiss: () => root.dispatchEvent(new FocusEvent('blur', { relatedTarget: null })),
        },
        {
            name: 'typing in the editor',
            dismiss: () =>
                root.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true })),
        },
        { name: 'Tab', dismiss: () => key('Tab') },
    ].forEach(({ name, dismiss }) => {
        it('commits pending drag changes when dismissed by ' + name, () => {
            initialize();
            const caretColor = getComputedStyle(root).caretColor;
            selectLine();
            drag(20, 10);
            expect(getHost()).not.toBeNull();
            dismiss();
            expect(getHost()).toBeNull();
            expect(root.querySelector('hr')!.style.width).toBe('220px');
            expectThickness(root.querySelector('hr')!, 16);
            expect(getComputedStyle(root).caretColor).toBe(caretColor);
        });
    });

    it('cancels all pending drag changes on Escape', () => {
        initialize();
        selectLine();
        drag(20, 10);
        drag(30, 2);
        key('Escape');
        expect(getHost()).toBeNull();
        expect(root.querySelector('hr')!.style.width).toBe('200px');
        expect(root.querySelector('hr')!.style.height).toBe('4px');
    });

    ['Enter', 'Backspace', 'Delete', 'Tab', 'a', 'ArrowRight'].forEach(keyName => {
        it('commits before EditPlugin processes ' + keyName + ' in the editor', () => {
            const editPlugin = new EditPlugin();
            initialize(undefined, [editPlugin]);
            const text = root.querySelector('div')!.firstChild!;
            const range = document.createRange();
            range.setStart(text, 1);
            range.setEnd(text, 2);
            selectLine();
            drag(20, 10);
            editor.setDOMSelection({ type: 'range', range, isReverted: false });
            const onPluginEvent = spyOn(editPlugin, 'onPluginEvent').and.callThrough();
            root.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: keyName,
                    bubbles: true,
                    cancelable: true,
                })
            );
            expect(getHost()).toBeNull();
            expect(root.querySelector('hr')!.style.width).toBe('220px');
            expectThickness(root.querySelector('hr')!, 16);
            expect(
                onPluginEvent.calls.allArgs().filter(([event]) => event.eventType == 'keyDown')
                    .length
            ).toBe(1);
            if (keyName == 'Backspace' || keyName == 'Delete') {
                expect(root.textContent).toBe('Txt');
            }
        });
    });

    it('wraps only the clicked line and keeps editing UI outside the content model', () => {
        initialize();
        const original = editor.getContentModelCopy('clean');
        const line = selectLine();
        expect(getHost().firstChild).toBe(line);
        expect(getHost().shadowRoot!.querySelectorAll('[role=button]').length).toBe(8);
        expect(getHost().shadowRoot!.querySelector('hr')!.style.display).toBe('table');
        expect(line.style.display).toBe('');
        const model = editor.getContentModelCopy('clean');
        expect(model.blocks.filter(block => block.blockType == 'Divider').length).toBe(2);
        expect(model).toEqual(original);
        expect(root.querySelectorAll('hr').length).toBe(2);
        expect(cloneModel(domToContentModel(root, createDomToModelContext())).blocks).toEqual(
            original.blocks
        );
    });

    it('leaves default HR styling to the browser instead of inlining computed styles', () => {
        initialize();
        selectLine();
        const preview = getHost().shadowRoot!.querySelector('hr')!;
        expect(preview.style.fontFamily).toBe('');
        expect(preview.style.fontSize).toBe('');
        expect(preview.style.color).toBe('');
        expect(preview.style.backgroundColor).toBe('');
        expect(preview.style.opacity).toBe('');
        expect(preview.style.paddingTop).toBe('');
        expect(preview.style.paddingBottom).toBe('');
    });

    it('selects only the line whose editing UI is open', () => {
        initialize();
        selectLine(1);

        const model = editor.getContentModelCopy('disconnected');
        const dividers = model.blocks.filter(
            (block): block is ContentModelDivider => block.blockType == 'Divider'
        );

        expect(dividers.length).toBe(2);
        expect(dividers[0].isSelected).not.toBeTrue();
        expect(dividers[1].isSelected).toBeTrue();
        expect(model.blocks.some(block => block.blockType == 'Paragraph')).toBeTrue();
    });

    it('moves selection when editing another line', () => {
        initialize();
        selectLine();
        selectLine(1);

        const dividers = editor
            .getContentModelCopy('disconnected')
            .blocks.filter((block): block is ContentModelDivider => block.blockType == 'Divider');

        expect(dividers[0].isSelected).not.toBeTrue();
        expect(dividers[1].isSelected).toBeTrue();
    });

    it('keeps the editing line selected when a resize handle receives focus', () => {
        initialize();
        selectLine();
        getHandle().focus();

        const divider = editor
            .getContentModelCopy('disconnected')
            .blocks.find((block): block is ContentModelDivider => block.blockType == 'Divider')!;

        expect(getHost()).not.toBeNull();
        expect(divider.isSelected).toBeTrue();
    });

    it('aligns the editing line without changing another line', () => {
        initialize();
        selectLine();

        setAlignment(editor, 'right');

        const lines = root.querySelectorAll('hr');
        expect(lines[0].style.marginLeft).toBe('auto');
        expect(lines[0].style.marginRight).toBe('0px');
        expect(lines[1].style.marginLeft).toBe('');
        expect(lines[1].style.marginRight).toBe('');
        expect(getHost()).toBeNull();
        const divider = editor
            .getContentModelCopy('disconnected')
            .blocks.find((block): block is ContentModelDivider => block.blockType == 'Divider')!;
        expect(divider.isSelected).toBeTrue();
    });

    it('preserves custom inline appearance in the preview', () => {
        initialize();
        const line = root.querySelector('hr')!;
        line.style.backgroundColor = 'rgb(12, 34, 56)';
        line.style.borderRadius = '3px';
        line.style.opacity = '0.5';
        line.style.borderTop = '2px dashed rgb(56, 34, 12)';
        line.style.paddingTop = '4px';
        selectLine();
        const preview = getHost().shadowRoot!.querySelector('hr')!;
        expect(preview.style.backgroundColor).toBe(line.style.backgroundColor);
        expect(preview.style.borderRadius).toBe(line.style.borderRadius);
        expect(preview.style.opacity).toBe(line.style.opacity);
        expect(preview.style.borderTop).toBe(line.style.borderTop);
        expect(preview.style.paddingTop).toBe(line.style.paddingTop);
    });

    it('previews and commits the existing colors and borders', () => {
        initialize();
        root.querySelector('hr')!.style.backgroundColor = 'red';
        const before = root.querySelector('hr')!.getBoundingClientRect();
        const line = selectLine();
        const handle = getHandle();
        handle.dispatchEvent(new MouseEvent('mousedown', { clientX: 100, clientY: 100 }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 150, clientY: 110 }));
        expect(line.style.width).toBe('200px');
        expect(line.style.height).toBe('4px');
        expect(getHost().shadowRoot!.firstElementChild!.getBoundingClientRect().width).toBe(
            before.width + 50
        );
        const preview = getHost().shadowRoot!.querySelector('hr')!;
        expectThickness(preview, before.height + 10);
        expect(line.style.borderTopWidth).toBe('1px');
        expect(line.style.borderBottomWidth).toBe('1px');
        document.dispatchEvent(new MouseEvent('mouseup'));
        expect(getHost()).not.toBeNull();
        key('Enter');
        const result = root.querySelector('hr')!;
        expect(result.style.width).toBe('250px');
        expectThickness(result, before.height + 10);
        expect(result.style.borderTopStyle).toBe('solid');
        expect(result.style.borderTopColor).toBe('black');
        expect(preview.style.backgroundColor).toBe('red');
        expect(preview.style.borderTop).toBe('1px solid black');
        expect(result.style.backgroundColor).toBe('red');
        expect(result.getBoundingClientRect().width).toBe(before.width + 50);
        expect(getHost()).toBeNull();
        const divider = editor
            .getContentModelCopy('clean')
            .blocks.find(block => block.blockType == 'Divider')!;
        expect(divider.format).toEqual(
            jasmine.objectContaining({
                borderTop: '1px solid black',
                borderBottom: '1px solid black',
                borderLeft: '1px solid black',
                borderRight: '1px solid black',
                backgroundColor: 'red',
                display: 'table',
                height: '14px',
            })
        );
    });

    it('supports resizing width alone with a corner and thickness alone with the south handle', () => {
        initialize();
        selectLine();
        drag(30, 0, 'se');
        key('Enter');
        expect(root.querySelector('hr')!.style.width).toBe('230px');
        expect(root.querySelector('hr')!.style.display).toBe('table');
        expect(root.querySelector('hr')!.style.height).toBe('4px');
        expect(root.querySelector('hr')!.style.borderTopWidth).toBe('1px');
        expect(root.querySelector('hr')!.style.borderBottomWidth).toBe('1px');
        selectLine();
        drag(30, 20, 's');
        key('Enter');
        expect(root.querySelector('hr')!.style.width).toBe('230px');
        expectThickness(root.querySelector('hr')!, 26);
    });

    ['block', 'table'].forEach(display => {
        [
            { name: 'width', deltaX: 30, deltaY: 0 },
            { name: 'height', deltaX: 0, deltaY: 20 },
            { name: 'width and height', deltaX: 30, deltaY: 20 },
        ].forEach(({ name, deltaX, deltaY }) => {
            it('preserves ' + display + ' display when resizing ' + name, () => {
                initialize();
                root.querySelector('hr')!.style.display = display;
                const before = root.querySelector('hr')!.getBoundingClientRect();
                selectLine();
                drag(deltaX, deltaY);
                key('Enter');

                const line = root.querySelector('hr')!;
                expect(line.style.display).toBe(display);
                expect(line.getBoundingClientRect().width).toBe(before.width + deltaX);
                expect(line.getBoundingClientRect().height).toBe(before.height + deltaY);
                const divider = editor
                    .getContentModelCopy('clean')
                    .blocks.find(
                        (block): block is ContentModelDivider => block.blockType == 'Divider'
                    )!;
                expect(divider.format.display).toBe(display);
            });
        });
    });

    it('keeps the preview visible inside a table with collapsed borders', () => {
        initialize();
        root.innerHTML =
            '<table style="border-collapse:collapse"><tbody><tr><td style="width:200px">' +
            '<hr style="display:block;width:98%;height:1px;border:1px solid black">' +
            '</td></tr></tbody></table>';
        selectLine();

        const preview = getHost().shadowRoot!.querySelector('hr')!;
        expect(getComputedStyle(preview).borderCollapse).toBe('collapse');
        expect(getComputedStyle(preview).display).toBe('block');
        expect(getComputedStyle(preview).borderTopWidth).toBe('1px');
        expect(preview.getBoundingClientRect().height).toBe(3);

        drag(0, 10, 's');
        expect(getComputedStyle(preview).display).toBe('block');
        key('Enter');
        expect(root.querySelector('hr')!.style.display).toBe('block');
    });

    it('preserves custom colors when resizing only the width', () => {
        initialize();
        root.querySelector('hr')!.style.backgroundColor = 'red';
        selectLine();
        key('ArrowRight', true, 'e');
        const preview = getHost().shadowRoot!.querySelector('hr')!;
        expect(preview.style.backgroundColor).toBe('red');
        expect(preview.style.borderTopColor).toBe('black');
        key('Enter', false, 'e');
        const line = root.querySelector('hr')!;
        expect(line.style.backgroundColor).toBe('red');
        expect(line.style.borderTopColor).toBe('black');
    });

    it('preserves border-box sizing when committing dimensions', () => {
        initialize();
        root.querySelector('hr')!.style.boxSizing = 'border-box';
        selectLine();
        drag(50, 10);
        key('Enter');
        const line = root.querySelector('hr')!;
        expect(line.style.boxSizing).toBe('border-box');
        expect(line.getBoundingClientRect().width).toBe(250);
        expectThickness(line, 14);
    });

    ['content-box', 'border-box'].forEach(boxSizing => {
        [-50, 50].forEach(deltaX => {
            const name = 'matches width preview beyond bounds: ' + boxSizing + ', ' + deltaX;
            it(name, () => {
                initialize();
                const line = root.querySelector('hr')!;
                line.style.boxSizing = boxSizing;
                line.style.minWidth = '200px';
                line.style.maxWidth = '200px';
                line.style.minHeight = '4px';
                line.style.maxHeight = '4px';
                const before = line.getBoundingClientRect();
                selectLine();
                drag(deltaX, 0, 'e');
                const preview = getHost().shadowRoot!.querySelector('hr')!.getBoundingClientRect();
                expect(preview.width).toBe(before.width + deltaX);
                key('Enter');
                const result = root.querySelector('hr')!;
                expect(result.getBoundingClientRect().width).toBe(preview.width);
                expect(result.getBoundingClientRect().height).toBe(preview.height);
                expect(result.style.minWidth).toBe('0px');
                expect(result.style.maxWidth).toBe('none');
                expect(result.style.minHeight).toBe('4px');
                expect(result.style.maxHeight).toBe('4px');
            });
        });

        [-10, 10].forEach(deltaY => {
            const name = 'matches height preview beyond bounds: ' + boxSizing + ', ' + deltaY;
            it(name, () => {
                initialize();
                const line = root.querySelector('hr')!;
                line.style.boxSizing = boxSizing;
                line.style.minWidth = '200px';
                line.style.maxWidth = '200px';
                line.style.height = '20px';
                line.style.minHeight = '20px';
                line.style.maxHeight = '20px';
                const before = line.getBoundingClientRect();
                selectLine();
                drag(0, deltaY, 's');
                const preview = getHost().shadowRoot!.querySelector('hr')!.getBoundingClientRect();
                expect(preview.height).toBe(before.height + deltaY);
                key('Enter');
                const result = root.querySelector('hr')!;
                expect(result.getBoundingClientRect().width).toBe(preview.width);
                expect(result.getBoundingClientRect().height).toBe(preview.height);
                expect(result.style.minWidth).toBe('0px');
                expect(result.style.maxWidth).toBe('none');
                expect(result.style.minHeight).toBe('0px');
                expect(result.style.maxHeight).toBe('none');
            });
        });
    });

    ['Enter', 'Escape'].forEach(keyName => {
        it('preserves size constraints when dismissed without resizing via ' + keyName, () => {
            initialize();
            const line = root.querySelector('hr')!;
            line.style.minWidth = '200px';
            line.style.maxWidth = '200px';
            line.style.minHeight = '4px';
            line.style.maxHeight = '4px';
            const originalStyle = line.style.cssText;
            const format = spyOn(editor, 'formatContentModel').and.callThrough();
            selectLine();
            key(keyName);
            expect(getHost()).toBeNull();
            expect(root.querySelector('hr')!.style.cssText).toBe(originalStyle);
            expect(format).not.toHaveBeenCalled();
        });
    });

    it('resizes only the selected line inside a table', () => {
        initialize();
        root.innerHTML =
            '<table><tr><td><hr style="width:200px;height:4px;border:0"></td>' +
            '<td><hr style="width:100px;height:2px;border:0"></td></tr></table>';
        selectLine();
        drag(50, 10);
        key('Enter');
        const lines = root.querySelectorAll('hr');
        expect(lines[0].style.width).toBe('248px');
        expect(lines[0].getBoundingClientRect().width).toBe(250);
        expectThickness(lines[0], 14);
        expect(lines[0].style.borderTop).toBe('1px solid gray');
        expect(lines[1].style.width).toBe('100px');
        expect(lines[1].style.height).toBe('2px');
    });

    it('updates a cached divider model without overriding DOM processors', () => {
        initialize();
        root.focus();
        const text = root.querySelector('div')!.firstChild!;
        const range = document.createRange();
        range.setStart(text, 1);
        range.setEnd(text, 3);
        selectLine();
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        editor.getContentModelCopy('disconnected');
        const format = spyOn(editor, 'formatContentModel').and.callThrough();

        drag(20, 10);
        key('Enter');

        expect(format.calls.count()).toBe(1);
        expect(format.calls.mostRecent().args.length).toBe(2);
        expect(root.querySelector('hr')!.style.width).toBe('220px');
        expectThickness(root.querySelector('hr')!, 16);
        const selection = editor.getDOMSelection();
        expect(selection?.type).toBe('range');
        if (selection?.type == 'range') {
            expect(selection.range.cloneContents().querySelector('hr')?.style.width).toBe('220px');
        }
    });

    it('invalidates cached containers around a resized divider', () => {
        initialize();
        root.innerHTML =
            '<blockquote><table><tr><td><hr style="width:200px;height:4px;border:0">' +
            '</td></tr></table></blockquote><hr style="width:100px;height:2px;border:0">';
        editor.getContentModelCopy('disconnected');
        selectLine();
        drag(50, 10);
        key('Enter');

        const lines = root.querySelectorAll('hr');
        expect(lines[0].getBoundingClientRect().width).toBe(250);
        expectThickness(lines[0], 14);
        expect(lines[1].style.width).toBe('100px');
        expect(lines[1].style.height).toBe('2px');
    });

    it('commits pending edits and starts editing another line after the DOM is rewritten', () => {
        initialize();
        selectLine();
        key('ArrowRight', true);
        selectLine(1);
        expect(root.querySelectorAll('hr')[0].style.width).toBe('210px');
        expect(getHost().firstChild).toBe(root.querySelectorAll('hr')[1]);
        const before = getHost().shadowRoot!.firstElementChild!.getBoundingClientRect();
        drag(20, 10);
        key('Enter');
        expect(root.querySelectorAll('hr')[1].getBoundingClientRect().width).toBe(
            before.width + 20
        );
    });

    it('enforces minimum outer dimensions', () => {
        initialize({ minWidth: 40, minHeight: 8 });
        selectLine();
        drag(-1000, -1000);
        key('Enter');
        const rect = root.querySelector('hr')!.getBoundingClientRect();
        expect(rect.width).toBe(40);
        expect(rect.height).toBe(8);
        expectThickness(root.querySelector('hr')!, 8);
    });

    it('accounts for editor zoom', () => {
        initialize();
        spyOn(editor.getDOMHelper(), 'calculateZoomScale').and.returnValue(2);
        const line = root.querySelector('hr')!;
        spyOn(line, 'getBoundingClientRect').and.returnValue({
            width: 404,
            height: 12,
        } as DOMRect);
        selectLine();
        drag(40, 20);
        key('Enter');
        expect(root.querySelector('hr')!.style.width).toBe('220px');
        expectThickness(root.querySelector('hr')!, 16);
    });

    it('supports keyboard resizing and commits on Enter', () => {
        initialize({ resizeHandleLabel: 'Resize horizontal line' }, [new EditPlugin()]);
        selectLine();
        expect(getHandle().getAttribute('aria-label')).toBe('Resize horizontal line');
        key('ArrowRight');
        key('ArrowDown', true);
        key('Enter');
        expect(root.querySelector('hr')!.style.width).toBe('201px');
        expectThickness(root.querySelector('hr')!, 16);
        expect(getHost()).toBeNull();
    });

    it('shares accumulated dimensions across keyboard handles and a subsequent drag', () => {
        initialize();
        selectLine();
        key('ArrowRight', true, 'e');
        key('ArrowLeft', true, 'w');
        key('ArrowDown', true, 's');
        drag(5, 2);
        key('Enter');
        const line = root.querySelector('hr')!;
        expect(line.style.width).toBe('225px');
        expectThickness(line, 18);
        expect(getHost()).toBeNull();
    });

    it('handles resize keys through plugin events without finishing the preview', () => {
        initialize();
        selectLine();
        const onPluginEvent = spyOn(plugin, 'onPluginEvent').and.callThrough();
        const event = new KeyboardEvent('keydown', {
            key: 'ArrowRight',
            bubbles: true,
            cancelable: true,
            composed: true,
        });
        const stopPropagation = spyOn(event, 'stopPropagation').and.callThrough();
        getHandle().dispatchEvent(event);

        expect(onPluginEvent).toHaveBeenCalledWith(
            jasmine.objectContaining({ eventType: 'keyDown', rawEvent: event })
        );
        expect(event.defaultPrevented).toBe(true);
        expect(stopPropagation).toHaveBeenCalled();
        expect(getHost()).not.toBeNull();
        expect(root.querySelector('hr')!.style.width).toBe('200px');
        expect(getHost().shadowRoot!.firstElementChild!.getBoundingClientRect().width).toBe(203);
    });

    it('does not forward a consumed non-cancelable resize key to other plugins', () => {
        const editPlugin = new EditPlugin();
        initialize(undefined, [editPlugin]);
        selectLine();
        const onPluginEvent = spyOn(editPlugin, 'onPluginEvent').and.callThrough();
        getHandle().dispatchEvent(
            new KeyboardEvent('keydown', {
                key: 'ArrowRight',
                bubbles: true,
                composed: true,
            })
        );
        expect(onPluginEvent).not.toHaveBeenCalledWith(
            jasmine.objectContaining({ eventType: 'keyDown' })
        );
        expect(getHost()).not.toBeNull();
        key('Enter');
        expect(root.querySelector('hr')!.style.width).toBe('201px');
    });

    ['Tab', 'a'].forEach(keyName => {
        it('commits on the unhandled handle key ' + keyName, () => {
            initialize();
            selectLine();
            key('ArrowRight', true);
            key(keyName);
            expect(getHost()).toBeNull();
            expect(root.querySelector('hr')!.style.width).toBe('210px');
        });
    });

    it('cancels pending handle edits on Escape from the editor', () => {
        initialize();
        selectLine();
        key('ArrowRight', true);
        const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        });
        root.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
        expect(getHost()).toBeNull();
        expect(root.querySelector('hr')!.style.width).toBe('200px');
    });

    it('creates independent resize state when switching between differently styled lines', () => {
        initialize();
        const lines = root.querySelectorAll('hr');
        lines[0].style.boxSizing = 'border-box';
        lines[0].style.borderTop = '2px dashed red';
        lines[1].style.borderTop = '3px dotted blue';
        selectLine();
        key('ArrowDown', true);
        selectLine(1);
        expect(root.querySelectorAll('hr')[0].style.borderTopStyle).toBe('dashed');
        expect(root.querySelectorAll('hr')[0].style.borderTopColor).toBe('red');
        const height = getHost().shadowRoot!.firstElementChild!.getBoundingClientRect().height;
        const before = getHost().shadowRoot!.firstElementChild!.getBoundingClientRect();
        drag(20, 10);
        key('Enter');
        const line = root.querySelectorAll('hr')[1];
        expect(getComputedStyle(line).boxSizing).toBe('content-box');
        expect(line.getBoundingClientRect().width).toBe(before.width + 20);
        expectThickness(line, height + 10);
        expect(line.style.borderTopStyle).toBe('dotted');
        expect(line.style.borderTopColor).toBe('blue');
    });

    it('cancels keyboard resizing with Escape', () => {
        initialize(undefined, [new EditPlugin()]);
        selectLine();
        key('ArrowRight', true);
        key('Escape');
        expect(root.querySelector('hr')!.style.width).toBe('200px');
        expect(getHost()).toBeNull();
    });

    it('commits pending keyboard edits on blur only when leaving the handles', () => {
        initialize();
        selectLine();
        const handle = getHandle();
        key('ArrowRight', true);
        handle.dispatchEvent(
            new FocusEvent('blur', {
                composed: true,
                relatedTarget: getHandle('e'),
            })
        );
        expect(getHost()).not.toBeNull();
        expect(root.querySelector('hr')!.style.width).toBe('200px');
        const outside = document.createElement('button');
        document.body.appendChild(outside);
        handle.dispatchEvent(new FocusEvent('blur', { composed: true, relatedTarget: outside }));
        outside.remove();
        expect(root.querySelector('hr')!.style.width).toBe('210px');
        expect(getHost()).toBeNull();
    });

    it('commits pending keyboard edits when clicking elsewhere in the editor', () => {
        initialize();
        selectLine();
        key('ArrowRight', true);
        root.lastElementChild!.previousElementSibling!.dispatchEvent(
            new MouseEvent('mousedown', { bubbles: true })
        );
        expect(root.querySelector('hr')!.style.width).toBe('210px');
        expect(getHost()).toBeNull();
    });

    it('reattaches resize events when the logical root changes', () => {
        initialize();
        root.innerHTML = '<div><hr style="width:200px;height:4px;border:0"></div>';
        const logicalRoot = root.firstElementChild as HTMLDivElement;
        editor.setLogicalRoot(logicalRoot);
        selectLine();
        key('ArrowRight', true);
        key('Enter');
        expect(logicalRoot.querySelector('hr')!.getBoundingClientRect().width).toBe(210);
        expect(getHost()).toBeNull();

        editor.setLogicalRoot(null);
        logicalRoot.removeAttribute('contenteditable');
        selectLine();
        key('ArrowRight', true);
        key('Enter');
        expect(root.querySelector('hr')!.getBoundingClientRect().width).toBe(220);
        expect(getHost()).toBeNull();
    });

    it('does not format or take snapshots for an unchanged line', () => {
        initialize();
        const format = spyOn(editor, 'formatContentModel').and.callThrough();
        selectLine();
        drag(0, 0);
        expect(format).not.toHaveBeenCalled();
        expect(getHost()).not.toBeNull();
        key('Enter');
        expect(format).not.toHaveBeenCalled();
        expect(getHost()).toBeNull();
    });

    it('supports undo and redo without restoring editing wrappers', () => {
        initialize();
        selectLine();
        drag(50, 10);
        key('Enter');
        undo(editor);
        expect(root.querySelector('hr')!.style.width).toBe('200px');
        expect(root.querySelector('hr')!.style.height).toBe('4px');
        expect(root.querySelector('hr')!.style.borderTopWidth).toBe('1px');
        expect(root.querySelector('hr')!.style.borderBottomWidth).toBe('1px');
        expect(getHost()).toBeNull();
        redo(editor);
        expect(root.querySelector('hr')!.style.width).toBe('250px');
        expectThickness(root.querySelector('hr')!, 16);
        expect(getHost()).toBeNull();
    });

    it('removes editing wrappers from exported DOM', () => {
        initialize();
        selectLine();
        const clonedRoot = root.cloneNode(true) as HTMLElement;
        plugin.onPluginEvent({ eventType: 'extractContentWithDom', clonedRoot });
        expect(clonedRoot.querySelector('[data-horizontal-line-edit]')).toBeNull();
        expect(clonedRoot.querySelectorAll('hr').length).toBe(2);
        expect(getHost()).not.toBeNull();
    });

    it('does not save editing UI in unrelated undo snapshots', () => {
        initialize();
        selectLine();
        const snapshot = editor.takeSnapshot()!;
        expect(snapshot.html.indexOf('data-horizontal-line-edit')).toBe(-1);
        expect(getHost()).toBeNull();
    });

    it('cleans up when editor content is replaced', () => {
        initialize();
        selectLine();
        plugin.onPluginEvent({ eventType: 'beforeSetContent', newContent: '' });
        expect(getHost()).toBeNull();
        expect(root.querySelector('hr')!.style.width).toBe('200px');
    });

    it('does not edit read-only horizontal lines', () => {
        initialize();
        root.innerHTML = '<div contenteditable="false"><hr></div>';
        selectLine();
        expect(getHost()).toBeNull();
    });

    it('cleans up active drag listeners on disposal', () => {
        initialize();
        selectLine();
        getHandle().dispatchEvent(new MouseEvent('mousedown', { clientX: 100, clientY: 100 }));
        const format = spyOn(editor, 'formatContentModel');
        plugin.dispose();
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 200 }));
        document.dispatchEvent(new MouseEvent('mouseup'));
        expect(getHost()).toBeNull();
        expect(format).not.toHaveBeenCalled();
    });

    it('commits pending edits when the editor loses focus', () => {
        initialize();
        selectLine();
        key('ArrowRight', true);
        root.dispatchEvent(new FocusEvent('blur', { relatedTarget: document.body }));
        expect(root.querySelector('hr')!.style.width).toBe('210px');
        expect(getHost()).toBeNull();
    });

    it('does not attach document-wide click or touch listeners when editing', () => {
        initialize();
        const addListener = spyOn(document, 'addEventListener').and.callThrough();
        selectLine();
        expect(
            addListener.calls
                .allArgs()
                .filter(([name]) => name == 'mousedown' || name == 'touchstart').length
        ).toBe(0);
    });

    it('stops handling keyboard and focus events after disposal', () => {
        initialize();
        selectLine();
        const handle = getHandle();
        const format = spyOn(editor, 'formatContentModel');
        plugin.dispose();
        handle.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true })
        );
        root.dispatchEvent(new FocusEvent('blur', { relatedTarget: document.body }));
        expect(format).not.toHaveBeenCalled();
        expect(getHost()).toBeNull();
    });

    it('supports touch resizing', () => {
        initialize();
        spyOn(editor, 'getEnvironment').and.returnValue({
            ...editor.getEnvironment(),
            isMobileOrTablet: true,
        });
        const line = root.querySelector('hr')!;
        line.dispatchEvent(
            new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })
        );
        line.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }));
        const handle = getHandle();
        [
            { type: 'touchstart', target: handle, clientX: 100, clientY: 100 },
            { type: 'touchmove', target: document, clientX: 130, clientY: 110 },
            { type: 'touchend', target: document, clientX: 130, clientY: 110 },
        ].forEach(({ type, target, clientX, clientY }) => {
            const event = new Event(type, { bubbles: true, cancelable: true });
            const touch = { clientX, clientY, pageX: clientX, pageY: clientY };
            Object.defineProperties(event, {
                targetTouches: { value: type == 'touchend' ? [] : [touch] },
                changedTouches: { value: [touch] },
            });
            target.dispatchEvent(event);
        });
        expect(getHost()).not.toBeNull();
        expect(root.querySelector('hr')!.style.width).toBe('200px');
        key('Enter');
        expect(root.querySelector('hr')!.style.width).toBe('230px');
        expectThickness(root.querySelector('hr')!, 16);
        expect(getHost()).toBeNull();
    });

    it('keeps enough height for both borders when shrinking', () => {
        initialize();
        selectLine();
        drag(0, -100);
        key('Enter');
        expectThickness(root.querySelector('hr')!, 2);
    });

    it('removes vertical padding when resizing the outlined line', () => {
        initialize();
        root.querySelector('hr')!.style.padding = '3px 5px';
        selectLine();
        drag(20, 10);
        key('Enter');
        const line = root.querySelector('hr')!;
        expect(line.getBoundingClientRect().width).toBe(232);
        expectThickness(line, 22);
        expect(line.style.paddingLeft).toBe('5px');
        expect(line.style.paddingRight).toBe('5px');
    });

    it('restores the original preview when dragging back to the original height', () => {
        initialize();
        const original = root.querySelector('hr')!;
        original.style.backgroundColor = 'red';
        original.style.borderLeft = '3px dashed blue';
        original.style.borderRight = '4px dotted green';
        const line = selectLine();
        const format = spyOn(editor, 'formatContentModel').and.callThrough();
        getHandle().dispatchEvent(new MouseEvent('mousedown', { clientX: 100, clientY: 100 }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 100, clientY: 110 }));
        expectThickness(getHost().shadowRoot!.querySelector('hr')!, 16);
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 100, clientY: 100 }));
        const preview = getHost().shadowRoot!.querySelector('hr')!;
        expect(preview.style.height).toBe('100%');
        expect(preview.style.borderTopWidth).toBe('1px');
        expect(preview.style.borderBottomWidth).toBe('1px');
        expect(preview.style.borderLeft).toBe('3px dashed blue');
        expect(preview.style.borderRight).toBe('4px dotted green');
        expect(preview.style.backgroundColor).toBe('red');
        expect(preview.getBoundingClientRect().height).toBe(6);
        document.dispatchEvent(new MouseEvent('mouseup'));
        expect(line.style.height).toBe('4px');
        expect(line.style.borderTopWidth).toBe('1px');
        expect(format).not.toHaveBeenCalled();
    });

    it('cancels thickness changes without changing the original borders', () => {
        initialize();
        selectLine();
        key('ArrowDown', true);
        expectThickness(getHost().shadowRoot!.querySelector('hr')!, 16);
        key('Escape');
        const line = root.querySelector('hr')!;
        expect(line.style.height).toBe('4px');
        expect(line.style.borderTopWidth).toBe('1px');
        expect(line.style.borderBottomWidth).toBe('1px');
        expect(getHost()).toBeNull();
    });

    [
        { thickness: 1, width: 10 },
        { thickness: 6, width: 10 },
        { thickness: 1, width: 200 },
        { thickness: 6, width: 200 },
    ].forEach(({ thickness, width }) => {
        it(
            'shows eight small, spaced handles around a ' + width + 'x' + thickness + 'px line',
            () => {
                initialize();
                root.innerHTML =
                    '<hr style="display:block;width:' +
                    width +
                    'px;height:0;border:0;' +
                    'border-top:' +
                    thickness +
                    'px solid black">';
                selectLine();
                const wrapper = getHost().shadowRoot!.firstElementChild!;
                const bounds = wrapper.getBoundingClientRect();
                const preview = wrapper.querySelector('hr')!;
                const previewBounds = preview.getBoundingClientRect();
                expect(getComputedStyle(wrapper).outlineOffset).toBe('4px');
                expect(bounds.width).toBe(width);
                expect(bounds.height).toBe(thickness);
                expect(previewBounds.width).toBe(width);
                expect(previewBounds.height).toBe(thickness);
                const directions = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
                const handles = wrapper.querySelectorAll<HTMLElement>('[role=button]');
                expect(
                    Array.from(handles).map(handle => handle.getAttribute('data-resize-handle'))
                ).toEqual(directions);
                const rectangles = directions.map((direction, index) => {
                    const handle = getHandle(direction);
                    const rect = handle.getBoundingClientRect();
                    const horizontal = [0, 0.5, 1, 1, 1, 0.5, 0, 0][index];
                    expect(rect.width).toBe(6);
                    expect(rect.height).toBe(6);
                    expect(rect.left + rect.width / 2).toBeCloseTo(
                        bounds.left - 4 + horizontal * (bounds.width + 8),
                        4
                    );
                    if (direction.charAt(0) == 'n') {
                        expect(previewBounds.top - rect.bottom).toBeCloseTo(4, 4);
                    } else if (direction.charAt(0) == 's') {
                        expect(rect.top - previewBounds.bottom).toBeCloseTo(4, 4);
                    } else {
                        expect(rect.top + rect.height / 2).toBeCloseTo(
                            previewBounds.top + previewBounds.height / 2,
                            4
                        );
                    }
                    expect(handle.style.cursor).toBe(direction + '-resize');
                    return rect;
                });
                rectangles.forEach((rect, index) => {
                    rectangles.slice(index + 1).forEach(other => {
                        const overlaps =
                            rect.left < other.right &&
                            rect.right > other.left &&
                            rect.top < other.bottom &&
                            rect.bottom > other.top;
                        expect(overlaps).toBe(false);
                    });
                });
            }
        );
    });

    [
        { direction: 'nw', deltaX: -20, deltaY: -10, width: '220px' },
        { direction: 'n', deltaX: 20, deltaY: -10, width: '200px' },
        { direction: 'ne', deltaX: 20, deltaY: -10, width: '220px' },
        { direction: 'se', deltaX: 20, deltaY: 10, width: '220px' },
        { direction: 's', deltaX: 20, deltaY: 10, width: '200px' },
        { direction: 'sw', deltaX: -20, deltaY: 10, width: '220px' },
    ].forEach(({ direction, deltaX, deltaY, width }) => {
        it('grows and shrinks from the ' + direction + ' handle', () => {
            initialize();
            selectLine();
            drag(deltaX, deltaY, direction);
            key('Enter');
            expect(root.querySelector('hr')!.style.width).toBe(width);
            expectThickness(root.querySelector('hr')!, 16);
            selectLine();
            drag(-deltaX, -deltaY, direction);
            key('Enter');
            expect(root.querySelector('hr')!.style.width).toBe('200px');
            expectThickness(root.querySelector('hr')!, 6);
        });
    });

    [
        { direction: 'w', deltaX: -30, keyName: 'ArrowLeft' },
        { direction: 'e', deltaX: 30, keyName: 'ArrowRight' },
    ].forEach(({ direction, deltaX, keyName }) => {
        it('resizes only width when dragging the ' + direction + ' handle', () => {
            initialize({ minHeight: 20 });
            selectLine();
            drag(deltaX, 100, direction);
            key('Enter');
            let line = root.querySelector('hr')!;
            expect(line.style.width).toBe('230px');
            expect(line.style.height).toBe('4px');
            expect(line.style.borderTopWidth).toBe('1px');
            expect(line.style.borderBottomWidth).toBe('1px');
            expect(line.getBoundingClientRect().height).toBe(6);
            selectLine();
            drag(-deltaX, -100, direction);
            key('Enter');
            line = root.querySelector('hr')!;
            expect(line.style.width).toBe('200px');
            expect(line.style.height).toBe('4px');
            expect(line.getBoundingClientRect().height).toBe(6);
        });

        it('supports width-only keyboard resizing from the ' + direction + ' handle', () => {
            initialize({ minHeight: 20 });
            selectLine();
            key('ArrowDown', true, direction);
            key(keyName, true, direction);
            key('Enter', false, direction);
            const line = root.querySelector('hr')!;
            expect(line.style.width).toBe('210px');
            expect(line.style.height).toBe('4px');
            expect(line.style.borderTopWidth).toBe('1px');
            expect(line.style.borderBottomWidth).toBe('1px');
            expect(getHost()).toBeNull();
        });
    });

    it('supports keyboard resizing from the northwest handle', () => {
        initialize();
        selectLine();
        key('ArrowLeft', true, 'nw');
        key('ArrowUp', true, 'nw');
        key('Enter', false, 'nw');
        expect(root.querySelector('hr')!.style.width).toBe('210px');
        expectThickness(root.querySelector('hr')!, 16);
    });
});
