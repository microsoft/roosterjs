import { applySegmentFormat, clearFormat, toggleUnderline } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    getSegmentTextFormat,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordUnderlineClipboard } from './htmlTemplates/wordUnderlineClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word native underline patterns', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-underline');
        root = document.getElementById('word-underline') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, word = true) {
        paste(editor, {
            ...wordUnderlineClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }</head><body><!--StartFragment-->${html}<p>End guard</p><!--EndFragment--></body></html>`,
        });
    }

    function element(text: string, container: HTMLElement = root): HTMLElement {
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent?.includes(text)) {
                return node.parentElement!;
            }
        }
        throw new Error('Missing pasted text: ' + text);
    }

    function pattern(text: string, container: HTMLElement = root) {
        let current: HTMLElement | null = element(text, container);
        while (current && current != container) {
            const style = getComputedStyle(current);
            if (style.textDecorationLine.includes('underline')) {
                return style.textDecorationStyle;
            }
            current = current.parentElement;
        }
        return null;
    }

    function select(text: string) {
        const range = document.createRange();
        range.selectNodeContents(element(text));
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    function configure(
        styles: Record<string, ValueSanitizer> = {},
        attributes: Record<string, ValueSanitizer> = {},
        later?: (event: PluginEvent) => void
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
                {
                    getName: () => 'Live underline policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('retains the canonical scalar patterns, CSS priority and nested ownership', () => {
        paste(editor, wordUnderlineClipboard);
        expect(
            [
                'Native double',
                'Native wave',
                'Stylesheet wave',
                'CSS priority',
                'Outer',
                'Reset',
                'Restored',
                'Ordinary single',
            ].map(text => pattern(text))
        ).toEqual(['double', 'wavy', 'wavy', 'double', 'double', null, 'double', 'solid']);
    });

    it('preserves literal NBSP, word coverage and all other inline formatting', () => {
        paste(editor, wordUnderlineClipboard);
        expect(element('Native', root).closest('p')!.textContent).toBe('Native double');
        const paragraph = element('words').closest('p')!;
        expect(paragraph.textContent).toBe('Native\u00a0\u00a0\u00a0\u00a0\u00a0words');
        expect(pattern('\u00a0\u00a0')).toBeNull();
        expect(pattern('words')).toBe('solid');
        expect(getComputedStyle(element('words')).fontWeight).toBe('700');
        expect(getComputedStyle(element('\u00a0\u00a0')).color).toBe('rgb(120, 30, 90)');
    });

    it('keeps literal spaces and nested overrides without leaking wordwise coverage', () => {
        run(
            '<p><u style="text-underline:words">One  two<span style="text-underline:double">Three four</span><span style="text-decoration:none">Reset text</span> five</u></p>'
        );
        expect(element('One').closest('p')!.textContent).toBe('One  twoThree fourReset text five');
        expect(pattern('  ')).toBeNull();
        expect(pattern('Three four')).toBe('double');
        expect(pattern('Reset text')).toBeNull();
        expect(pattern('five')).toBe('solid');
    });

    it('keeps paragraph underline ownership on runs so nested resets and words gaps can render', () => {
        run(
            '<p style="text-decoration:underline;text-underline:wave">Outer<span style="text-decoration:none">Reset</span><u>Single</u>Restored</p><p style="text-decoration:underline;text-underline:words">Alpha&nbsp;&nbsp;Beta</p>'
        );
        expect(
            ['Outer', 'Reset', 'Single', 'Restored', '\u00a0\u00a0', 'Beta'].map(text =>
                pattern(text)
            )
        ).toEqual(['wavy', null, 'solid', 'wavy', null, 'solid']);
    });

    it('preserves standard CSS on generic input but ignores native-only patterns', () => {
        run(
            '<p><u style="text-decoration:underline dotted">Standard</u> <u style="text-underline:wave">Generic</u></p>',
            false
        );
        expect(pattern('Standard')).toBe('dotted');
        expect(pattern('Generic')).toBe('solid');
    });

    it('does not guess compounds or unsupported native geometries', () => {
        run(
            '<p><u style="text-underline:wave red">Compound</u><u style="text-underline:wavy-heavy">Heavy</u></p>'
        );
        expect(pattern('Compound')).toBe('solid');
        expect(pattern('Heavy')).toBe('solid');
    });

    it('exports, clones and repastes patterns and literal coverage without Word provenance', () => {
        paste(editor, wordUnderlineClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        run(exported.innerHTML, false);
        expect(pattern('Native double')).toBe('double');
        expect(pattern('Native wave')).toBe('wavy');
        expect(pattern('\u00a0\u00a0')).toBeNull();
        expect(element('words').closest('p')!.textContent).toBe(
            'Native\u00a0\u00a0\u00a0\u00a0\u00a0words'
        );
    });

    it('gets, paints, replaces and resets the underline pattern', () => {
        run(
            '<p><u style="text-underline:wave">Source</u></p><p><u style="text-underline:double">Target</u></p>'
        );
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(block => block.blockType == 'Paragraph');
        if (paragraph?.blockType != 'Paragraph') {
            throw new Error('Missing source paragraph');
        }
        const source = paragraph.segments.find(segment => segment.segmentType == 'Text')!;
        const format = getSegmentTextFormat(source, true);
        expect(format.underlineStyle).toBe('wavy');
        select('Target');
        applySegmentFormat(editor, format);
        expect(pattern('Target')).toBe('wavy');
        applySegmentFormat(editor, { underline: true });
        expect(pattern('Target')).toBe('solid');
        toggleUnderline(editor);
        expect(pattern('Target')).toBeNull();
        toggleUnderline(editor);
        expect(pattern('Target')).toBe('solid');
    });

    it('clears custom link pattern while retaining href and default underline', () => {
        run('<p><a href="https://example.com" style="text-underline:wave">Linked</a></p>');
        expect(pattern('Linked')).toBe('wavy');
        select('Linked');
        clearFormat(editor);
        expect(element('Linked').closest('a')!.getAttribute('href')).toBe('https://example.com');
        expect(pattern('Linked')).toBe('solid');
    });

    it('retains patterns through paste undo and redo', () => {
        editor.focus();
        paste(editor, wordUnderlineClipboard);
        undo(editor);
        expect(root.textContent).not.toContain('Native double');
        redo(editor);
        expect(pattern('Native double')).toBe('double');
        expect(pattern('\u00a0\u00a0')).toBeNull();
    });

    it('honors native-property rejection without dropping ordinary underline', () => {
        configure({ 'text-underline': false });
        run('<p><u style="text-underline:wave">Rejected</u></p>');
        expect(pattern('Rejected')).toBe('solid');
    });

    it('applies live source and destination transforms in order', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['text-underline'] = () => 'double';
                event.domToModelOption.styleSanitizers['text-decoration-style'] = () => 'dashed';
            }
        });
        run('<p><u style="text-underline:wave">Transformed</u></p>');
        expect(pattern('Transformed')).toBe('dashed');
    });

    ['text-decoration', 'text-decoration-line'].forEach(property => {
        it('does not restore native strokes or coverage when ' + property + ' is rejected', () => {
            configure({ [property]: false });
            paste(editor, wordUnderlineClipboard);
            expect(pattern('Native double')).toBeNull();
            expect(pattern('words')).toBeNull();
            expect(pattern('\u00a0\u00a0')).toBeNull();
        });
    });

    it('does not restore a native alias when explicit CSS stroke is rejected', () => {
        configure({ 'text-decoration-style': false });
        run('<p><u style="text-underline:wave;text-decoration:underline double">Rejected</u></p>');
        expect(pattern('Rejected')).toBe('solid');
    });

    it('honors source style rejection and transformed native values', () => {
        configure({}, { style: false });
        run('<p><u style="text-underline:wave">Rejected</u></p>');
        expect(pattern('Rejected')).toBe('solid');
        configure({}, { style: value => value.replace('wave', 'double') });
        run('<p><u style="text-underline:wave">Transformed</u></p>');
        expect(pattern('Transformed')).toBe('double');
    });

    it('honors emitted underline owner policy after source acceptance', () => {
        configure({ 'text-decoration-style': (value, tag) => (tag == 'U' ? null : value) });
        run('<p><span style="text-decoration:underline;text-underline:wave">Rejected</span></p>');
        expect(pattern('Rejected')).toBe('solid');
    });

    it('honors the emitted underline style attribute policy', () => {
        configure({}, { style: (value, tag) => (tag == 'U' ? null : value) });
        run('<p><span style="text-decoration:underline;text-underline:wave">Rejected</span></p>');
        expect(pattern('Rejected')).toBe('solid');
    });

    it('does not copy an accepted inline stroke onto a link owner that rejects it', () => {
        configure({ 'text-decoration-style': (value, tag) => (tag == 'A' ? null : value) });
        run(
            '<p><a href="https://example.com"><span style="text-underline:wave">Linked</span></a></p>'
        );
        expect(pattern('Linked')).toBe('wavy');
        expect(getComputedStyle(element('Linked').closest('a')!).textDecorationStyle).toBe('solid');
    });

    it('honors line transformations without restoring underline through the native alias', () => {
        configure({ 'text-decoration': () => 'line-through' });
        run('<p><u style="text-underline:wave">Changed</u></p>');
        expect(pattern('Changed')).toBeNull();
    });

    it('keeps leading, trailing and mixed literal whitespace in word coverage', () => {
        run('<p><u style="text-underline:words">  One&nbsp; &nbsp;two  </u></p>');
        expect(element('One').closest('p')!.textContent).toBe('  One\u00a0 \u00a0two  ');
        expect(pattern('  ')).toBeNull();
    });

    it('keeps link identity and strike formatting on uncovered whitespace', () => {
        run(
            '<p><a href="https://example.com" style="text-underline:words"><s>One&nbsp;&nbsp;two</s></a></p>'
        );
        expect(pattern('\u00a0\u00a0')).toBeNull();
        expect(element('\u00a0\u00a0').closest('a')!.getAttribute('href')).toBe(
            'https://example.com'
        );
        expect(element('\u00a0\u00a0').closest('s')).not.toBeNull();
        expect(pattern('One')).toBe('solid');
    });

    it('resets custom strokes on a nested ordinary underline and restores the outer scope', () => {
        run('<p><u style="text-underline:wave">Outer <u>Single</u> Restored</u></p>');
        expect(['Outer', 'Single', 'Restored'].map(text => pattern(text))).toEqual([
            'wavy',
            'solid',
            'wavy',
        ]);
    });

    ['double', 'wave'].forEach(native => {
        it('keeps ' + native + ' underline independent of the single strike owner', () => {
            run(`<p><u style="text-underline:${native}"><s>Independent</s></u></p>`);
            expect(pattern('Independent')).toBe(native == 'wave' ? 'wavy' : 'double');
            const strike = element('Independent').closest('s')!;
            expect(strike).not.toBeNull();
            expect(getComputedStyle(strike).textDecorationLine).toBe('line-through');
            expect(getComputedStyle(strike).textDecorationStyle).toBe('solid');
            const underline = strike.closest('u')!;
            expect(getComputedStyle(underline).textDecorationLine).toBe('underline');
            expect(underline).not.toBe(strike);
            select('Independent');
            applySegmentFormat(editor, {
                underline: true,
                underlineStyle: 'wavy',
                strikethrough: true,
            });
            expect(getComputedStyle(element('Independent').closest('s')!).textDecorationStyle).toBe(
                'solid'
            );
        });
    });

    it('honors a full standard decoration transform without changing a separate strike', () => {
        configure({ 'text-decoration': () => 'underline dashed' });
        run('<p><u style="text-underline:wave"><s>Transformed</s></u></p>');
        expect(pattern('Transformed')).toBe('dashed');
        expect(getComputedStyle(element('Transformed').closest('s')!).textDecorationStyle).toBe(
            'solid'
        );
    });

    it('does not replace removed explicit CSS with its rejected native alias', () => {
        configure({}, { style: value => value.replace('text-decoration:underline double', '') });
        run('<p><u style="text-underline:wave;text-decoration:underline double">Removed</u></p>');
        expect(pattern('Removed')).toBe('solid');
    });

    it('honors an underline parser disabled after native setup', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = { underline: null };
            }
        });
        run('<p><u style="text-underline:wave">Disabled</u></p>');
        expect(pattern('Disabled')).toBeNull();
    });

    it('keeps source underline emphasis on merge format and no native styling on plain text', () => {
        paste(editor, wordUnderlineClipboard, 'mergeFormat');
        expect(pattern('Native double')).toBe('double');
        expect(pattern('Native wave')).toBe('wavy');
        expect(pattern('\u00a0\u00a0')).toBeNull();
        undo(editor);
        paste(editor, { ...wordUnderlineClipboard, text: 'Plain text' }, 'asPlainText');
        expect(root.textContent).toContain('Plain text');
        expect(pattern('Plain text')).toBeNull();
    });

    it('keeps an ancestor underline when a descendant owns only standard strike styling', () => {
        run(
            '<p><u style="text-underline:wave"><span style="text-decoration:line-through">Separate</span></u></p>'
        );
        expect(pattern('Separate')).toBe('wavy');
        expect(getComputedStyle(element('Separate').closest('s')!).textDecorationStyle).toBe(
            'solid'
        );
    });
});
