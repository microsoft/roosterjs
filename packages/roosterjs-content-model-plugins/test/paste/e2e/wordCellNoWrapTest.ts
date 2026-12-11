import { initEditor } from './testUtils';
import { paste } from 'roosterjs-content-model-core';
import { wordCellNoWrapClipboard } from './htmlTemplates/wordCellNoWrapClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word table cell nowrap paste', () => {
    const id = 'word-cell-nowrap';
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    function cells() {
        return document.getElementById(id)!.querySelectorAll<HTMLTableCellElement>('td,th');
    }

    function lineCount(cell: HTMLElement) {
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        const tops = new Set<number>();
        let text: Node | null;
        while ((text = walker.nextNode())) {
            const range = document.createRange();
            range.selectNodeContents(text);
            Array.from(range.getClientRects()).forEach(rect => tops.add(Math.round(rect.top)));
        }
        return tops.size;
    }

    ['TD', 'TH'].forEach((tag, index) => {
        it('keeps supplied ' + tag + ' nowrap on a single rendered line', () => {
            paste(editor, wordCellNoWrapClipboard);
            const cell = cells()[index];

            expect(cell.tagName).toBe(tag);
            expect(cell.style.whiteSpace).toBe('nowrap');
            expect(lineCount(cell)).toBe(1);
            expect(cell.scrollWidth).toBeGreaterThan(cell.clientWidth);
        });
    });

    it('lets explicit normal override legacy and inherited nowrap', () => {
        paste(editor, {
            ...wordCellNoWrapClipboard,
            rawHtml: wordCellNoWrapClipboard.rawHtml.replace(
                'table-layout:fixed',
                'table-layout:fixed;white-space:nowrap'
            ),
        });
        const cell = cells()[2];

        expect(getComputedStyle(cell).whiteSpace).toBe('normal');
        expect(lineCount(cell)).toBeGreaterThan(1);
    });

    it('lets stylesheet normal override the legacy TH attribute', () => {
        paste(editor, wordCellNoWrapClipboard);
        const cell = cells()[3];

        expect(cell.tagName).toBe('TH');
        expect(getComputedStyle(cell).whiteSpace).toBe('normal');
        expect(lineCount(cell)).toBeGreaterThan(1);
    });

    it('retains CSS nowrap without a legacy attribute', () => {
        paste(editor, wordCellNoWrapClipboard);
        const cell = cells()[4];

        expect(getComputedStyle(cell).whiteSpace).toBe('nowrap');
        expect(lineCount(cell)).toBe(1);
    });

    it('keeps inline CSS priority over stylesheet normal and legacy nowrap', () => {
        paste(editor, wordCellNoWrapClipboard);
        const cell = cells()[5];

        expect(getComputedStyle(cell).whiteSpace).toBe('nowrap');
        expect(lineCount(cell)).toBe(1);
    });

    it('preserves ordinary non-Word HTML nowrap and CSS wrapping controls', () => {
        paste(editor, {
            ...wordCellNoWrapClipboard,
            rawHtml: wordCellNoWrapClipboard.rawHtml.replace(
                '<meta name="ProgId" content="Word.Document">',
                ''
            ),
        });

        Array.from(cells()).forEach((cell, index) => {
            const wraps = index == 2 || index == 3;
            expect(getComputedStyle(cell).whiteSpace).toBe(wraps ? 'normal' : 'nowrap');
            if (wraps) {
                expect(lineCount(cell)).toBeGreaterThan(1);
            } else {
                expect(lineCount(cell)).toBe(1);
            }
        });
    });
});
