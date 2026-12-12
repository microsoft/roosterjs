import { initEditor } from './testUtils';
import { paste } from 'roosterjs-content-model-core';
import { wordHangingIndentClipboard } from './htmlTemplates/wordHangingIndentClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word ordinary hanging indentation', () => {
    const id = 'word-hanging-indent';
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
        paste(editor, wordHangingIndentClipboard);
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    it('retains hanging ordinary and fallback paragraphs', () => {
        const root = document.getElementById(id)!;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const indentations: string[] = [];

        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (
                node.textContent?.startsWith('Hanging paragraph') ||
                node.textContent?.startsWith('Hanging heading') ||
                node.textContent?.includes('Fallback marker item')
            ) {
                indentations.push(getComputedStyle(node.parentElement!).textIndent);
            }
        }

        expect(indentations).toEqual(['-24px', '-12px', '-24px']);
        expect(root.textContent).toContain('A. Fallback marker item');
    });

    it('still removes the redundant negative indent from converted list items', () => {
        const item = document.getElementById(id)!.querySelector('li')!;

        expect(item.textContent).toBe('List control');
        expect(getComputedStyle(item).textIndent).toBe('0px');
    });
});
