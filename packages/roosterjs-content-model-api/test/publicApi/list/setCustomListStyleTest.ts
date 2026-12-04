import { Editor, redo, undo } from 'roosterjs-content-model-core';
import { IEditor } from 'roosterjs-content-model-types';
import { setCustomListStyle } from '../../../lib/publicApi/list/setCustomListStyle';
import { setListStyle } from '../../../lib/publicApi/list/setListStyle';
import {
    BulletListType,
    createDomToModelContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';

describe('setCustomListStyle', () => {
    let editor: IEditor;
    let div: HTMLDivElement;

    beforeEach(() => {
        div = document.createElement('div');
        document.body.appendChild(div);
        div.innerHTML = '<ul style="list-style-type: disc"><li>first</li><li>second</li></ul>';
        editor = new Editor(div, {
            initialModel: domToContentModel(div, createDomToModelContext()),
        });
        const text = div.querySelector('li')!.firstChild!;
        const range = document.createRange();

        range.setStart(text, 2);
        range.collapse(true);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    });

    afterEach(() => {
        editor.dispose();
        document.body.removeChild(div);
    });

    it('focuses and runs a named formatting transaction', () => {
        const focus = spyOn(editor, 'focus').and.callThrough();
        const format = spyOn(editor, 'formatContentModel').and.callThrough();

        setCustomListStyle(editor, '\u2605 ');

        expect(focus).toHaveBeenCalled();
        expect(format).toHaveBeenCalledWith(jasmine.any(Function), {
            apiName: 'setCustomListStyle',
        });
        expect(div.querySelector('ul')!.style.listStyleType).toBe('"\u2605 "');
        expect(div.querySelectorAll('li').length).toBe(2);
        const selection = editor.getDOMSelection();

        expect(selection?.type).toBe('range');
        if (selection?.type == 'range') {
            expect(selection.range.startContainer.textContent).toBe('first');
            expect(selection.range.startOffset).toBe(2);
            expect(selection.range.collapsed).toBe(true);
        }
    });

    it('survives a DOM/model round trip and can be replaced by a built-in style', () => {
        setListStyle(editor, { unorderedStyleType: BulletListType.Dash });
        setCustomListStyle(editor, '\u{1f680} ');
        editor.dispose();
        editor = new Editor(div, {
            initialModel: domToContentModel(div, createDomToModelContext()),
        });

        expect(div.querySelector('ul')!.style.listStyleType).toBe('"\u{1f680} "');
        Array.from(div.querySelectorAll('li')).forEach(item => {
            expect(item.style.listStyleType).toBe('');
        });

        const range = document.createRange();

        range.selectNodeContents(div.querySelector('li')!);
        range.collapse(true);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        setListStyle(editor, { unorderedStyleType: BulletListType.Square });

        expect(div.querySelector('ul')!.style.listStyleType).toBe('square');
    });

    it('undoes and redoes in one step', () => {
        setCustomListStyle(editor, '\u2605');
        undo(editor);

        expect(div.querySelector('ul')!.style.listStyleType).toBe('disc');

        redo(editor);

        expect(div.querySelector('ul')!.style.listStyleType).toBe('"\u2605"');
    });

    it('renders quotes and backslashes as literal CSS strings', () => {
        setCustomListStyle(editor, '"\\ ');

        expect(getComputedStyle(div.querySelector('li')!).listStyleType).toBe('"\\"\\\\ "');
    });

    it('preserves a backward range spanning list items', () => {
        const range = document.createRange();

        range.setStart(div.querySelectorAll('li')[0].firstChild!, 1);
        range.setEnd(div.querySelectorAll('li')[1].firstChild!, 3);
        editor.setDOMSelection({ type: 'range', range, isReverted: true });

        setCustomListStyle(editor, '* ');

        const selection = editor.getDOMSelection();

        expect(selection?.type).toBe('range');
        if (selection?.type == 'range') {
            expect(selection.isReverted).toBe(true);
            expect(selection.range.toString()).toBe('irstsec');
            expect(selection.range.startOffset).toBe(1);
            expect(selection.range.endOffset).toBe(3);
        }
        expect(div.querySelector('ul')!.style.listStyleType).toBe('"* "');
    });
});
