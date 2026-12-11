import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { paste } from 'roosterjs-content-model-core';
import { wordListOverrideClipboard } from './htmlTemplates/wordListOverrideClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word list metadata overrides', () => {
    const id = 'word-list-overrides';
    let editor: IEditor;
    let root: HTMLElement;

    beforeEach(() => {
        editor = initEditor(id);
        root = document.getElementById(id)!;
        paste(editor, wordListOverrideClipboard);
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function expectList(text: string, start: number, style: string, items: string[]) {
        const item = Array.from(root.querySelectorAll('li')).find(li => li.textContent === text);
        expect(item).toBeDefined();
        const list = item?.closest('ol');
        expect(list?.start).toBe(start);
        expect(list ? getComputedStyle(list).listStyleType : undefined).toBe(style);
        expect(Array.from(list?.children || []).map(li => li.textContent)).toEqual(items);
    }

    it('overrides only the start and continues sibling items without restarting', () => {
        expectList('Start override', 7, 'upper-alpha', ['Start override', 'Continued override']);
    });

    it('overrides only the format while inheriting the base start', () => {
        expectList('Format override', 4, 'upper-roman', ['Format override']);
    });

    it('does not mutate the definition shared by independent LFOs', () => {
        expectList('Unmodified instance', 4, 'upper-alpha', ['Unmodified instance']);
    });

    it('preserves an explicitly supplied zero start', () => {
        expectList('Zero override', 0, 'decimal', ['Zero override']);
    });

    it('uses supplied overrides without a base and preserves missing metadata fallback', () => {
        expectList('Override without base', 7, 'decimal', ['Override without base']);
        expectList('Format without base', 1, 'upper-roman', ['Format without base']);
        expect(root.textContent).toContain('A. Missing metadata');
        expect(root.querySelectorAll('li').length).toBe(7);
    });

    it('retains the resolved start and style when exporting the clean model', () => {
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        root.replaceChildren(...Array.from(output.childNodes));
        expectList('Start override', 7, 'upper-alpha', ['Start override', 'Continued override']);
        expectList('Format override', 4, 'upper-roman', ['Format override']);
    });
});
