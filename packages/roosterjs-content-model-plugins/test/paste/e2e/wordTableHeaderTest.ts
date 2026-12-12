import { clearFormat, editTable } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordTableHeaderClipboard } from './htmlTemplates/wordTableHeaderClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word native table header group', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-table-header');
        root = document.getElementById('word-table-header') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html?: string) {
        paste(editor, {
            ...wordTableHeaderClipboard,
            rawHtml: html === undefined ? wordTableHeaderClipboard.rawHtml : html,
        });
        return root.querySelector('table')!;
    }

    function select(firstRow: number, lastRow = firstRow, firstColumn = 0, lastColumn = 1) {
        editor.setDOMSelection({
            type: 'table',
            table: root.querySelector('table')!,
            firstRow,
            lastRow,
            firstColumn,
            lastColumn,
        });
    }

    it('preserves both native header rows as TD without bolding or reordering', () => {
        const table = run();
        expect(table.tHead?.rows.length).toBe(2);
        expect(table.tBodies[0].rows.length).toBe(22);
        expect(table.rows.length).toBe(24);
        expect(table.querySelectorAll('th').length).toBe(0);
        expect(getComputedStyle(table.rows[0].cells[0]).fontWeight).toBe('400');
        expect(
            Array.from(table.rows)
                .slice(0, 3)
                .map(row => row.textContent)
        ).toEqual(['Column AColumn B', 'Unit AUnit B', 'Data A01Data B01']);
    });

    it('clones exports and freshly generically repastes semantic groups', () => {
        run();
        const exported = document.createElement('div');
        contentModelToDom(
            document,
            exported,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(exported.querySelector('thead')?.textContent).toBe('Column AColumn BUnit AUnit B');
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        const table = run(exported.innerHTML);
        expect(table.tHead?.rows.length).toBe(2);
        expect(table.rows.length).toBe(24);
    });

    it('inserts and deletes inside the header with selection and undo redo', () => {
        run();
        select(0);
        editTable(editor, 'insertBelow');
        expect(root.querySelector('thead')?.querySelectorAll('tr').length).toBe(3);
        expect(editor.getDOMSelection()?.type).toBe('table');
        editTable(editor, 'deleteRow');
        expect(root.querySelector('thead')?.querySelectorAll('tr').length).toBe(2);
        undo(editor);
        expect(root.querySelector('thead')?.querySelectorAll('tr').length).toBe(3);
        redo(editor);
        expect(root.querySelector('thead')?.querySelectorAll('tr').length).toBe(2);
    });

    it('does not promote a newly inserted body row to a header', () => {
        run();
        select(2);
        editTable(editor, 'insertAbove');
        expect(root.querySelector('thead')?.querySelectorAll('tr').length).toBe(2);
        expect(root.querySelector('tbody')?.querySelectorAll('tr').length).toBe(23);
    });

    it('splits a header cell into another row in the same group', () => {
        run();
        select(0, 0, 0, 0);
        editTable(editor, 'splitVertically');
        expect(root.querySelector('thead')?.querySelectorAll('tr').length).toBe(3);
        expect(root.querySelector('tbody')?.querySelectorAll('tr').length).toBe(22);
    });

    it('rejects a merge across the header body boundary without losing text', () => {
        run();
        select(1, 2, 0, 0);
        editTable(editor, 'mergeCells');
        const table = root.querySelector('table')!;
        expect(table.rows[1].cells[0].rowSpan).toBe(1);
        expect(table.rows[2].cells[0].textContent).toBe('Data A01');
        expect(table.tHead?.rows.length).toBe(2);
    });

    it('keeps semantic identity when clearing presentation', () => {
        run();
        select(0, 1);
        clearFormat(editor);
        expect(root.querySelector('thead')?.textContent).toBe('Column AColumn BUnit AUnit B');
    });

    it('preserves nested header groups independently', () => {
        const table = run(
            '<table><thead><tr><td>Outer<table><thead><tr><td>Inner</td></tr></thead>' +
                '<tbody><tr><td>Inner body</td></tr></tbody></table></td></tr></thead>' +
                '<tbody><tr><td>Outer body</td></tr></tbody></table>'
        );
        expect(table.tHead?.rows.length).toBe(1);
        expect(table.rows.length).toBe(2);
        expect(table.querySelector('table')?.tHead?.textContent).toBe('Inner');
    });

    it('limits oversized rowspans to the supplied group', () => {
        const table = run(
            '<table><thead><tr><td rowspan="99">Header</td><td>H1</td></tr>' +
                '<tr><td>H2</td></tr></thead><tbody><tr><td>B1</td><td>B2</td></tr></tbody></table>'
        );
        expect(table.rows[0].cells[0].rowSpan).toBe(2);
        expect(table.rows[2].cells.length).toBe(2);
        expect(table.rows[2].cells[0].textContent).toBe('B1');
    });

    it('retains authored group display overrides on the group not the rows', () => {
        const table = run(
            '<table><thead style="display:table-row-group"><tr><td>Header</td></tr></thead>' +
                '<tbody><tr><td>Body</td></tr></tbody></table>'
        );
        expect(table.tHead?.style.display).toBe('table-row-group');
        expect(table.rows[0].style.display).toBe('');
    });

    it('honors disallowed header tags without recreating them', () => {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: {},
                    additionalAllowedTags: [],
                    additionalDisallowedTags: ['thead'],
                }),
            ],
        });
        const table = run();
        expect(table.tHead).toBeNull();
        expect(root.textContent).toContain('Data A01');
    });

    it('leaves ordinary body controls ordinary and does not infer a header from TH', () => {
        const table = run(
            '<table><tbody><tr><th>Label</th><td>Value</td></tr>' +
                '<tr><td>Body</td><td>Value</td></tr></tbody></table>'
        );
        expect(table.tHead).toBeNull();
        expect(table.rows.length).toBe(2);
        expect(table.rows[0].cells[0].tagName).toBe('TH');
    });

    it('keeps hidden header rows hidden without dropping source text', () => {
        const table = run(
            '<table><thead><tr style="display:none;height:20px"><td>Hidden</td></tr>' +
                '<tr><td>Visible</td></tr></thead><tbody><tr><td>Body</td></tr></tbody></table>'
        );
        expect(table.tHead?.rows.length).toBe(2);
        expect(table.rows[0].getBoundingClientRect().height).toBe(0);
        expect(table.rows[0].style.height).toBe('20px');
        expect(root.textContent).toContain('Hidden');
        expect(root.innerText).not.toContain('Hidden');
    });

    it('sanitizes group display without removing header identity', () => {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: { display: false },
                    attributeSanitizers: {},
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
        const table = run(
            '<table><thead style="display:none"><tr><td>Header</td></tr></thead>' +
                '<tbody><tr><td>Body</td></tr></tbody></table>'
        );
        expect(table.tHead?.style.display).toBe('');
        expect(table.rows[0].style.display).toBe('');
        expect(root.innerText).toContain('Header');
    });

    it('preserves generic footer logical order without inferring native footer semantics', () => {
        const table = run(
            '<table><tfoot><tr><td>Footer</td></tr></tfoot>' +
                '<tbody><tr><td>Body</td></tr></tbody><thead><tr><td>Header</td></tr></thead></table>'
        );
        expect(Array.from(table.rows).map(row => row.textContent)).toEqual([
            'Header',
            'Body',
            'Footer',
        ]);
        expect(table.tFoot?.textContent).toBe('Footer');
        expect(table.tHead?.textContent).toBe('Header');
    });

    it('retains distinct body groups and rowspan zero boundaries', () => {
        const table = run(
            '<table><thead><tr><td rowspan="0">Header</td><td>H1</td></tr>' +
                '<tr><td>H2</td></tr></thead><tbody><tr><td rowspan="0">B1</td><td>B2</td></tr></tbody>' +
                '<tbody><tr><td>B3</td><td>B4</td></tr></tbody></table>'
        );
        expect(table.tBodies.length).toBe(2);
        expect(table.rows[0].cells[0].rowSpan).toBe(2);
        select(2, 3, 0, 0);
        editTable(editor, 'mergeCells');
        expect(root.querySelector('table')!.rows[2].cells[0].rowSpan).toBe(1);
        expect(root.querySelector('table')!.rows[3].cells[0].textContent).toBe('B3');
    });

    it('removes the last header without promoting body rows and restores it on undo', () => {
        run();
        select(0, 1);
        editTable(editor, 'deleteRow');
        expect(root.querySelector('thead')).toBeNull();
        expect(root.querySelector('table')!.rows[0].textContent).toBe('Data A01Data B01');
        undo(editor);
        expect(root.querySelector('thead')?.querySelectorAll('tr').length).toBe(2);
    });

    it('merges within the header and splits again without crossing groups', () => {
        run();
        select(0, 1, 0, 0);
        editTable(editor, 'mergeCells');
        expect(root.querySelector('thead tr td')?.getAttribute('rowspan')).toBe('2');
        select(0, 0, 0, 0);
        editTable(editor, 'splitVertically');
        expect(root.querySelector('thead tr td')?.getAttribute('rowspan')).toBeNull();
        expect(root.querySelector('thead')?.querySelectorAll('tr').length).toBe(3);
        expect(root.querySelector('tbody')?.querySelectorAll('tr').length).toBe(22);
    });
});
