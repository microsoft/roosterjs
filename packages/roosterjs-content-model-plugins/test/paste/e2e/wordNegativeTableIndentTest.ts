import { initEditor } from './testUtils';
import { paste } from 'roosterjs-content-model-core';
import { wordNegativeTableIndentClipboard } from './htmlTemplates/wordNegativeTableIndentClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word negative table indentation paste', () => {
    const id = 'word-negative-table-indent';
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    it('retains explicit negative indentation through paste and DOM rendering', () => {
        paste(editor, wordNegativeTableIndentClipboard);
        const root = document.getElementById(id)!;
        const table = root.querySelector('table')!;
        const baseline = root.querySelector('p')!;

        expect(table.style.marginLeft).toBe('-24px');
        expect(getComputedStyle(table).cssFloat).toBe('none');
        expect(table.getBoundingClientRect().left - baseline.getBoundingClientRect().left).toBe(
            -24
        );
    });

    it('retains CSS margin and text alignment priority over earlier HTML declarations', () => {
        paste(editor, wordNegativeTableIndentClipboard);
        const table = document.getElementById(id)!.querySelectorAll('table')[1];

        expect(table.style.marginLeft).toBe('24px');
        expect(table.getAttribute('align')).toBeNull();
        expect(getComputedStyle(table).textAlign).toBe('left');
    });

    ['left', 'right'].forEach((side, index) => {
        it('cleans negative floating margins without dropping ' + side + ' alignment', () => {
            paste(editor, wordNegativeTableIndentClipboard);
            const table = document.getElementById(id)!.querySelectorAll('table')[index + 2];

            expect(parseFloat(getComputedStyle(table).marginLeft)).toBe(0);
            expect(table.getAttribute('align')).toBe(side);
            expect(getComputedStyle(table).cssFloat).toBe(side);
        });
    });

    it('leaves ordinary HTML negative indentation and CSS priority unchanged', () => {
        paste(editor, {
            ...wordNegativeTableIndentClipboard,
            rawHtml: wordNegativeTableIndentClipboard.rawHtml.replace(
                '<meta name="ProgId" content="Word.Document">',
                ''
            ),
        });
        const tables = document.getElementById(id)!.querySelectorAll('table');

        expect(tables[0].style.marginLeft).toBe('-24px');
        expect(tables[1].style.marginLeft).toBe('24px');
        expect(tables[1].getAttribute('align')).toBeNull();
        expect(getComputedStyle(tables[1]).textAlign).toBe('left');
    });
});
