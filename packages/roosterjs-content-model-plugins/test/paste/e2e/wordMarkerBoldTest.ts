import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { paste, redo, undo } from 'roosterjs-content-model-core';
import { wordMarkerBoldClipboard } from './htmlTemplates/wordMarkerBoldClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word marker bold isolation', () => {
    const id = 'word-marker-bold';
    let editor: IEditor;
    let root: HTMLElement;

    beforeEach(() => {
        editor = initEditor(id);
        root = document.getElementById(id)!;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function weights(item: Element) {
        const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        const result: string[] = [];
        let node: Node | null;

        while ((node = walker.nextNode())) {
            if (node.textContent!.trim()) {
                result.push(getComputedStyle(node.parentElement!).fontWeight);
            }
        }

        return result;
    }

    function expectItem(index: number, marker: string, body: string[]) {
        const item = root.querySelectorAll('li')[index];
        expect(getComputedStyle(item, '::marker').fontWeight).toBe(marker);
        expect(weights(item)).toEqual(body);
    }

    it('keeps a native-shaped bold marker without bolding an ordinary body', () => {
        paste(editor, wordMarkerBoldClipboard);
        expect(root.querySelectorAll('li').length).toBe(7);
        expect(root.querySelector('li')!.textContent).toBe('Ordinary body');
        expectItem(0, '700', ['400']);
    });

    it('keeps an inline CSS bold marker and mixed normal and bold body runs', () => {
        paste(editor, wordMarkerBoldClipboard);
        expectItem(1, '700', ['400', '700', '400']);
    });

    it('preserves an explicitly bold body', () => {
        paste(editor, wordMarkerBoldClipboard);
        expectItem(2, '700', ['700']);
    });

    it('preserves a normal marker and body', () => {
        paste(editor, wordMarkerBoldClipboard);
        expectItem(3, '400', ['400']);
    });

    it('preserves source-inherited body weights rather than forcing normal', () => {
        paste(editor, wordMarkerBoldClipboard);
        expectItem(4, '700', ['700']);
        expectItem(5, '700', ['500']);
    });

    it('preserves an explicit normal body with a bold marker', () => {
        paste(editor, wordMarkerBoldClipboard);
        expectItem(6, '700', ['400']);
    });

    it('retains the independent weights when exporting the clean model', () => {
        paste(editor, wordMarkerBoldClipboard);
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        root.replaceChildren(...Array.from(output.childNodes));
        expectItem(0, '700', ['400']);
        expectItem(1, '700', ['400', '700', '400']);
    });

    it('retains independent marker and body weights through undo and redo', () => {
        paste(editor, wordMarkerBoldClipboard);
        undo(editor);
        expect(root.querySelector('li')).toBeNull();
        redo(editor);
        expectItem(0, '700', ['400']);
    });

    it('does not change native non-Word ordered list inheritance', () => {
        paste(editor, {
            ...wordMarkerBoldClipboard,
            rawHtml:
                '<ol style="font-weight:bold"><li>Inherited bold</li><li><span style="font-weight:normal">Normal body</span></li></ol>',
        });
        expectItem(0, '700', ['700']);
        expectItem(1, '700', ['400']);
    });
});
