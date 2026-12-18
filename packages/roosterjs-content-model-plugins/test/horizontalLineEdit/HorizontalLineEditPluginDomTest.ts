import { EditPlugin } from '../../lib/edit/EditPlugin';
import { HorizontalLineEditPlugin } from '../../lib/horizontalLineEdit/HorizontalLineEditPlugin';
import { initEditor, removeElement } from '../TestHelper';
import { redo, undo } from 'roosterjs-content-model-core';
import { setAlignment } from 'roosterjs-content-model-api';
import type { ContentModelDivider, IEditor } from 'roosterjs-content-model-types';

describe('HorizontalLineEditPlugin DOM integration', () => {
    let editor: IEditor;
    let root: HTMLElement;

    beforeEach(() => {
        editor = initEditor('horizontalLineEditDomTest', [
            new EditPlugin(),
            new HorizontalLineEditPlugin(),
        ]);
        root = document.getElementById('horizontalLineEditDomTest')!;
        root.innerHTML =
            '<hr style="width:200px;height:4px;border:1px solid black">' +
            '<div>Text</div><hr style="width:100px;height:2px;border:0">';
    });

    afterEach(() => {
        editor.dispose();
        removeElement('horizontalLineEditDomTest');
    });

    function selectLine(index = 0) {
        const line = root.querySelectorAll('hr')[index];
        line.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
        line.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
        return line;
    }

    function getHost() {
        return root.querySelector<HTMLSpanElement>('[data-horizontal-line-edit]')!;
    }

    function getHandle() {
        return getHost().shadowRoot!.querySelector<HTMLElement>('[data-resize-handle="se"]')!;
    }

    function key(name: string) {
        getHandle().dispatchEvent(
            new KeyboardEvent('keydown', {
                key: name,
                bubbles: true,
                cancelable: true,
                composed: true,
            })
        );
    }

    it('selects only the clicked line and keeps it selected when its actual handle gains focus', () => {
        const line = selectLine(1);
        const host = getHost();
        expect(host.contains(line)).toBeTrue();
        expect(host.shadowRoot!.querySelectorAll('[data-resize-handle]').length).toBe(8);
        getHandle().focus();
        expect(host.shadowRoot!.activeElement).toBe(getHandle());
        expect(getHost()).toBe(host);
        const model = editor.getContentModelCopy('disconnected');
        const dividers = model.blocks.filter(
            (block): block is ContentModelDivider => block.blockType == 'Divider'
        );
        expect(dividers.length).toBe(2);
        expect(dividers.map(divider => !!divider.isSelected)).toEqual([false, true]);
        expect(JSON.stringify(model)).not.toContain('data-horizontal-line-edit');
        expect(JSON.stringify(model)).not.toContain('data-resize-handle');
    });

    it('restores a custom caret color after Escape, without modifying original styles', () => {
        editor.setEditorStyle('customCaretColor', 'caret-color: rgb(12, 34, 56);');
        const line = root.querySelector('hr')!;
        const originalStyle = line.style.cssText;
        selectLine();
        expect(getComputedStyle(root).caretColor).toBe('rgba(0, 0, 0, 0)');
        key('Escape');
        expect(getComputedStyle(root).caretColor).toBe('rgb(12, 34, 56)');
        expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
        expect(line.style.cssText).toBe(originalStyle);
    });

    it('excludes editing UI from actual undo snapshots', () => {
        selectLine();
        const snapshot = editor.takeSnapshot()!;
        expect(snapshot.html).not.toContain('data-horizontal-line-edit');
        expect(snapshot.html).not.toContain('data-resize-handle');
        expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
    });

    it('moves selection to another line and resolves a replacement node after committing', () => {
        selectLine();
        key('ArrowRight');
        selectLine(1);
        const currentLine = root.querySelectorAll('hr')[1];
        expect(getHost().contains(currentLine)).toBeTrue();
        expect(currentLine.style.width).toBe('100px');
        const model = editor.getContentModelCopy('disconnected');
        const dividers = model.blocks.filter(
            (block): block is ContentModelDivider => block.blockType == 'Divider'
        );
        expect(dividers.map(divider => !!divider.isSelected)).toEqual([false, true]);
    });

    it('finishes resizing before EditPlugin deletes the selected line', () => {
        selectLine();
        key('ArrowDown');
        key('Delete');
        expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
        expect(root.querySelectorAll('hr').length).toBe(1);
        expect(root.textContent).toBe('Text');
        expect(root.querySelector('hr')!.style.width).toBe('100px');
    });

    it('aligns the selected divider without changing the other divider or text', () => {
        selectLine(1);
        setAlignment(editor, 'center');
        const lines = root.querySelectorAll('hr');
        expect(lines[0].style.marginLeft).toBe('');
        expect(lines[1].style.marginLeft).toBe('auto');
        expect(lines[1].style.marginRight).toBe('auto');
        expect(root.textContent).toBe('Text');
        expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
    });

    it('uses a visible block preview inside a collapsed-border table', () => {
        root.innerHTML =
            '<table style="border-collapse:collapse"><tbody><tr><td>' +
            '<hr style="width:200px;height:4px;display:table;border:1px solid red">' +
            '</td></tr></tbody></table>';
        selectLine();
        key('ArrowDown');
        const preview = getHost().shadowRoot!.querySelector('hr')!;
        expect(getComputedStyle(preview).display).toBe('block');
        expect(getComputedStyle(preview).borderTopStyle).toBe('solid');
        expect(preview.getBoundingClientRect().height).toBeGreaterThan(0);
        key('Enter');
        const line = root.querySelector<HTMLHRElement>('td hr')!;
        expect(line).not.toBeNull();
        expect(line.style.display).toBe('table');
        expect(line.style.borderTopColor).toBe('red');
        expect(root.querySelectorAll('hr').length).toBe(1);
    });

    it('commits through the real transaction and supports undo and redo without UI wrappers', () => {
        const before = root.querySelector('hr')!.style.cssText;
        selectLine();
        key('ArrowRight');
        key('ArrowDown');
        key('Enter');
        const committed = root.querySelector('hr')!.style.cssText;
        expect(committed).not.toBe(before);
        expect(root.querySelectorAll('hr')[1].style.width).toBe('100px');
        expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
        undo(editor);
        expect(root.querySelector('hr')!.style.width).toBe('200px');
        expect(root.querySelector('hr')!.style.height).toBe('4px');
        expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
        redo(editor);
        expect(root.querySelector('hr')!.style.cssText).toBe(committed);
        expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
        expect(root.querySelectorAll('hr').length).toBe(2);
    });

    [
        { name: 'side colors', borderColor: 'red green blue transparent', backgroundColor: 'red' },
        { name: 'currentColor', borderColor: 'currentColor', backgroundColor: 'red' },
        { name: 'default colors', borderColor: '', backgroundColor: '' },
        { name: 'transparent background', borderColor: 'red', backgroundColor: 'transparent' },
        {
            name: 'dark-mode colors',
            borderColor: 'red green blue transparent',
            backgroundColor: 'red',
            darkMode: true,
        },
    ].forEach(({ name, borderColor, backgroundColor, darkMode }) => {
        it('preserves ' + name + ' through real preview, commit, undo and redo', () => {
            const line = root.querySelector('hr')!;
            line.style.borderColor = borderColor;
            line.style.backgroundColor = backgroundColor;
            line.style.color = 'rgb(12, 34, 56)';
            if (darkMode) {
                editor.setDarkModeState(true);
            }
            const style = getComputedStyle(line);
            const expectedColors = {
                borderTopColor: style.borderTopColor,
                borderRightColor: style.borderRightColor,
                borderBottomColor: style.borderBottomColor,
                borderLeftColor: style.borderLeftColor,
                backgroundColor: style.backgroundColor,
            };
            const expectColors = (element: HTMLHRElement) =>
                expect(getComputedStyle(element)).toEqual(jasmine.objectContaining(expectedColors));
            selectLine();
            key('ArrowDown');
            expectColors(getHost().shadowRoot!.querySelector('hr')!);
            key('Enter');
            expectColors(root.querySelector('hr')!);
            undo(editor);
            expectColors(root.querySelector('hr')!);
            expect(root.querySelector('hr')!.style.height).toBe('4px');
            redo(editor);
            expectColors(root.querySelector('hr')!);
            expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
        });
    });
});
