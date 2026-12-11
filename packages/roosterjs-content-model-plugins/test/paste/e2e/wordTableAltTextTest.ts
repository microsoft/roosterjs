import { clearFormat } from 'roosterjs-content-model-api';
import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { paste, redo, undo } from 'roosterjs-content-model-core';
import { wordTableAltTextClipboard } from './htmlTemplates/wordTableAltTextClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word table alternative metadata paste', () => {
    const id = 'word-table-alternative-metadata';
    const summary = 'Revenue by region and quarter';
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    function tables() {
        return document.getElementById(id)!.querySelectorAll('table');
    }

    function exportTables() {
        const root = document.createElement('div');
        contentModelToDom(
            document,
            root,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        return root.querySelectorAll('table');
    }

    it('retains supplied title and summary in the DOM and table model', () => {
        paste(editor, wordTableAltTextClipboard);
        const table = editor.getContentModelCopy('clean').blocks.find(b => b.blockType == 'Table');

        expect(table?.format).toEqual(
            jasmine.objectContaining({ title: 'Quarterly revenue', summary })
        );
        expect(tables()[0].title).toBe('Quarterly revenue');
        expect(tables()[0].getAttribute('summary')).toBe(summary);
        expect(tables()[0].hasAttribute('unrelated')).toBeFalse();
    });

    it('retains an empty summary and existing empty-title normalization', () => {
        paste(editor, wordTableAltTextClipboard);

        expect(tables()[1].getAttribute('summary')).toBe('');
        expect(tables()[1].hasAttribute('title')).toBeFalse();
        expect(exportTables()[1].getAttribute('summary')).toBe('');
    });

    it('treats special characters as literal metadata, never markup', () => {
        paste(editor, wordTableAltTextClipboard);
        const table = exportTables()[2];

        expect(table.title).toBe('"Report" <2026> & totals');
        expect(table.getAttribute('summary')).toBe('<img src=x onerror=alert(1)> & "totals"');
        expect(table.querySelector('img')).toBeNull();
        expect(table.textContent).toBe('Literal textControl');
    });

    it('does not invent metadata or inherit it from adjacent tables', () => {
        paste(editor, wordTableAltTextClipboard);
        [tables()[3], exportTables()[3]].forEach(table => {
            expect(table.hasAttribute('title')).toBeFalse();
            expect(table.hasAttribute('summary')).toBeFalse();
        });
    });

    it('keeps independently supplied title-only and summary-only values', () => {
        paste(editor, wordTableAltTextClipboard);

        expect(tables()[4].title).toBe('Title only');
        expect(tables()[4].hasAttribute('summary')).toBeFalse();
        expect(tables()[5].hasAttribute('title')).toBeFalse();
        expect(tables()[5].getAttribute('summary')).toBe('Summary only');
    });

    it('preserves standard metadata on non-Word input without copying arbitrary attributes', () => {
        paste(editor, {
            ...wordTableAltTextClipboard,
            rawHtml: wordTableAltTextClipboard.rawHtml.replace(
                '<meta name="ProgId" content="Word.Document">',
                ''
            ),
        });

        expect(tables()[0].title).toBe('Quarterly revenue');
        expect(tables()[0].getAttribute('summary')).toBe(summary);
        expect(tables()[0].hasAttribute('unrelated')).toBeFalse();
        expect(tables()[3].hasAttribute('summary')).toBeFalse();
    });

    it('retains summaries in a clean disconnected export without cached DOM', () => {
        paste(editor, wordTableAltTextClipboard);

        expect(Array.from(exportTables()).map(table => table.getAttribute('summary'))).toEqual([
            summary,
            '',
            '<img src=x onerror=alert(1)> & "totals"',
            null,
            null,
            'Summary only',
        ]);
    });

    it('retains descriptive metadata when clearing an entire table', () => {
        paste(editor, wordTableAltTextClipboard);
        expect(tables()[0].style.backgroundColor).toBe('yellow');
        editor.setDOMSelection({
            type: 'table',
            table: tables()[0],
            firstRow: 0,
            lastRow: 0,
            firstColumn: 0,
            lastColumn: 1,
        });
        clearFormat(editor);

        expect(tables()[0].title).toBe('Quarterly revenue');
        expect(tables()[0].getAttribute('summary')).toBe(summary);
        expect(tables()[0].style.backgroundColor).toBe('');
        expect(exportTables()[0].title).toBe('Quarterly revenue');
        expect(exportTables()[0].getAttribute('summary')).toBe(summary);
    });

    it('keeps whole-table metadata and background when clearing only one cell', () => {
        paste(editor, wordTableAltTextClipboard);
        editor.setDOMSelection({
            type: 'table',
            table: tables()[0],
            firstRow: 0,
            lastRow: 0,
            firstColumn: 0,
            lastColumn: 0,
        });
        clearFormat(editor);

        expect(tables()[0].title).toBe('Quarterly revenue');
        expect(tables()[0].getAttribute('summary')).toBe(summary);
        expect(tables()[0].style.backgroundColor).toBe('yellow');
    });

    it('preserves metadata through paste undo and redo', () => {
        paste(editor, wordTableAltTextClipboard);
        undo(editor);
        expect(tables().length).toBe(0);
        redo(editor);

        expect(tables().length).toBe(6);
        expect(tables()[0].title).toBe('Quarterly revenue');
        expect(tables()[0].getAttribute('summary')).toBe(summary);
        expect(tables()[1].getAttribute('summary')).toBe('');
    });
});
