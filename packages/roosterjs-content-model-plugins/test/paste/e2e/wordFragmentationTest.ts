import {
    createModelFromHtml,
    Editor,
    exportContent,
    paste,
    undo,
    redo,
} from 'roosterjs-content-model-core';
import { clearFormat, editTable, toggleBold } from 'roosterjs-content-model-api';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordFragmentationClipboard } from './htmlTemplates/wordFragmentationClipboard';
import type {
    ContentModelParagraph,
    ContentModelBlockFormat,
    ContentModelTable,
    DomToModelOptionForSanitizing,
    FormatParser,
    FormatParsers,
    FormatAppliers,
    FormatApplier,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

type Fragmentation = {
    breakBefore?: 'auto' | 'page' | 'avoid';
    breakAfter?: 'auto' | 'page' | 'avoid';
    breakInside?: 'auto' | 'avoid';
};

describe('Supplied non-inherited fragmentation', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    let scroll: [number, number];

    beforeEach(() => {
        scroll = [window.scrollX, window.scrollY];
        editor = initEditor('fragmentation-probe');
        root = document.getElementById('fragmentation-probe') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
        window.scrollTo(...scroll);
    });

    function paragraph(text: string) {
        const element = Array.from(root.querySelectorAll('p,div')).find(
            element => element.textContent == text
        );
        if (!element) {
            throw new Error('Missing paragraph ' + text);
        }
        return element;
    }

    function run(body: string, word = false) {
        paste(editor, {
            ...wordFragmentationClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                '</head><body><!--StartFragment--><p>Start</p>' +
                body +
                '<p>End</p><!--EndFragment--></body></html>',
        });
    }

    function configure(styles: Record<string, ValueSanitizer>, attributes = {}) {
        editor.dispose();
        root.textContent = '';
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

    function select(text: string, start: number, end = start) {
        const walker = document.createTreeWalker(paragraph(text), NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        let offset = 0;
        let hasStart = false;
        let node: Node | null;
        while ((node = walker.nextNode())) {
            const length = node.textContent!.length;
            if (!hasStart && start <= offset + length) {
                range.setStart(node, start - offset);
                hasStart = true;
            }
            if (end <= offset + length) {
                range.setEnd(node, end - offset);
                editor.setDOMSelection({ type: 'range', range, isReverted: false });
                return;
            }
            offset += length;
        }
        throw new Error('Missing selected text ' + text);
    }

    function rowSelect(firstColumn = 0, lastColumn = 1) {
        const table = root.querySelector('table')!;
        editor.setDOMSelection({
            type: 'table',
            table,
            firstRow: 0,
            lastRow: 0,
            firstColumn,
            lastColumn,
        });
    }

    it('retains the qualified paragraph forced-before boundary', () => {
        paste(editor, { ...wordFragmentationClipboard });
        expect(getComputedStyle(paragraph('Forced')).breakBefore).toBe('page');
        expect(getComputedStyle(paragraph('Forced')).color).toBe('rgb(255, 0, 0)');
        expect(getComputedStyle(paragraph('Following')).breakBefore).toBe('auto');
    });

    it('retains the qualified paragraph keep-next boundary', () => {
        paste(editor, { ...wordFragmentationClipboard });
        expect(getComputedStyle(paragraph('Heading')).breakAfter).toBe('avoid');
        expect(getComputedStyle(paragraph('Following')).breakAfter).toBe('auto');
    });

    it('retains no-split on the actual TR without broadcasting into cells or paragraphs', () => {
        paste(editor, { ...wordFragmentationClipboard });
        const rows = root.querySelectorAll('tr');
        expect(getComputedStyle(rows[0]).breakInside).toBe('avoid');
        expect(getComputedStyle(rows[1]).breakInside).toBe('auto');
        expect(getComputedStyle(rows[0]).height).toBe('100px');
        rows[0].querySelectorAll('td,p').forEach(element => {
            expect(getComputedStyle(element).breakInside).toBe('auto');
        });
        expect(root.textContent!.match(/Row A/g)!.length).toBe(1);
        expect(root.textContent!.match(/Row B/g)!.length).toBe(1);
    });

    for (const word of [true, false]) {
        it('roundtrips cached and uncached owners through fresh generic paste: ' + word, () => {
            run(wordFragmentationClipboard.rawHtml, word);
            for (const includeCachedElement of [true, false]) {
                const output = document.createElement('div');
                contentModelToDom(
                    document,
                    output,
                    cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement }),
                    createModelToDomContext()
                );
                expect(output.querySelector('tr')!.style.breakInside).toBe('avoid');
                editor.dispose();
                root.textContent = '';
                editor = new Editor(root, { plugins: [new PastePlugin()] });
                run(output.innerHTML);
                expect(getComputedStyle(paragraph('Forced')).breakBefore).toBe('page');
                expect(getComputedStyle(paragraph('Heading')).breakAfter).toBe('avoid');
                expect(getComputedStyle(root.querySelector('tr')!).breakInside).toBe('avoid');
            }
        });
    }

    for (const style of [
        'page-break-before:always;break-before:auto',
        'break-before:page;page-break-before:auto',
        'break-before:auto!important;page-break-before:always',
        'page-break-before:auto!important;break-before:page',
    ]) {
        it('uses the CSSOM winner rather than a losing alias: ' + style, () => {
            const model = createModelFromHtml('<p style="' + style + '">Reset</p>');
            const format = (model.blocks[0] as ContentModelParagraph)
                .format as ContentModelBlockFormat & Fragmentation;
            expect(format.breakBefore).toBe('auto');
        });
    }

    it('does not inherit absent state or sample destination defaults', () => {
        root.style.breakBefore = 'page';
        run(
            '<div style="break-before:page"><p>Absent</p>' +
                '<p style="break-before:inherit">Immediate</p>' +
                '<div><p style="break-before:inherit">Gap</p></div></div>' +
                '<table style="break-inside:avoid"><tbody style="break-inside:avoid">' +
                '<tr><td><p>Row ordinary</p></td></tr></tbody></table>'
        );
        expect(getComputedStyle(paragraph('Absent')).breakBefore).toBe('auto');
        expect(getComputedStyle(paragraph('Immediate')).breakBefore).toBe('page');
        expect(getComputedStyle(paragraph('Gap')).breakBefore).toBe('auto');
        expect(getComputedStyle(root.querySelector('tr')!).breakInside).toBe('auto');
    });

    for (const keyword of ['initial', 'unset']) {
        it('retains explicit non-inherited ' + keyword + ' as auto', () => {
            const model = createModelFromHtml(
                '<p style="break-before:' +
                    keyword +
                    ';break-after:' +
                    keyword +
                    '">Reset</p><table><tr style="break-inside:' +
                    keyword +
                    '"><td>Row</td></tr></table>'
            );
            const format = (model.blocks[0] as ContentModelParagraph)
                .format as ContentModelBlockFormat & Fragmentation;
            expect(format.breakBefore).toBe('auto');
            expect(format.breakAfter).toBe('auto');
            const row = (model.blocks[1] as ContentModelTable).rows[0]
                .format as ContentModelBlockFormat & Fragmentation;
            expect(row.breakInside).toBe('auto');
        });
    }

    for (const property of ['page-break-before', 'break-before']) {
        it('enforces symmetric alias denial after CSSOM normalization: ' + property, () => {
            configure({ [property]: false });
            run('<p style="page-break-before:always;break-before:avoid">Denied</p>');
            expect(getComputedStyle(paragraph('Denied')).breakBefore).toBe('auto');
        });
    }

    it('uses the actual output owner once for non-idempotent transforms', () => {
        const calls: string[] = [];
        configure({
            'break-before': (value, tag) => {
                calls.push(tag + ':' + value);
                return value == 'page' ? 'avoid' : 'auto';
            },
        });
        run('<p style="break-before:page">Transformed</p>');
        expect(getComputedStyle(paragraph('Transformed')).breakBefore).toBe('auto');
        expect(calls).toEqual(['p:page', 'p:avoid']);
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(calls).toEqual(['p:page', 'p:avoid']);
    });

    it('honors source whole-style transformation before resolving the winner', () => {
        configure(
            {},
            {
                style: (value: string) =>
                    value.replace('break-before: page', 'break-before: avoid'),
            }
        );
        run('<p style="break-before:page;color:red">Transformed</p>');
        expect(getComputedStyle(paragraph('Transformed')).breakBefore).toBe('avoid');
    });

    it('does not resurrect denied ancestor state through explicit inherit', () => {
        configure({ 'break-before': (value, tag) => (tag == 'div' ? null : value) });
        run('<div style="break-before:page"><p style="break-before:inherit">Denied</p></div>');
        expect(getComputedStyle(paragraph('Denied')).breakBefore).toBe('auto');
    });

    for (const parser of [
        null,
        ((format: Fragmentation) => {
            format.breakBefore = 'avoid';
        }) as FormatParser<Fragmentation>,
    ]) {
        it('keeps canonical custom/null parser authoritative: ' + !!parser, () => {
            const overrides: Partial<FormatParsers> & {
                fragmentation: FormatParser<Fragmentation> | null;
            } = { fragmentation: parser };
            const options: Partial<DomToModelOptionForSanitizing> = {
                formatParserOverride: overrides,
            };
            const model = createModelFromHtml('<p style="break-before:page">Custom</p>', options);
            const format = (model.blocks[0] as ContentModelParagraph)
                .format as ContentModelBlockFormat & Fragmentation;
            expect(format.breakBefore).toBe(parser ? 'avoid' : undefined);
        });
    }

    it('preserves boundary state for character clear, editing, and undo but removes full-block formatting', () => {
        run('<p style="break-before:page;break-after:avoid">ABCDE</p>');
        select('ABCDE', 1, 3);
        clearFormat(editor);
        expect(getComputedStyle(paragraph('ABCDE')).breakBefore).toBe('page');
        expect(getComputedStyle(paragraph('ABCDE')).breakAfter).toBe('avoid');
        toggleBold(editor);
        undo(editor);
        redo(editor);
        expect(getComputedStyle(paragraph('ABCDE')).breakBefore).toBe('page');
        select('ABCDE', 0, 5);
        clearFormat(editor);
        expect(getComputedStyle(paragraph('ABCDE')).breakBefore).toBe('auto');
        expect(getComputedStyle(paragraph('ABCDE')).breakAfter).toBe('auto');
    });

    it('clears row state only for a complete row, retaining authored height', () => {
        paste(editor, { ...wordFragmentationClipboard });
        rowSelect(0, 0);
        clearFormat(editor);
        expect(getComputedStyle(root.querySelector('tr')!).breakInside).toBe('avoid');
        rowSelect();
        clearFormat(editor);
        expect(getComputedStyle(root.querySelector('tr')!).breakInside).toBe('auto');
        expect(root.querySelector('tr')!.style.height).toBe('100px');
        undo(editor);
        expect(getComputedStyle(root.querySelector('tr')!).breakInside).toBe('avoid');
    });

    for (const operation of [
        'insertBelow',
        'splitVertically',
        'splitHorizontally',
        'mergeCells',
        'deleteRow',
    ] as const) {
        it('keeps row ownership through actual table editing and undo: ' + operation, () => {
            paste(editor, { ...wordFragmentationClipboard });
            const before = root.querySelector('table')!.textContent;
            rowSelect();
            editTable(editor, operation);
            const rows = root.querySelectorAll('tr');
            if (operation == 'deleteRow') {
                expect(rows.length).toBe(1);
                expect(getComputedStyle(rows[0]).breakInside).toBe('auto');
            } else {
                expect(getComputedStyle(rows[0]).breakInside).toBe('avoid');
                if (operation == 'insertBelow' || operation == 'splitVertically') {
                    expect(getComputedStyle(rows[1]).breakInside).toBe('avoid');
                }
                expect(getComputedStyle(rows[rows.length - 1]).breakInside).toBe('auto');
            }
            undo(editor);
            expect(root.querySelector('table')!.textContent).toBe(before);
            expect(getComputedStyle(root.querySelector('tr')!).breakInside).toBe('avoid');
        });
    }

    for (const format of ['HTML', 'HTMLFast'] as const) {
        it('preserves owners through ' + format + ' export and fresh generic import', () => {
            paste(editor, { ...wordFragmentationClipboard });
            const html =
                format == 'HTML'
                    ? exportContent(editor, 'HTML')
                    : exportContent(editor, 'HTMLFast');
            editor.dispose();
            root.textContent = '';
            editor = new Editor(root, { plugins: [new PastePlugin()] });
            run(html);
            expect(getComputedStyle(paragraph('Forced')).breakBefore).toBe('page');
            expect(getComputedStyle(paragraph('Heading')).breakAfter).toBe('avoid');
            expect(getComputedStyle(root.querySelector('tr')!).breakInside).toBe('avoid');
        });
    }

    it('retains all-spanned row ownership without transferring it to another row', () => {
        run(
            '<table><tr><td rowspan="2">Spanned</td></tr>' +
                '<tr style="break-inside:avoid"></tr>' +
                '<tr><td>Other</td></tr></table>'
        );
        const rows = root.querySelectorAll('tr');
        expect(rows.length).toBe(3);
        expect(Array.from(rows).map(row => getComputedStyle(row).breakInside)).toEqual([
            'auto',
            'avoid',
            'auto',
        ]);
        expect(root.textContent!.match(/Spanned/g)!.length).toBe(1);
    });

    for (const applier of [
        null,
        ((format: Fragmentation, element: HTMLElement) => {
            if (format.breakBefore) {
                element.style.breakBefore = 'avoid';
            }
        }) as FormatApplier<Fragmentation>,
    ]) {
        it('never restores an alias behind custom/null canonical output: ' + !!applier, () => {
            paste(editor, { ...wordFragmentationClipboard });
            const overrides: Partial<FormatAppliers> & {
                fragmentation: FormatApplier<Fragmentation> | null;
            } = { fragmentation: applier };
            const output = document.createElement('div');
            contentModelToDom(
                document,
                output,
                cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
                createModelToDomContext(undefined, { formatApplierOverride: overrides })
            );
            const forced = Array.from(output.querySelectorAll('p')).find(
                node => node.textContent == 'Forced'
            )!;
            expect(forced.style.breakBefore).toBe(applier ? 'avoid' : '');
            expect(output.querySelector('tr')!.style.breakInside).toBe('');
        });
    }

    it('does not recreate rejected output from an accepted source declaration', () => {
        configure(
            {},
            {
                style: (value: string, tag: string) =>
                    tag == 'p' && value.indexOf('break-before: page') >= 0
                        ? value.replace('break-before: page;', '')
                        : value,
            }
        );
        run('<p style="page-break-before:always;color:red">Denied</p>');
        expect(getComputedStyle(paragraph('Denied')).breakBefore).toBe('auto');
        expect(getComputedStyle(paragraph('Denied')).color).toBe('rgb(255, 0, 0)');
    });

    it('checks a block span at its actual DIV output owner, not hypothetical tags', () => {
        const calls: string[] = [];
        configure({
            'break-before': (value, tag) => {
                calls.push(tag);
                return tag == 'div' ? null : value;
            },
        });
        run('<span style="display:block;break-before:page">Output denied</span>');
        expect(paragraph('Output denied').tagName).toBe('DIV');
        expect(getComputedStyle(paragraph('Output denied')).breakBefore).toBe('auto');
        expect(calls).toEqual(['span', 'div']);
    });

    it('resolves explicit inheritance from supplied BODY without broadcasting its boundary', () => {
        paste(editor, {
            ...wordFragmentationClipboard,
            rawHtml:
                '<html style="break-before:avoid"><body style="break-before:page">' +
                '<!--StartFragment--><p>Guard</p><p style="break-before:inherit">Inherited</p>' +
                '<p>Absent</p><!--EndFragment--></body></html>',
        });
        expect(getComputedStyle(paragraph('Inherited')).breakBefore).toBe('page');
        expect(getComputedStyle(paragraph('Absent')).breakBefore).toBe('auto');
    });

    [
        ['break-before', 'always'],
        ['page-break-before', 'page'],
    ].forEach(([property, invalid]) => {
        it('rejects invalid transformed alias vocabulary: ' + property, () => {
            configure({ [property]: () => invalid });
            run('<p style="page-break-before:always">Rejected</p>');
            expect(getComputedStyle(paragraph('Rejected')).breakBefore).toBe('auto');
        });
    });

    it('applies output policy after an implicit source block joins an existing P owner', () => {
        const calls: string[] = [];
        configure({
            'break-before': (value, tag) => {
                calls.push(tag);
                return tag == 'p' ? null : value;
            },
        });
        run('<p>Destination</p>');
        editor.focus();
        select('Destination', 0);
        paste(editor, {
            ...wordFragmentationClipboard,
            rawHtml: '<span style="display:block;break-before:page">Inserted</span>',
        });
        const owner = Array.from(root.querySelectorAll('p,div')).find(
            element => element.textContent == 'Inserted'
        )!;
        expect(owner.tagName).toBe('P');
        expect(getComputedStyle(owner).breakBefore).toBe('auto');
        expect(calls).toEqual(['span', 'p']);
    });

    it('uses the retained first heading owner for whole-style output policy', () => {
        configure({}, { style: (value: string, tag: string) => (tag == 'h2' ? '' : value) });
        run('<h2>Destination</h2>');
        editor.focus();
        const text = root.querySelector('h2')!.firstChild!.firstChild!;
        editor.setDOMSelection({ type: 'range', range: createRange(text), isReverted: false });
        paste(editor, {
            ...wordFragmentationClipboard,
            rawHtml: '<span style="display:block;break-before:page">Inserted</span>',
        });
        const owner = root.querySelector('h2')!;
        expect(owner.textContent).toBe('Inserted');
        expect(getComputedStyle(owner).breakBefore).toBe('auto');
    });
});

function createRange(node: Node) {
    const range = document.createRange();
    range.setStart(node, 0);
    range.collapse(true);
    return range;
}
