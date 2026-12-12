import { applySegmentFormat, clearFormat, getFormatState } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    getSegmentTextFormat,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordAllCapsClipboard } from './htmlTemplates/wordAllCapsClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word all-caps presentation', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-all-caps');
        root = document.getElementById('word-all-caps') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, word = true) {
        paste(editor, {
            ...wordAllCapsClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }</head><body><!--StartFragment-->${html}<p>End guard</p><!--EndFragment--></body></html>`,
        });
    }

    function element(text: string): HTMLElement {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent?.includes(text)) {
                return node.parentElement!;
            }
        }
        throw new Error('Missing pasted text: ' + text);
    }

    function transform(text: string) {
        return getComputedStyle(element(text)).textTransform;
    }

    function select(text: string) {
        const range = document.createRange();
        range.selectNodeContents(element(text));
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        editor.triggerEvent('mouseUp', { rawEvent: new MouseEvent('mouseup') });
    }

    function configure(
        styles: Record<string, ValueSanitizer> = {},
        attributes: Record<string, ValueSanitizer> = {},
        later?: (event: PluginEvent) => void
    ) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Live all-caps policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('preserves original text with nested none, inherited and class/local precedence', () => {
        paste(editor, wordAllCapsClipboard);
        expect(
            [
                'Native Mixed',
                'Original',
                'Inherited',
                'Class Mixed',
                'Class Reset',
                'Local Mixed',
            ].map(transform)
        ).toEqual(['uppercase', 'none', 'uppercase', 'uppercase', 'none', 'uppercase']);
        expect(root.textContent).toContain('Native Mixed Original Inherited');
        expect(root.textContent).not.toContain('NATIVE MIXED');
    });

    it('preserves table-cell inheritance and link target case without changing strings', () => {
        paste(editor, wordAllCapsClipboard);
        expect(
            ['Cell Mixed', 'Cell Reset', 'Linked Mixed', 'Ordinary Mixed'].map(transform)
        ).toEqual(['uppercase', 'none', 'uppercase', 'none']);
        expect(element('Linked Mixed').closest('a')!.getAttribute('href')).toBe(
            'https://example.com/MixedPath?Key=Value#MixedId'
        );
    });

    it('clones, exports and freshly repastes presentation without Word provenance', () => {
        paste(editor, wordAllCapsClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        configure();
        run(exported.innerHTML, false);
        expect(['Native Mixed', 'Original', 'Inherited', 'Cell Mixed'].map(transform)).toEqual([
            'uppercase',
            'none',
            'uppercase',
            'uppercase',
        ]);
        expect(root.textContent).toContain('Native Mixed Original Inherited');
    });

    it('gets and paints source presentation onto ordinary text', () => {
        run('<p style="text-transform:uppercase">Source Mixed</p><p>Target Mixed</p>');
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(b => b.blockType == 'Paragraph');
        if (paragraph?.blockType != 'Paragraph') {
            throw new Error('Missing source paragraph');
        }
        const source = paragraph.segments.find(s => s.segmentType == 'Text')!;
        select('Target Mixed');
        applySegmentFormat(editor, getSegmentTextFormat(source, true));
        expect(transform('Target Mixed')).toBe('uppercase');
        expect(root.textContent).toContain('Target Mixed');
    });

    it('keeps presentation through undo and redo', () => {
        editor.focus();
        paste(editor, wordAllCapsClipboard);
        undo(editor);
        expect(root.textContent).not.toContain('Native Mixed');
        redo(editor);
        expect(transform('Native Mixed')).toBe('uppercase');
    });

    it('supports generic standard CSS without requiring a Word marker', () => {
        run('<p style="text-transform:uppercase">Generic Mixed</p>', false);
        expect(transform('Generic Mixed')).toBe('uppercase');
    });

    it('honors policy rejection of the CSS presentation property', () => {
        configure({ 'text-transform': false });
        run('<p style="text-transform:uppercase">Rejected Mixed</p>');
        expect(transform('Rejected Mixed')).toBe('none');
    });

    it('honors live transforms rather than reintroducing rejected source values', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['text-transform'] = () => 'lowercase';
            }
        });
        run('<p style="text-transform:uppercase">Transformed Mixed</p>');
        expect(transform('Transformed Mixed')).toBe('lowercase');
        expect(root.textContent).toContain('Transformed Mixed');
    });

    it('clears presentation without changing original text or link target', () => {
        paste(editor, wordAllCapsClipboard);
        expect(transform('Linked Mixed')).toBe('uppercase');
        select('Linked Mixed');
        clearFormat(editor);
        expect(transform('Linked Mixed')).toBe('none');
        expect(element('Linked Mixed').closest('a')!.getAttribute('href')).toBe(
            'https://example.com/MixedPath?Key=Value#MixedId'
        );
    });

    it('does not infer caps or small-caps from an ordinary paragraph', () => {
        run('<p>Ordinary Mixed</p>');
        expect(transform('Ordinary Mixed')).toBe('none');
        expect(getComputedStyle(element('Ordinary Mixed')).fontVariantCaps).toBe('normal');
    });

    it('applies explicit none and preserves omitted presentation on partial updates', () => {
        run('<p style="text-transform:uppercase;font-weight:bold">Target Mixed</p>');
        select('Target Mixed');
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(transform('Target Mixed')).toBe('uppercase');
        applySegmentFormat(editor, { textTransform: 'none' });
        expect(transform('Target Mixed')).toBe('none');
        expect(getComputedStyle(element('Target Mixed')).fontWeight).toBe('700');
        expect(getComputedStyle(element('Target Mixed')).color).toBe('rgb(0, 0, 255)');
    });

    it('paints an explicit reset onto an uppercase target', () => {
        run(
            '<p style="text-transform:none">Reset Source</p><p style="text-transform:uppercase">Target Mixed</p>'
        );
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(b => b.blockType == 'Paragraph');
        if (paragraph?.blockType != 'Paragraph') {
            throw new Error('Missing source paragraph');
        }
        const source = paragraph.segments.find(s => s.segmentType == 'Text')!;
        const format = getSegmentTextFormat(source, true);
        expect(format.textTransform).toBe('none');
        select('Target Mixed');
        applySegmentFormat(editor, format);
        expect(transform('Target Mixed')).toBe('none');
    });

    it('formats only the selected substring and supports undo and redo', () => {
        run('<p>Before Mixed After</p>');
        const node = element('Before Mixed After').firstChild!;
        const range = document.createRange();
        range.setStart(node, 7);
        range.setEnd(node, 12);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        applySegmentFormat(editor, { textTransform: 'uppercase' });
        expect(['Before', 'Mixed', 'After'].map(transform)).toEqual(['none', 'uppercase', 'none']);
        expect(root.textContent).toContain('Before Mixed After');
        undo(editor);
        expect(transform('Mixed')).toBe('none');
        redo(editor);
        expect(transform('Mixed')).toBe('uppercase');
    });

    it('stores pending presentation and an explicit pending reset at an empty caret', () => {
        editor.focus();
        applySegmentFormat(editor, { textTransform: 'uppercase' });
        expect(editor.getPendingFormat()?.textTransform).toBe('uppercase');
        applySegmentFormat(editor, { textTransform: 'none' });
        expect(editor.getPendingFormat()?.textTransform).toBe('none');
    });

    it('exposes selected and pending presentation through the format-painter state API', () => {
        run('<p style="text-transform:uppercase">Source Mixed</p><p>Target Mixed</p>');
        select('Source Mixed');
        const format = getFormatState(editor);
        expect(format.textTransform).toBe('uppercase');
        select('Target Mixed');
        applySegmentFormat(editor, { textTransform: format.textTransform || 'none' });
        expect(transform('Target Mixed')).toBe('uppercase');
        configure();
        editor.focus();
        applySegmentFormat(editor, { textTransform: 'uppercase' });
        expect(getFormatState(editor).textTransform).toBe('uppercase');
    });

    it('honors source style rejection and style-attribute transformation', () => {
        configure({}, { style: false });
        run('<p style="text-transform:uppercase">Rejected Mixed</p>');
        expect(transform('Rejected Mixed')).toBe('none');
        configure({}, { style: value => value.replace('uppercase', 'lowercase') });
        run('<p style="text-transform:uppercase">Transformed Mixed</p>');
        expect(transform('Transformed Mixed')).toBe('lowercase');
    });

    it('honors emitted span style and property policies', () => {
        configure({ 'text-transform': (value, tag) => (tag == 'span' ? null : value) });
        run('<p style="text-transform:uppercase">Rejected Mixed</p>');
        expect(transform('Rejected Mixed')).toBe('none');
        configure({}, { style: (value, tag) => (tag == 'span' ? null : value) });
        run('<p style="text-transform:uppercase">Rejected Mixed</p>');
        expect(transform('Rejected Mixed')).toBe('none');
    });

    it('honors disabled parsers and rejects malformed replacement values', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.textTransform = null;
            }
        });
        run('<p style="text-transform:uppercase">Disabled Mixed</p>');
        expect(transform('Disabled Mixed')).toBe('none');
        configure({ 'text-transform': () => 'uppercase;color:red' });
        run('<p style="text-transform:uppercase">Rejected Mixed</p>');
        expect(transform('Rejected Mixed')).toBe('none');
    });

    it('retains explicit initial reset and inherited unset without inventing small caps', () => {
        run(
            '<p style="text-transform:uppercase">Outer Mixed <span style="text-transform:initial">Reset Mixed</span> <span style="text-transform:unset">Inherited Mixed</span></p>'
        );
        expect(['Outer Mixed', 'Reset Mixed', 'Inherited Mixed'].map(transform)).toEqual([
            'uppercase',
            'none',
            'uppercase',
        ]);
    });

    it('honors important local CSS and preserves case-sensitive IDs on structural containers', () => {
        run(
            '<div id="MixedId" style="text-transform:uppercase"><p><span style="text-transform:none!important;text-transform:uppercase">Reset Mixed</span> Inherited Mixed</p></div>'
        );
        expect(transform('Reset Mixed')).toBe('none');
        expect(transform('Inherited Mixed')).toBe('uppercase');
        expect(root.querySelector('[id="MixedId"]')).not.toBeNull();
        expect(root.querySelector('[id="MIXEDID"]')).toBeNull();
    });

    it('isolates marker-only caps from ordinary list body and retains numbering', () => {
        paste(editor, {
            ...wordAllCapsClipboard,
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document"><style>@list l0:level1{mso-level-number-format:alpha-lower;mso-level-start-at:3}</style></head><body><!--StartFragment--><p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore;text-transform:uppercase">c.<span>&nbsp;</span></span>Body Mixed</p><p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore;text-transform:uppercase">d.<span>&nbsp;</span></span>Next Mixed</p><p>End guard</p><!--EndFragment--></body></html>',
        });
        const items = root.querySelectorAll('li');
        expect(items.length).toBe(2);
        expect(getComputedStyle(items[0]).textTransform).toBe('uppercase');
        expect(['Body Mixed', 'Next Mixed'].map(transform)).toEqual(['none', 'none']);
        expect(root.querySelector('ol')!.getAttribute('start')).toBe('3');
        expect(getComputedStyle(root.querySelector('ol')!).listStyleType).toBe('lower-alpha');
    });

    it('preserves caps in merge paste and drops source formatting for plain-text paste', () => {
        paste(editor, wordAllCapsClipboard, 'mergeFormat');
        expect(transform('Native Mixed')).toBe('uppercase');
        undo(editor);
        paste(editor, { ...wordAllCapsClipboard, text: 'Plain Mixed' }, 'asPlainText');
        expect(transform('Plain Mixed')).toBe('none');
    });
});
