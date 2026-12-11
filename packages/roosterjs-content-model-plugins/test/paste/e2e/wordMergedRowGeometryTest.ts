import {
    cloneModel,
    contentModelToDom,
    createDomToModelContext,
    createModelToDomContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { setTableCellSize, toggleBold } from 'roosterjs-content-model-api';
import { wordMergedRowGeometryClipboard } from './htmlTemplates/wordMergedRowGeometryClipboard';
import {
    onDraggingHorizontal,
    onDragStart as startCellResize,
} from '../../../lib/tableEdit/editors/features/CellResizer';
import {
    onDragging as dragTable,
    onDragStart as startTableResize,
} from '../../../lib/tableEdit/editors/features/TableResizer';
import type { ContentModelTable, IEditor, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Merged table row geometry', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('merged-row-geometry');
        root = document.getElementById('merged-row-geometry') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function html(first = 'height="16" style="height:12pt"', second = 'style="height:36pt"') {
        return (
            '<table style="border-collapse:collapse;width:120pt" cellspacing="0" cellpadding="0">' +
            `<tr ${first}><td rowspan="2" style="height:12pt;padding:0;border:1px solid">` +
            '<p style="font:6pt/6pt Arial;margin:0">Row</p></td></tr>' +
            `<tr ${second}></tr></table>`
        );
    }

    function pasteTable(source = html()) {
        paste(editor, {
            ...wordMergedRowGeometryClipboard,
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document"></head>' +
                '<body><!--StartFragment--><p>Start guard</p>' +
                source +
                '<p>End guard</p><!--EndFragment--></body></html>',
        });
        return root.querySelector('table')!;
    }

    function checkRows(expected: string[]) {
        const model = editor.getContentModelCopy('clean');
        const table = model.blocks.find(block => block.blockType == 'Table') as ContentModelTable;
        const exported = document.createElement('div');
        contentModelToDom(document, exported, cloneModel(model), createModelToDomContext());
        expect(Array.from(root.querySelectorAll('tr')).map(row => row.style.height)).toEqual(
            expected
        );
        expect(Array.from(exported.querySelectorAll('tr')).map(row => row.style.height)).toEqual(
            expected
        );
        expected.forEach((height, index) => {
            expect(table.rows[index].format).toEqual(
                height ? jasmine.objectContaining({ height }) : {}
            );
        });
        return table;
    }

    [
        ['height="16" style="height:12pt"', '12pt'],
        ['style="height:16px"', '16px'],
        ['height="16"', '16px'],
        ['height="90" style="height:auto"', 'auto'],
        ['style="height:25%"', '25%'],
        ['', ''],
    ].forEach(([attributes, expected]) => {
        it('roundtrips authored row height ' + attributes, () => {
            pasteTable(html(attributes));
            checkRows([expected, '36pt']);
        });
    });

    it('matches the source-shaped point, pixel and unmerged controls', () => {
        paste(editor, { ...wordMergedRowGeometryClipboard });
        const tables = Array.from(root.querySelectorAll('table'));
        expect(tables.length).toBe(3);
        expect(tables.map(table => table.getBoundingClientRect().height)).toEqual([65, 65, 67]);
        expect(Array.from(tables[0].rows).map(row => row.getBoundingClientRect().height)).toEqual([
            16,
            48,
        ]);
        expect(tables[0].rows[0].cells[0].rowSpan).toBe(2);
    });

    ['collapse', 'separate'].forEach(collapse => {
        it('measures internal row boundaries with ' + collapse + ' borders and zoom', () => {
            root.innerHTML = html().replace(
                'border-collapse:collapse',
                'border-collapse:' + collapse
            );
            const element = root.querySelector('table')!;
            element.style.borderSpacing = '3px 7px';
            root.style.setProperty('zoom', '2');
            const model = domToContentModel(
                root,
                createDomToModelContext({ recalculateTableSize: true, zoomScale: 2 })
            );
            const table = model.blocks[0] as ContentModelTable;
            expect(table.rows.map(row => row.height)).toEqual(
                Array.from(element.rows).map(row => row.getBoundingClientRect().height / 2)
            );
            expect(table.rows[0].height).toBeGreaterThan(0);
            expect(table.rows[1].height).toBeGreaterThan(table.rows[0].height);
        });
    });

    it('keeps content-driven rows free of authored heights during measurement and cloning', () => {
        root.innerHTML = html('', '').replace('height:12pt;', '');
        const model = domToContentModel(
            root,
            createDomToModelContext({ recalculateTableSize: true })
        );
        const exported = document.createElement('div');
        contentModelToDom(document, exported, cloneModel(model), createModelToDomContext());
        expect(Array.from(exported.querySelectorAll('tr')).map(row => row.style.height)).toEqual([
            '',
            '',
        ]);
    });

    it('preserves rows through undo, redo, formatting and clean clone', () => {
        pasteTable();
        undo(editor);
        expect(root.querySelector('table')).toBeNull();
        redo(editor);
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBold(editor);
        checkRows(['12pt', '36pt']);
    });

    it('resizes explicit row boundaries instead of retaining old minimums', () => {
        const table = pasteTable();
        editor.setDOMSelection({
            type: 'table',
            table,
            firstRow: 0,
            lastRow: 1,
            firstColumn: 0,
            lastColumn: 0,
        });
        setTableCellSize(editor, 30);
        checkRows(['30px', '30px']);
        expect(root.querySelector('table')!.getBoundingClientRect().height).toBe(61);
    });

    ['collapse', 'separate'].forEach(collapse => {
        it('keeps a spanning cell minimum during width-only resize with ' + collapse, () => {
            const table = pasteTable(
                html()
                    .replace(
                        'border-collapse:collapse',
                        'border-collapse:' + collapse + ';border-spacing:3px 7px'
                    )
                    .replace('rowspan="2" style="height:12pt', 'rowspan="2" style="height:120px')
            );
            const height = table.getBoundingClientRect().height;
            editor.setDOMSelection({
                type: 'table',
                table,
                firstRow: 0,
                lastRow: 1,
                firstColumn: 0,
                lastColumn: 0,
            });
            setTableCellSize(editor, undefined, 200);
            expect(root.querySelector('table')!.getBoundingClientRect().height).toBe(height);
            checkRows(['12pt', '36pt']);
        });
    });

    it('drags the bottom boundary of a spanning cell, not its originating row', () => {
        const table = pasteTable();
        const context = {
            editor,
            td: table.rows[0].cells[0],
            table,
            isRTL: false,
            zoomScale: 1,
            originalWidth: 0,
            onStart: () => {},
        };
        const event = new MouseEvent('mousemove');
        const initial = startCellResize(context, event);
        expect(initial.anchorRow).toBe(1);
        expect(initial.anchorRowHeight).toBe(48);
        onDraggingHorizontal(context, event, initial, 0, -18);
        expect(Array.from(table.rows).map(row => row.getBoundingClientRect().height)).toEqual([
            16,
            30,
        ]);
        expect(table.getBoundingClientRect().height).toBe(47);
    });

    it('drags a table including the row without an originating cell', () => {
        const table = pasteTable();
        const context = {
            editor,
            table,
            isRTL: false,
            zoomScale: 1,
            onStart: () => {},
            onEnd: (): false => false,
            div: document.createElement('div'),
        };
        const event = new MouseEvent('mousemove');
        const initial = startTableResize(context, event);
        dragTable(context, event, initial, 0, 65);
        expect(Array.from(table.rows).map(row => row.getBoundingClientRect().height)).toEqual([
            32,
            96,
        ]);
        expect(table.getBoundingClientRect().height).toBe(129);
    });

    it('preserves rowspan and colspan geometry with separated border spacing through paste', () => {
        const source = html()
            .replace('border-collapse:collapse', 'border-collapse:separate;border-spacing:3px 7px')
            .replace('rowspan="2"', 'rowspan="2" colspan="2"');
        const reference = document.createElement('div');
        reference.innerHTML = source;
        root.parentNode!.appendChild(reference);
        try {
            const pasted = pasteTable(source);
            expect(pasted.getBoundingClientRect().height).toBe(
                reference.querySelector('table')!.getBoundingClientRect().height
            );
            expect(pasted.rows[0].cells[0].rowSpan).toBe(2);
            expect(pasted.rows[0].cells[0].colSpan).toBe(2);
            checkRows(['12pt', '36pt']);
        } finally {
            reference.remove();
        }
    });

    function configure(
        styles: Record<string, ValueSanitizer>,
        attributes: Record<string, ValueSanitizer> = {}
    ) {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
    }

    it('honors source attribute rejection without rejecting higher-priority CSS', () => {
        configure({}, { height: false });
        pasteTable(html('height="16"', 'height="48" style="height:36pt"'));
        checkRows(['', '36pt']);
    });

    it('applies source attribute replacement before destination CSS replacement', () => {
        configure(
            { height: (value, tag) => (tag == 'tr' ? '24px' : value) },
            { height: () => '20' }
        );
        pasteTable(html('height="16"', 'height="48"'));
        checkRows(['24px', '24px']);
    });

    it('does not resurrect legacy row heights after destination rejection', () => {
        configure({ height: false });
        pasteTable(html('height="16" style="height:12pt"', 'height="48"'));
        checkRows(['', '']);
    });

    it('rejects invalid destination output and does not manufacture absent row heights', () => {
        configure({ height: () => '20px;color:red' });
        pasteTable(html('height="16"', ''));
        checkRows(['', '']);
        expect(root.querySelector('tr')!.style.color).toBe('');
    });
});
