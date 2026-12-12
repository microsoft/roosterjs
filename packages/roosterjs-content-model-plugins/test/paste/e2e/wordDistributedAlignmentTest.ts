import { applySegmentFormat, clearFormat, setAlignment } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordDistributedAlignmentClipboard } from './htmlTemplates/wordDistributedAlignmentClipboard';
import type {
    DomToModelOption,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word distributed final-line alignment', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-distributed-alignment');
        root = document.getElementById('word-distributed-alignment') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(body: string, head = '', word = true) {
        paste(editor, {
            ...wordDistributedAlignmentClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body><!--StartFragment-->' +
                body +
                '<p>End guard</p><!--EndFragment--></body></html>',
        });
    }

    function paragraph(text: string): HTMLElement {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent == text) {
                return node.parentElement!.closest('p,div,li') as HTMLElement;
            }
        }
        throw new Error('Missing paragraph: ' + text);
    }

    function select(text: string) {
        const range = document.createRange();
        range.selectNodeContents(paragraph(text));
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    function last(text: string) {
        return getComputedStyle(paragraph(text)).textAlignLast;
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
                    getName: () => 'Distributed policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('projects native inline and class distribution and standard final-line alignment', () => {
        paste(editor, wordDistributedAlignmentClipboard);
        expect(
            Array.from(root.querySelectorAll('td p')).map(p => getComputedStyle(p).textAlignLast)
        ).toEqual(['justify', 'justify', 'justify', 'auto']);
        expect(
            Array.from(root.querySelectorAll('td p')).map(p => getComputedStyle(p).textAlign)
        ).toEqual(['justify', 'justify', 'justify', 'justify']);
        expect(root.textContent!.match(/漢字編集/g)!.length).toBe(4);
    });

    it('preserves explicit standard physical logical and reset values without Word metadata', () => {
        const values = ['auto', 'start', 'end', 'left', 'right', 'center', 'justify', 'initial'];
        run(
            values
                .map(
                    value => '<p dir="rtl" style="text-align-last:' + value + '">' + value + '</p>'
                )
                .join(''),
            '',
            false
        );
        expect(values.map(last)).toEqual([
            'auto',
            'start',
            'end',
            'left',
            'right',
            'center',
            'justify',
            'auto',
        ]);
        expect(paragraph('initial').style.textAlignLast).toBe('initial');
    });

    it('keeps explicit standard authority over the native fallback including auto', () => {
        run(
            '<p class="d" style="text-align-last:auto">Auto</p>' +
                '<p class="d" style="text-align-last:right">Right</p>' +
                '<p class="d" style="text-justify:inter-ideograph">Ordinary</p>',
            '<style>p.d{text-align:justify;text-justify:distribute-all-lines}</style>'
        );
        expect(['Auto', 'Right', 'Ordinary'].map(last)).toEqual(['auto', 'right', 'auto']);
    });

    it('uses shared stylesheet source order and local native declarations', () => {
        run(
            '<p class="d">Class</p><p class="d" style="text-justify:distribute-all-lines">Local</p>',
            '<style>p.d{text-align:justify;text-justify:distribute-all-lines}' +
                'p.d{text-justify:inter-ideograph}</style>'
        );
        expect(['Class', 'Local'].map(last)).toEqual(['auto', 'justify']);
    });

    it('inherits standard final-line formatting and preserves explicit descendant resets', () => {
        run(
            '<div style="text-align-last:justify"><p>Inherited</p>' +
                '<p style="text-align-last:auto">Reset</p></div>'
        );
        expect(['Inherited', 'Reset'].map(last)).toEqual(['justify', 'auto']);
    });

    it('clones exports and freshly repastes editable standard CSS without native metadata', () => {
        paste(editor, wordDistributedAlignmentClipboard);
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        configure();
        run(output.innerHTML, '', false);
        expect(
            Array.from(root.querySelectorAll('td p')).map(p => getComputedStyle(p).textAlignLast)
        ).toEqual(['justify', 'justify', 'justify', 'auto']);
    });

    it('retains the last line through segment-only painter operations and paste undo redo', () => {
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Target</p>');
        select('Target');
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(last('Target')).toBe('justify');
        undo(editor);
        expect(last('Target')).toBe('justify');
        redo(editor);
        expect(last('Target')).toBe('justify');
    });

    it('explicit alignment resets specialized state even when ordinary alignment is unchanged', () => {
        for (const alignment of ['left', 'center', 'right', 'justify'] as const) {
            configure();
            run('<p style="text-align:justify;text-align-last:justify">Target</p>');
            expect(last('Target')).toBe('justify');
            select('Target');
            setAlignment(editor, alignment);
            expect(last('Target')).toBe('auto');
            expect(getComputedStyle(paragraph('Target')).textAlign).toBe(alignment);
            undo(editor);
            expect(last('Target')).toBe('justify');
        }
    });

    it('clears full paragraph formatting without changing text', () => {
        run('<p style="text-align:justify;text-align-last:justify">Target</p>');
        expect(last('Target')).toBe('justify');
        select('Target');
        clearFormat(editor);
        expect(last('Target')).toBe('auto');
        expect(root.textContent).toContain('Target');
    });

    it('honors source property and style attribute rejection', () => {
        configure({ 'text-justify': false });
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Source</p>');
        expect(last('Source')).toBe('auto');
        configure({}, { style: false });
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Source</p>');
        expect(last('Source')).toBe('auto');
    });

    it('honors live target rejection and transformation and disabled alignment parsing', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['text-align-last'] = () => 'center';
            }
        });
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Target</p>');
        expect(last('Target')).toBe('center');
        configure({ 'text-align-last': false });
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Target</p>');
        expect(last('Target')).toBe('auto');
        configure({}, {}, undefined, { formatParserOverride: { textAlign: null } });
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Target</p>');
        expect(last('Target')).toBe('auto');
        configure({}, {}, undefined, {
            formatParserOverride: {
                textAlign: format => {
                    format.textAlign = 'justify';
                    format.textAlignLast = 'right';
                },
            },
        });
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Target</p>');
        expect(last('Target')).toBe('right');
    });

    it('never restores native justification after rejecting supplied standard authority', () => {
        configure({ 'text-align-last': false });
        run(
            '<p style="text-align:justify;text-justify:distribute-all-lines;text-align-last:right">Target</p>'
        );
        expect(last('Target')).toBe('auto');
    });

    it('sanitizes generic standard values and honors live parser disabling', () => {
        configure({ 'text-align-last': () => 'end' });
        run('<p style="text-align-last:justify">Generic</p>', '', false);
        expect(last('Generic')).toBe('end');
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.textAlign = null;
            }
        });
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Disabled</p>');
        expect(last('Disabled')).toBe('auto');
    });

    it('accepts native source transformations and emitted paragraph style policies', () => {
        configure({ 'text-justify': () => 'distribute-all-lines' });
        run('<p style="text-align:justify;text-justify:inter-ideograph">Transformed</p>');
        expect(last('Transformed')).toBe('justify');
        configure(
            {},
            { style: value => value.replace('text-align-last:justify', 'text-align-last:right') }
        );
        run('<p style="text-align:justify;text-justify:distribute-all-lines">Transformed</p>');
        expect(last('Transformed')).toBe('right');
    });

    it('does not reinterpret ordinary other native modes or non-Word legacy declarations', () => {
        run(
            ['inter-ideograph', 'inter-cluster', 'kashida', 'auto']
                .map(
                    value =>
                        '<p style="text-align:justify;text-justify:' + value + '">' + value + '</p>'
                )
                .join('')
        );
        expect(['inter-ideograph', 'inter-cluster', 'kashida', 'auto'].map(last)).toEqual([
            'auto',
            'auto',
            'auto',
            'auto',
        ]);
        configure();
        run(
            '<p style="text-align:justify;text-justify:distribute-all-lines">Generic</p>',
            '',
            false
        );
        expect(last('Generic')).toBe('auto');
    });

    it('does not enable distribution when source alignment supersedes native justification', () => {
        run(
            '<p class="d" style="text-align:center">Centered</p><p class="d">Justified</p>',
            '<style>p.d{text-align:justify;text-justify:distribute-all-lines}</style>'
        );
        expect(['Centered', 'Justified'].map(last)).toEqual(['auto', 'justify']);
        expect(getComputedStyle(paragraph('Centered')).textAlign).toBe('center');
    });
});
