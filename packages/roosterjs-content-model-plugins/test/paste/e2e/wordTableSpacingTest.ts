import { clearFormat, editTable } from 'roosterjs-content-model-api';
import {
    contentModelToDom,
    createDomToModelContext,
    createModelToDomContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordTableSpacingClipboard } from './htmlTemplates/wordTableSpacingClipboard';
import type { IEditor, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word table cell spacing', () => {
    const id = 'word-table-cell-spacing';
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

    function table() {
        return root.querySelector('table')!;
    }

    function pasteTable(style: string, attributes = 'cellspacing="4"', word = true) {
        paste(editor, {
            ...wordTableSpacingClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                '</head><body><!--StartFragment-->' +
                `<table ${attributes} style="${style}"><tr>` +
                '<td style="width:80px">One</td><td style="width:80px">Two</td>' +
                '</tr><tr><td>Three</td><td>Four</td></tr></table>' +
                '<!--EndFragment--></body></html>',
        });
    }

    function exportTable() {
        const container = document.createElement('div');
        contentModelToDom(
            document,
            container,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        return container.querySelector('table')!;
    }

    function configure(
        styleSanitizers: Record<string, ValueSanitizer>,
        attributeSanitizers: Record<string, ValueSanitizer> = {}
    ) {
        editor.dispose();
        editor = new Editor(root as HTMLDivElement, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers,
                    attributeSanitizers,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
    }

    it('preserves the exact native-shape measurement instead of its rounded fallback', () => {
        pasteTable('mso-cellspacing:3.3pt');
        expect(table().style.borderSpacing).toBe('4.4px');
        expect(exportTable().style.borderSpacing).toBe('4.4px');
    });

    it('keeps explicit standard CSS ahead of MSO and legacy spacing', () => {
        pasteTable('mso-cellspacing:3.3pt;border-spacing:7px 9px');
        expect(getComputedStyle(table()).borderSpacing).toBe('7px 9px');
    });

    it('preserves standard two-axis spacing without legacy attributes', () => {
        pasteTable('border-collapse:separate;border-spacing:6px 8px', '');
        expect(exportTable().style.borderSpacing).toBe('6px 8px');
    });

    it('does not erase legacy spacing when explicitly separate', () => {
        pasteTable('border-collapse:separate');
        expect(getComputedStyle(table()).borderSpacing).toBe('4px');
    });

    it('retains existing legacy-only spacing', () => {
        pasteTable('');
        expect(getComputedStyle(table()).borderSpacing).toBe('4px');
    });

    it('does not invent spacing for absent inputs', () => {
        pasteTable('', '');
        expect(table().style.borderSpacing).toBe('');
        expect(exportTable().hasAttribute('cellspacing')).toBeFalse();
    });

    it('preserves explicit zero over a nonzero fallback', () => {
        pasteTable('mso-cellspacing:0pt');
        expect(getComputedStyle(table()).borderSpacing).toBe('0px');
    });

    it('retains standard zero ahead of nonzero MSO spacing', () => {
        pasteTable('mso-cellspacing:3.3pt;border-spacing:0');
        expect(getComputedStyle(table()).borderSpacing).toBe('0px');
    });

    it('ignores physical gaps in collapse mode', () => {
        pasteTable('mso-cellspacing:3.3pt;border-collapse:collapse');
        expect(getComputedStyle(table()).borderCollapse).toBe('collapse');
        const cells = table().rows[0].cells;
        expect(cells[1].getBoundingClientRect().left - cells[0].getBoundingClientRect().right).toBe(
            0
        );
    });

    ['-1pt', 'garbage', '3.3pt 4pt', 'url(https://example.invalid/x)', '10%', '3.3'].forEach(
        value => {
            it('ignores invalid native measurement ' + value, () => {
                pasteTable('mso-cellspacing:' + value);
                expect(getComputedStyle(table()).borderSpacing).toBe('4px');
            });
        }
    );

    [
        ['.5pt', '0.667px'],
        ['1in', '96px'],
        ['3.3PT', '4.4px'],
        ['0', '0px'],
    ].forEach(([value, expected]) => {
        it('converts the native absolute measurement ' + value, () => {
            pasteTable('mso-cellspacing:' + value);
            expect(exportTable().style.borderSpacing).toBe(expected);
        });
    });

    it('does not interpret MSO metadata on non-Word input', () => {
        pasteTable('mso-cellspacing:3.3pt', 'cellspacing="4"', false);
        expect(getComputedStyle(table()).borderSpacing).toBe('4px');
    });

    it('preserves standard spacing on non-Word input', () => {
        pasteTable('border-spacing:6px 8px', '', false);
        expect(getComputedStyle(table()).borderSpacing).toBe('6px 8px');
    });

    it('honors source metadata rejection', () => {
        configure({ 'mso-cellspacing': false });
        pasteTable('mso-cellspacing:3.3pt');
        expect(getComputedStyle(table()).borderSpacing).toBe('4px');
    });

    it('honors source metadata replacement', () => {
        configure({ 'mso-cellspacing': () => '6pt' });
        pasteTable('mso-cellspacing:3.3pt');
        expect(getComputedStyle(table()).borderSpacing).toBe('8px');
    });

    it('honors destination CSS rejection without resurrecting MSO metadata', () => {
        configure({ 'border-spacing': false });
        pasteTable('border-spacing:7px;mso-cellspacing:3.3pt');
        expect(getComputedStyle(table()).borderSpacing).toBe('4px');
    });

    it('honors destination CSS replacement for translated MSO metadata', () => {
        configure({ 'border-spacing': () => '10px 12px' });
        pasteTable('mso-cellspacing:3.3pt');
        expect(getComputedStyle(table()).borderSpacing).toBe('10px 12px');
    });

    it('honors legacy attribute rejection', () => {
        configure({}, { cellspacing: false });
        pasteTable('');
        expect(table().hasAttribute('cellspacing')).toBeFalse();
    });

    it('rejects invalid sanitizer output rather than storing arbitrary CSS', () => {
        configure({ 'border-spacing': () => '3px;color:red' });
        pasteTable('mso-cellspacing:3.3pt');
        expect(getComputedStyle(table()).borderSpacing).toBe('4px');
        expect(table().style.color).toBe('');
    });

    it('retains spacing through undo and redo', () => {
        pasteTable('mso-cellspacing:3.3pt');
        undo(editor);
        expect(root.querySelector('table')).toBeNull();
        redo(editor);
        expect(table().style.borderSpacing).toBe('4.4px');
    });

    it('retains spacing through row insertion and clean export', () => {
        pasteTable('border-spacing:6px 8px', '');
        editor.setDOMSelection({
            type: 'table',
            table: table(),
            firstRow: 0,
            lastRow: 0,
            firstColumn: 0,
            lastColumn: 1,
        });
        editTable(editor, 'insertBelow');
        expect(table().rows.length).toBe(3);
        expect(exportTable().style.borderSpacing).toBe('6px 8px');
        expect(getComputedStyle(table()).borderCollapse).toBe('separate');
    });

    it('preserves table geometry when clearing the whole table', () => {
        pasteTable('border-spacing:6px 8px', '');
        editor.setDOMSelection({
            type: 'table',
            table: table(),
            firstRow: 0,
            lastRow: 1,
            firstColumn: 0,
            lastColumn: 1,
        });
        clearFormat(editor);
        expect(exportTable().style.borderSpacing).toBe('6px 8px');
        expect(getComputedStyle(table()).borderCollapse).toBe('separate');
    });

    it('keeps gaps and widths stable through repeated merged-cell layout roundtrips', () => {
        paste(editor, wordTableSpacingClipboard);
        editor.setDOMSelection({
            type: 'table',
            table: table(),
            firstRow: 0,
            lastRow: 0,
            firstColumn: 0,
            lastColumn: 1,
        });
        editTable(editor, 'mergeCells');
        expect(table().rows[0].cells[0].colSpan).toBe(2);
        const width = table().getBoundingClientRect().width;
        const cellsBefore = table().rows[1].cells;
        const gap =
            cellsBefore[1].getBoundingClientRect().left -
            cellsBefore[0].getBoundingClientRect().right;

        for (let i = 0; i < 3; i++) {
            const model = domToContentModel(
                root,
                createDomToModelContext({ recalculateTableSize: true })
            );
            contentModelToDom(document, root, model, createModelToDomContext());
            expect(table().style.borderSpacing).toBe('4.4px');
            expect(table().getBoundingClientRect().width).toBeCloseTo(width, 0);
            const cells = table().rows[1].cells;
            expect(
                cells[1].getBoundingClientRect().left - cells[0].getBoundingClientRect().right
            ).toBeCloseTo(gap, 1);
        }
    });

    it('honors standard CSS sanitizer policies on non-Word input', () => {
        configure({ 'border-spacing': () => '10px 12px' });
        pasteTable('border-spacing:6px 8px', '', false);
        expect(getComputedStyle(table()).borderSpacing).toBe('10px 12px');
    });

    it('does not resurrect MSO spacing when the destination rejects its translation', () => {
        configure({ 'border-spacing': false });
        pasteTable('mso-cellspacing:3.3pt');
        expect(getComputedStyle(table()).borderSpacing).toBe('4px');
    });

    it('honors sanitizer rejection of all supplied spacing representations', () => {
        configure({ 'mso-cellspacing': false, 'border-spacing': false }, { cellspacing: false });
        pasteTable('mso-cellspacing:3.3pt;border-spacing:7px');
        expect(table().style.borderSpacing).toBe('');
        expect(table().hasAttribute('cellspacing')).toBeFalse();
    });
});
