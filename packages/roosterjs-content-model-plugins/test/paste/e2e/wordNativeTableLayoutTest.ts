import { clearFormat, editTable, toggleBold } from 'roosterjs-content-model-api';
import {
    cloneModelForPaste,
    contentModelToDom,
    createDomToModelContext,
    createModelToDomContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordNativeTableLayoutClipboard } from './htmlTemplates/wordNativeTableLayoutClipboard';
import type {
    ContentModelDocument,
    DomToModelOptionForSanitizing,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word native table layout', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-native-table-layout');
        root = document.getElementById('word-native-table-layout') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function table() {
        return root.querySelector('table')!;
    }

    function pasteTable(style: string, word = true, head = '', attributes = '') {
        paste(editor, {
            ...wordNativeTableLayoutClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body><!--StartFragment--><table ' +
                attributes +
                ' style="width:240px;' +
                style +
                '"><tr><td style="width:120px;padding:0">One</td>' +
                '<td style="width:120px;padding:0">LongUnbrokenReferenceIdentifier</td>' +
                '</tr></table><p>End guard</p><!--EndFragment--></body></html>',
        });
    }

    function exportTable(model: ContentModelDocument = editor.getContentModelCopy('clean')) {
        const container = document.createElement('div');
        contentModelToDom(document, container, model, createModelToDomContext());
        return container.querySelector('table')!;
    }

    function configure(
        styleSanitizers: Record<string, ValueSanitizer>,
        attributeSanitizers: Record<string, ValueSanitizer> = {},
        later?: (event: PluginEvent) => void
    ) {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers,
                    attributeSanitizers,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Live table policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    ['fixed', 'auto'].forEach(value => {
        it('retains native ' + value + ' in the model and clean HTML', () => {
            pasteTable('mso-table-layout-alt:' + value);
            expect(table().style.tableLayout).toBe(value);
            expect(exportTable().style.tableLayout).toBe(value);
        });
    });

    it('projects native fixed before measuring TD geometry', () => {
        paste(editor, wordNativeTableLayoutClipboard);
        const tables = Array.from(root.querySelectorAll('table'));
        const widths = tables.map(t => t.getBoundingClientRect().width);
        const cells = tables.map(t =>
            Array.from(t.rows[0].cells).map(cell => cell.getBoundingClientRect().width)
        );
        expect(widths).toEqual([555, 520, 555, 555]);
        expect(cells[0]).toEqual(cells[2]);
        expect(cells[0]).toEqual([277, 277]);
        expect(cells[1][0]).toBeLessThan(cells[1][1]);
    });

    it('measures the projected native policy rather than freezing auto-layout widths', () => {
        let options: DomToModelOptionForSanitizing | undefined;
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                options = event.domToModelOption;
            }
        });
        paste(editor, wordNativeTableLayoutClipboard);
        const source = document.createElement('div');
        source.innerHTML = wordNativeTableLayoutClipboard.rawHtml!;
        document.body.appendChild(source);
        try {
            const model = domToContentModel(
                source,
                createDomToModelContext({ recalculateTableSize: true }, options)
            );
            const tables = model.blocks.filter(block => block.blockType == 'Table');
            expect(tables.length).toBe(4);
            tables.forEach((table, index) => {
                if (table.blockType == 'Table') {
                    expect(table.widths).toEqual(index == 1 ? [97.34375, 421.65625] : [277, 277]);
                }
            });
        } finally {
            source.remove();
        }
    });

    [
        ['table-layout:auto;mso-table-layout-alt:fixed', 'auto'],
        ['table-layout:fixed;mso-table-layout-alt:auto', 'fixed'],
        ['table-layout:initial;mso-table-layout-alt:fixed', 'initial'],
        ['table-layout:unset;mso-table-layout-alt:fixed', 'unset'],
        ['table-layout:revert;mso-table-layout-alt:fixed', 'revert'],
        ['table-layout:inherit;mso-table-layout-alt:fixed', ''],
        ['table-layout:garbage;mso-table-layout-alt:fixed', 'fixed'],
        ['mso-table-layout-alt:FiXeD', 'fixed'],
    ].forEach(([style, expected]) => {
        it('honors standard CSS authority for ' + style, () => {
            pasteTable(style);
            expect(exportTable().style.tableLayout).toBe(expected);
        });
    });

    it('honors inlined stylesheet policy ahead of native metadata', () => {
        pasteTable(
            'mso-table-layout-alt:fixed',
            true,
            '<style>.layout{table-layout:auto}</style>',
            'class="layout"'
        );
        expect(exportTable().style.tableLayout).toBe('auto');
    });

    it('does not replace an explicit all-property reset with native layout', () => {
        pasteTable('all:initial;mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('initial');
    });

    it('honors important standard declarations and ignores invalid later declarations', () => {
        pasteTable(
            'table-layout:auto!important;table-layout:fixed;table-layout:garbage;mso-table-layout-alt:fixed'
        );
        expect(exportTable().style.tableLayout).toBe('auto');
    });

    ['garbage', 'fixed auto', 'inherit', '10px', 'url(https://example.invalid/x)'].forEach(
        value => {
            it('ignores invalid native value ' + value, () => {
                pasteTable('mso-table-layout-alt:' + value);
                expect(exportTable().style.tableLayout).toBe('');
            });
        }
    );

    it('does not interpret native metadata without Word source identity', () => {
        pasteTable('mso-table-layout-alt:fixed', false);
        expect(exportTable().style.tableLayout).toBe('');
    });

    it('keeps ordinary standard CSS behavior without Word identity', () => {
        pasteTable('table-layout:fixed', false);
        expect(exportTable().style.tableLayout).toBe('fixed');
    });

    it('honors source metadata rejection', () => {
        configure({ 'mso-table-layout-alt': false });
        pasteTable('mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('');
    });

    it('honors source metadata transformation', () => {
        configure({ 'mso-table-layout-alt': () => 'auto' });
        pasteTable('mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('auto');
    });

    it('rejects invalid source transformation output', () => {
        configure({ 'mso-table-layout-alt': () => 'fixed;color:red' });
        pasteTable('mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('');
    });

    it('does not revive a standard value rejected by a callback', () => {
        configure({ 'table-layout': () => null });
        pasteTable('table-layout:fixed;mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('');
    });

    it('honors destination rejection without restoring native fallback', () => {
        configure({ 'table-layout': false });
        pasteTable('table-layout:fixed;mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('');
    });

    it('honors destination rejection for native-only input', () => {
        configure({ 'table-layout': false });
        pasteTable('mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('');
    });

    it('honors destination transformation for native input before measurement', () => {
        configure({ 'table-layout': () => 'auto' });
        pasteTable('mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('auto');
        expect(table().rows[0].cells[0].getBoundingClientRect().width).toBeLessThan(
            table().rows[0].cells[1].getBoundingClientRect().width
        );
    });

    it('honors standard transformations rather than falling back to native metadata', () => {
        configure({ 'table-layout': () => 'auto' });
        pasteTable('table-layout:fixed;mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('auto');
    });

    it('ignores invalid sanitizer output without CSS injection or native restoration', () => {
        configure({ 'table-layout': () => 'fixed;color:red' });
        pasteTable('table-layout:auto;mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('');
        expect(table().style.color).not.toBe('red');
    });

    it('honors live policies assigned by later beforePaste listeners', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['table-layout'] = () => 'auto';
            }
        });
        pasteTable('mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('auto');
    });

    it('honors rejection of the containing style attribute', () => {
        configure({}, { style: false });
        pasteTable('table-layout:fixed;mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('');
    });

    it('honors style attribute transformation before translating metadata', () => {
        configure(
            {},
            {
                style: value =>
                    value.replace('mso-table-layout-alt:fixed', 'mso-table-layout-alt:auto'),
            }
        );
        pasteTable('mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('auto');
    });

    it('does not restore standard layout removed by a style attribute transform', () => {
        configure({}, { style: value => value.replace('table-layout:fixed;', '') });
        pasteTable('table-layout:fixed;mso-table-layout-alt:fixed');
        expect(exportTable().style.tableLayout).toBe('');
    });

    it('preserves raw MSO spacing when projecting native layout', () => {
        pasteTable('mso-table-layout-alt:fixed;mso-cellspacing:3.3pt');
        expect(exportTable().style.tableLayout).toBe('fixed');
        expect(exportTable().style.borderSpacing).toBe('4.4px');
    });

    it('preserves raw MSO spacing when transforming standard layout', () => {
        configure({ 'table-layout': () => 'auto' });
        pasteTable('table-layout:fixed;mso-table-layout-alt:fixed;mso-cellspacing:3.3pt');
        expect(exportTable().style.tableLayout).toBe('auto');
        expect(exportTable().style.borderSpacing).toBe('4.4px');
    });

    it('preserves raw quoted MSO declarations while changing standard layout', () => {
        let rawStyle = '';
        configure({ 'table-layout': () => 'auto' }, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.additionalFormatParsers.table = [
                    ...(event.domToModelOption.additionalFormatParsers.table || []),
                    (_format, element) => {
                        rawStyle = element.getAttribute('style') || '';
                    },
                ];
            }
        });
        pasteTable(
            "table-layout:fixed;mso-table-layout-alt:fixed;mso-table-title:'First;Second';mso-cellspacing:3.3pt"
        );
        expect(rawStyle).toContain("mso-table-title:'First;Second'");
        expect(rawStyle).toContain('mso-table-layout-alt:fixed');
        expect(rawStyle).toContain('mso-cellspacing:3.3pt');
        expect(exportTable().style.tableLayout).toBe('auto');
    });

    it('projects nested tables before measuring their outer rows and transforms each once', () => {
        let options: DomToModelOptionForSanitizing | undefined;
        const transform = jasmine.createSpy('transform').and.callFake((value: string) => value);
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['table-layout'] = transform;
                options = event.domToModelOption;
            }
        });
        pasteTable('');
        const source = document.createElement('div');
        source.innerHTML =
            '<table style="width:260px;table-layout:fixed"><tr><td>' +
            '<table style="width:240px;mso-table-layout-alt:fixed"><tr>' +
            '<td style="width:120px">LongUnbrokenReference</td>' +
            '<td style="width:120px;word-break:break-all">LongUnbrokenReferenceIdentifier</td>' +
            '</tr></table></td></tr></table>';
        document.body.appendChild(source);
        const reference = source.cloneNode(true) as HTMLDivElement;
        const referenceOuter = reference.querySelector('table')!;
        referenceOuter.querySelector('table')!.style.tableLayout = 'fixed';
        document.body.appendChild(reference);
        try {
            const outer = source.querySelector('table')!;
            const inner = outer.querySelector('table')!;
            const expectedHeight = referenceOuter.rows[0].getBoundingClientRect().height;

            expect(outer.rows[0].getBoundingClientRect().height).not.toBe(expectedHeight);

            const model = domToContentModel(
                source,
                createDomToModelContext({ recalculateTableSize: true }, options)
            );
            expect(inner.style.tableLayout).toBe('fixed');
            expect(transform).toHaveBeenCalledTimes(2);
            const table = model.blocks[0];
            if (table.blockType == 'Table') {
                expect(table.rows[0].height).toBe(expectedHeight);
                expect(outer.rows[0].getBoundingClientRect().height).toBe(expectedHeight);
                const nested = table.rows[0].cells[0].blocks.find(b => b.blockType == 'Table');
                expect(nested?.blockType).toBe('Table');
                if (nested?.blockType == 'Table') {
                    expect(nested.format.tableLayout).toBe('fixed');
                    expect(nested.widths).toEqual(
                        Array.from(inner.rows[0].cells).map(c => c.getBoundingClientRect().width)
                    );
                }
            } else {
                fail('Missing measured outer table');
            }
        } finally {
            source.remove();
            reference.remove();
        }
    });

    it('retains fixed layout and measured widths through clone and HTML roundtrip', () => {
        paste(editor, wordNativeTableLayoutClipboard);
        const original = exportTable();
        const cloned = exportTable(cloneModelForPaste(editor.getContentModelCopy('clean')));
        expect(cloned.style.tableLayout).toBe('fixed');
        const container = document.createElement('div');
        container.appendChild(cloned);
        const roundtrip = domToContentModel(container, createDomToModelContext());
        const result = exportTable(roundtrip);
        expect(result.style.tableLayout).toBe('fixed');
        expect(result.rows[0].cells[0].style.width).toBe(original.rows[0].cells[0].style.width);
    });

    it('retains layout through undo redo and formatting', () => {
        pasteTable('mso-table-layout-alt:fixed');
        undo(editor);
        expect(root.querySelector('table')).toBeNull();
        redo(editor);
        expect(table().style.tableLayout).toBe('fixed');
        editor.setDOMSelection({
            type: 'table',
            table: table(),
            firstRow: 0,
            lastRow: 0,
            firstColumn: 0,
            lastColumn: 1,
        });
        toggleBold(editor);
        expect(exportTable().style.tableLayout).toBe('fixed');
        clearFormat(editor);
        expect(exportTable().style.tableLayout).toBe('fixed');
    });

    it('retains layout through row editing', () => {
        pasteTable('mso-table-layout-alt:fixed');
        editor.setDOMSelection({
            type: 'table',
            table: table(),
            firstRow: 0,
            lastRow: 0,
            firstColumn: 0,
            lastColumn: 1,
        });
        editTable(editor, 'insertBelow');
        expect(table().rows.length).toBe(2);
        expect(exportTable().style.tableLayout).toBe('fixed');
    });

    it('retains layout through exported HTML repaste and merge-format paste', () => {
        pasteTable('mso-table-layout-alt:fixed');
        const html = exportTable().outerHTML;
        editor.dispose();
        root.innerHTML = '<p><br></p>';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        paste(editor, { ...wordNativeTableLayoutClipboard, rawHtml: html }, 'mergeFormat');
        expect(table().style.tableLayout).toBe('fixed');
    });
});
