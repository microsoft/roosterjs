import { applySegmentFormat, clearFormat } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordWritingModeClipboard } from './htmlTemplates/wordWritingModeClipboard';
import type {
    DomToModelOption,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Supplied writing mode', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('writing-mode');
        root = document.getElementById('writing-mode') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(body: string, word = true, head = '') {
        paste(editor, {
            ...wordWritingModeClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body><!--StartFragment--><p>Start guard</p>' +
                body +
                '<p>End guard</p><!--EndFragment--></body></html>',
        });
    }

    function cells(style = 'writing-mode:vertical-rl') {
        return (
            '<table><tr><td style="' +
            style +
            '"><p>Target</p></td><td><p>Horizontal</p></td></tr></table>'
        );
    }

    function modes() {
        return Array.from(root.querySelectorAll('td')).map(e => getComputedStyle(e).writingMode);
    }

    function configure(
        styles: Record<string, ValueSanitizer> = {},
        attributes: Record<string, ValueSanitizer> = {},
        later?: (event: PluginEvent) => void,
        defaultDomToModelOptions?: DomToModelOption
    ) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            defaultDomToModelOptions,
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Writing mode policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    function select() {
        const range = document.createRange();
        range.selectNodeContents(root.querySelector('td p')!);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    it('preserves the three supplied native modes and both horizontal controls', () => {
        paste(editor, wordWritingModeClipboard);
        expect(modes()).toEqual([
            'vertical-rl',
            'sideways-lr',
            'vertical-lr',
            'vertical-rl',
            'horizontal-tb',
            'horizontal-tb',
        ]);
        Array.from(root.querySelectorAll('td')).forEach(cell => {
            expect(cell.textContent).toBe('漢字ABCD編集');
            expect(getComputedStyle(cell.querySelector('p')!).fontSize).toBe('16px');
            expect(getComputedStyle(cell.querySelector('p')!).lineHeight).toBe('24px');
        });
        expect(root.querySelectorAll('td')[5].style.writingMode).toBe('');
    });

    it('stores the cell mode in the typed model and clones without cached DOM', () => {
        run(cells());
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const table = model.blocks.find(b => b.blockType == 'Table');
        expect(table?.blockType).toBe('Table');
        if (table?.blockType == 'Table') {
            expect(table.rows[0].cells[0].format.writingMode).toBe('vertical-rl');
            expect(table.rows[0].cells[1].format.writingMode).toBeUndefined();
        }
        const output = document.createElement('div');
        contentModelToDom(document, output, model, createModelToDomContext());
        expect(output.querySelector('td')!.style.writingMode).toBe('vertical-rl');
        expect(output.querySelector('table')!.style.writingMode).toBe('');
    });

    it('exports and freshly repastes standard modes without Word metadata', () => {
        paste(editor, wordWritingModeClipboard);
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(output.innerHTML).not.toContain('mso-');
        configure();
        run(output.innerHTML, false);
        expect(modes().slice(0, 3)).toEqual(['vertical-rl', 'sideways-lr', 'vertical-lr']);
    });

    it('keeps mixed adjacent cells independent and never rotates their table', () => {
        run(cells());
        expect(modes()).toEqual(['vertical-rl', 'horizontal-tb']);
        expect(getComputedStyle(root.querySelector('table')!).writingMode).toBe('horizontal-tb');
        expect(root.querySelector('td')!.textContent).toBe('Target');
    });

    it('preserves modern stylesheet values through the existing cascade', () => {
        run(
            '<table><tr><td class="flow">Target</td></tr></table>',
            true,
            '<style>td.flow{writing-mode:vertical-lr}</style>'
        );
        expect(modes()).toEqual(['vertical-lr']);
    });

    it('gives canonical CSS precedence over conflicting legacy hints', () => {
        run(cells('layout-flow:vertical-ideographic;mso-rotate:90;writing-mode:horizontal-tb'));
        expect(modes()).toEqual(['horizontal-tb', 'horizontal-tb']);
        expect(root.querySelector('td')!.style.writingMode).toBe('horizontal-tb');
    });

    it('does not guess absent or invalid modern declarations from legacy hints', () => {
        run(cells('layout-flow:vertical-ideographic;mso-rotate:90;writing-mode:invalid'));
        expect(modes()).toEqual(['horizontal-tb', 'horizontal-tb']);
        expect(root.querySelector('td')!.style.writingMode).toBe('');
    });

    it('inherits container flow but preserves explicit horizontal and initial resets', () => {
        run(
            '<div style="writing-mode:vertical-rl"><p>Inherited</p>' +
                '<p style="writing-mode:horizontal-tb">Reset</p>' +
                '<p style="writing-mode:initial">Initial</p>' +
                '<p style="writing-mode:unset">Unset</p></div>'
        );
        const paragraphs = Array.from(root.querySelectorAll('p')).filter(p =>
            ['Inherited', 'Reset', 'Initial', 'Unset'].includes(p.textContent!)
        );
        expect(paragraphs.map(p => getComputedStyle(p).writingMode)).toEqual([
            'vertical-rl',
            'horizontal-tb',
            'horizontal-tb',
            'vertical-rl',
        ]);
    });

    it('retains a single inline scope around differently formatted descendants', () => {
        run(
            '<p>Before <span style="display:inline-block;writing-mode:vertical-rl">One<b>Two</b></span> After</p>',
            false
        );
        const scope = root.querySelector<HTMLElement>('[style*="writing-mode"]')!;
        expect(scope).not.toBeNull();
        expect(scope?.tagName).toBe('SPAN');
        expect(scope?.textContent).toBe('OneTwo');
        expect(scope?.style.display).toBe('inline-block');
        expect(scope?.querySelector('b')).not.toBeNull();
        const paragraph = scope?.closest('p');
        expect(paragraph?.textContent?.replace(/\u00a0/g, ' ')).toBe('Before OneTwo After');
        expect(paragraph?.style.writingMode).toBe('');
    });

    it('rejects source and inherited modes under canonical property policy', () => {
        configure({ 'writing-mode': false });
        run('<div style="writing-mode:vertical-rl">' + cells() + '</div>');
        expect(modes()).toEqual(['horizontal-tb', 'horizontal-tb']);
        expect(root.innerHTML).not.toContain('writing-mode');
    });

    it('rejects source style attributes and stylesheet styles without fallback leakage', () => {
        configure({}, { style: false });
        run(cells());
        expect(modes()).toEqual(['horizontal-tb', 'horizontal-tb']);
        expect(root.innerHTML).not.toContain('writing-mode');
    });

    it('transforms canonical property values without changing stored characters', () => {
        configure({ 'writing-mode': () => 'vertical-lr' });
        run(cells());
        expect(modes()[0]).toBe('vertical-lr');
        expect(root.querySelector('td')!.textContent).toBe('Target');
    });

    it('transforms the source style attribute before parsing', () => {
        configure({}, { style: value => value.replace(/vertical-rl/g, 'sideways-lr') });
        run(cells());
        expect(modes()[0]).toBe('sideways-lr');
    });

    it('does not apply invalid canonical sanitizer replacements', () => {
        configure({ 'writing-mode': () => 'vertical-rl;color:red' });
        run(cells());
        expect(modes()).toEqual(['horizontal-tb', 'horizontal-tb']);
        expect(root.innerHTML).not.toContain('writing-mode');
    });

    it('honors inherited-value rejection on the emitted cell carrier', () => {
        configure({ 'writing-mode': (value, tag) => (tag == 'td' ? null : value) });
        run('<div style="writing-mode:vertical-rl">' + cells() + '</div>');
        expect(root.querySelector('td')!.style.writingMode).toBe('');
    });

    it('honors default parser disablement', () => {
        configure({}, {}, undefined, { formatParserOverride: { writingMode: null } });
        run(cells());
        expect(modes()).toEqual(['horizontal-tb', 'horizontal-tb']);
    });

    it('honors a late parser replacement on normal paste', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.writingMode = format => {
                    format.writingMode = 'sideways-lr';
                };
            }
        });
        run(cells());
        expect(modes()[0]).toBe('sideways-lr');
    });

    it('honors a default parser replacement followed by canonical policy', () => {
        configure(
            { 'writing-mode': value => (value == 'sideways-lr' ? 'vertical-lr' : value) },
            {},
            undefined,
            {
                formatParserOverride: {
                    writingMode: format => {
                        format.writingMode = 'sideways-lr';
                    },
                },
            }
        );
        run(cells());
        expect(modes()[0]).toBe('vertical-lr');
    });

    it('preserves cell flow across partial segment format transfer and clear', () => {
        run(cells());
        select();
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(modes()).toEqual(['vertical-rl', 'horizontal-tb']);
        expect(getComputedStyle(root.querySelector('td span')!).color).toBe('rgb(0, 0, 255)');
        clearFormat(editor);
        expect(modes()).toEqual(['vertical-rl', 'horizontal-tb']);
        expect(root.querySelector('td')!.textContent).toBe('Target');
    });

    it('roundtrips undo and redo of normal paste without changing text order', () => {
        run(cells());
        expect(modes()).toEqual(['vertical-rl', 'horizontal-tb']);
        undo(editor);
        expect(root.querySelector('table')).toBeNull();
        redo(editor);
        expect(modes()).toEqual(['vertical-rl', 'horizontal-tb']);
        expect(root.querySelector('tr')!.textContent).toBe('TargetHorizontal');
    });
});
