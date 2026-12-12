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
import { wordSmallCapsClipboard } from './htmlTemplates/wordSmallCapsClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word small-caps presentation', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-small-caps');
        root = document.getElementById('word-small-caps') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, word = true) {
        paste(editor, {
            ...wordSmallCapsClipboard,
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

    function caps(text: string) {
        return getComputedStyle(element(text)).fontVariantCaps;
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
                    getName: () => 'Live small-caps policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('preserves original text with nested normal, inheritance and class/local precedence', () => {
        paste(editor, wordSmallCapsClipboard);
        expect(
            [
                'Native Mixed',
                'Original',
                'Inherited',
                'Class Mixed',
                'Class Reset',
                'Local Mixed',
            ].map(caps)
        ).toEqual(['small-caps', 'normal', 'small-caps', 'small-caps', 'normal', 'small-caps']);
        expect(root.textContent).toContain('Native Mixed Original Inherited');
        expect(root.textContent).not.toContain('NATIVE MIXED');
    });

    it('preserves cell inheritance and case-sensitive link targets', () => {
        paste(editor, wordSmallCapsClipboard);
        expect(['Cell Mixed', 'Cell Reset', 'Linked Mixed', 'Ordinary Mixed'].map(caps)).toEqual([
            'small-caps',
            'normal',
            'small-caps',
            'normal',
        ]);
        expect(element('Linked Mixed').closest('a')!.getAttribute('href')).toBe(
            'https://example.com/MixedPath?Key=Value#MixedId'
        );
    });

    it('clones, exports and freshly repastes caps without Word provenance', () => {
        paste(editor, wordSmallCapsClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        configure();
        run(exported.innerHTML, false);
        expect(['Native Mixed', 'Original', 'Inherited', 'Cell Mixed'].map(caps)).toEqual([
            'small-caps',
            'normal',
            'small-caps',
            'small-caps',
        ]);
        expect(root.textContent).toContain('Native Mixed Original Inherited');
    });

    it('gets and paints source caps onto ordinary text', () => {
        run('<p style="font-variant:small-caps">Source Mixed</p><p>Target Mixed</p>');
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(b => b.blockType == 'Paragraph');
        if (paragraph?.blockType != 'Paragraph') {
            throw new Error('Missing source paragraph');
        }
        const source = paragraph.segments.find(s => s.segmentType == 'Text')!;
        select('Target Mixed');
        applySegmentFormat(editor, getSegmentTextFormat(source, true));
        expect(caps('Target Mixed')).toBe('small-caps');
        expect(root.textContent).toContain('Target Mixed');
    });

    it('keeps caps through undo and redo', () => {
        editor.focus();
        paste(editor, wordSmallCapsClipboard);
        undo(editor);
        expect(root.textContent).not.toContain('Native Mixed');
        redo(editor);
        expect(caps('Native Mixed')).toBe('small-caps');
    });

    it('supports generic standard CSS without a Word marker', () => {
        run('<p style="font-variant:small-caps">Generic Mixed</p>', false);
        expect(caps('Generic Mixed')).toBe('small-caps');
    });

    it('honors policy rejection of source shorthand', () => {
        configure({ 'font-variant': false });
        run('<p style="font-variant:small-caps">Rejected Mixed</p>');
        expect(caps('Rejected Mixed')).toBe('normal');
    });

    it('honors live source policy transforms', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['font-variant'] = () => 'all-small-caps';
            }
        });
        run('<p style="font-variant:small-caps">Transformed Mixed</p>');
        expect(caps('Transformed Mixed')).toBe('all-small-caps');
        expect(root.textContent).toContain('Transformed Mixed');
    });

    it('clears caps without changing original text or link target', () => {
        paste(editor, wordSmallCapsClipboard);
        expect(caps('Linked Mixed')).toBe('small-caps');
        select('Linked Mixed');
        clearFormat(editor);
        expect(caps('Linked Mixed')).toBe('normal');
        expect(element('Linked Mixed').closest('a')!.getAttribute('href')).toBe(
            'https://example.com/MixedPath?Key=Value#MixedId'
        );
    });

    it('does not infer caps from ordinary text', () => {
        run('<p>Ordinary Mixed</p>');
        expect(caps('Ordinary Mixed')).toBe('normal');
        expect(getComputedStyle(element('Ordinary Mixed')).textTransform).toBe('none');
    });

    it('applies independent normal and uppercase resets without erasing omitted fields', () => {
        run(
            '<p style="font-variant:small-caps;text-transform:uppercase;font-weight:bold">Target Mixed</p>'
        );
        select('Target Mixed');
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(caps('Target Mixed')).toBe('small-caps');
        expect(getComputedStyle(element('Target Mixed')).textTransform).toBe('uppercase');
        applySegmentFormat(editor, { fontVariantCaps: 'normal' });
        expect(caps('Target Mixed')).toBe('normal');
        expect(getComputedStyle(element('Target Mixed')).textTransform).toBe('uppercase');
        applySegmentFormat(editor, { fontVariantCaps: 'small-caps', textTransform: 'none' });
        expect(caps('Target Mixed')).toBe('small-caps');
        expect(getComputedStyle(element('Target Mixed')).textTransform).toBe('none');
        expect(getComputedStyle(element('Target Mixed')).fontWeight).toBe('700');
        expect(getComputedStyle(element('Target Mixed')).color).toBe('rgb(0, 0, 255)');
        expect(root.textContent).toContain('Target Mixed');
    });

    it('gets and paints explicit normal onto a small-caps link', () => {
        run(
            '<p style="font-variant:normal">Reset Source</p><p><a href="https://example.com/MixedPath" style="font-variant:small-caps">Target Mixed</a></p>'
        );
        const paragraph = editor.getContentModelCopy('clean').blocks[0];
        if (paragraph.blockType != 'Paragraph') {
            throw new Error('Missing source paragraph');
        }
        const source = paragraph.segments.find(s => s.segmentType == 'Text')!;
        const format = getSegmentTextFormat(source, true);
        expect(format.fontVariantCaps).toBe('normal');
        select('Target Mixed');
        applySegmentFormat(editor, format);
        expect(caps('Target Mixed')).toBe('normal');
        expect(element('Target Mixed').closest('a')!.getAttribute('href')).toBe(
            'https://example.com/MixedPath'
        );
    });

    it('formats only the selected substring and supports undo and redo', () => {
        run('<p>Before Mixed After</p>');
        const node = element('Before Mixed After').firstChild!;
        const range = document.createRange();
        range.setStart(node, 7);
        range.setEnd(node, 12);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        applySegmentFormat(editor, { fontVariantCaps: 'small-caps' });
        expect(['Before', 'Mixed', 'After'].map(caps)).toEqual(['normal', 'small-caps', 'normal']);
        expect(root.textContent).toContain('Before Mixed After');
        undo(editor);
        expect(caps('Mixed')).toBe('normal');
        redo(editor);
        expect(caps('Mixed')).toBe('small-caps');
    });

    it('keeps pending caps and uppercase independent through partial updates and resets', () => {
        editor.focus();
        applySegmentFormat(editor, { fontVariantCaps: 'small-caps', textTransform: 'uppercase' });
        expect(editor.getPendingFormat()?.fontVariantCaps).toBe('small-caps');
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(editor.getPendingFormat()?.fontVariantCaps).toBe('small-caps');
        applySegmentFormat(editor, { fontVariantCaps: 'normal' });
        expect(editor.getPendingFormat()?.fontVariantCaps).toBe('normal');
        expect(editor.getPendingFormat()?.textTransform).toBe('uppercase');
        expect(getFormatState(editor).fontVariantCaps).toBe('normal');
    });

    it('exposes selected caps through the format-painter state API', () => {
        run('<p style="font-variant:small-caps">Source Mixed</p><p>Target Mixed</p>');
        select('Source Mixed');
        const format = getFormatState(editor);
        expect(format.fontVariantCaps).toBe('small-caps');
        select('Target Mixed');
        applySegmentFormat(editor, { fontVariantCaps: format.fontVariantCaps || 'normal' });
        expect(caps('Target Mixed')).toBe('small-caps');
    });

    it('honors source style rejection and style-attribute transformation', () => {
        configure({}, { style: false });
        run('<p style="font-variant:small-caps">Rejected Mixed</p>');
        expect(caps('Rejected Mixed')).toBe('normal');
        configure({}, { style: value => value.replace('small-caps', 'all-small-caps') });
        run('<span style="font-variant:small-caps">Transformed Mixed</span>');
        expect(caps('Transformed Mixed')).toBe('all-small-caps');
    });

    it('honors source and emitted longhand property policies', () => {
        configure({ 'font-variant-caps': false });
        run('<p style="font-variant:small-caps">Rejected Mixed</p>');
        expect(caps('Rejected Mixed')).toBe('normal');
        configure({ 'font-variant-caps': (value, tag) => (tag == 'span' ? null : value) });
        run('<p style="font-variant:small-caps">Rejected Mixed</p>');
        expect(caps('Rejected Mixed')).toBe('normal');
        configure({ 'font-variant-caps': (value, tag) => (tag == 'span' ? 'normal' : value) });
        run('<p style="font-variant:small-caps">Transformed Mixed</p>');
        expect(caps('Transformed Mixed')).toBe('normal');
    });

    it('honors emitted span style-attribute rejection and transformation', () => {
        configure({}, { style: (value, tag) => (tag == 'span' ? null : value) });
        run('<p style="font-variant:small-caps">Rejected Mixed</p>');
        expect(caps('Rejected Mixed')).toBe('normal');
        configure(
            {},
            {
                style: (value, tag) => (tag == 'span' ? 'font-variant-caps:normal' : value),
            }
        );
        run('<p style="font-variant:small-caps">Transformed Mixed</p>');
        expect(caps('Transformed Mixed')).toBe('normal');
    });

    it('honors disabled parsers and rejects malformed replacement values', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.fontVariantCaps = null;
            }
        });
        run('<p style="font-variant:small-caps">Disabled Mixed</p>');
        expect(caps('Disabled Mixed')).toBe('normal');
        for (const property of ['font-variant', 'font-variant-caps']) {
            configure({ [property]: () => 'small-caps;color:red' });
            run('<p style="font-variant:small-caps">Rejected Mixed</p>');
            expect(caps('Rejected Mixed')).toBe('normal');
            expect(getComputedStyle(element('Rejected Mixed')).color).not.toBe('rgb(255, 0, 0)');
        }
    });

    it('resolves shorthand and longhand precedence, initial reset and inherited unset', () => {
        run(
            '<p style="font-variant:small-caps">Outer Mixed <span style="font-variant:initial">Reset Mixed</span> <span style="font-variant-caps:unset">Inherited Mixed</span> <span style="font-variant:small-caps;font-variant-caps:normal">Local Mixed</span> <span style="font-variant-caps:normal;font-variant:small-caps">Later Mixed</span></p>'
        );
        expect(
            ['Outer Mixed', 'Reset Mixed', 'Inherited Mixed', 'Local Mixed', 'Later Mixed'].map(
                caps
            )
        ).toEqual(['small-caps', 'normal', 'small-caps', 'normal', 'small-caps']);
    });

    it('honors important local CSS and preserves case-sensitive structural IDs', () => {
        run(
            '<div id="MixedId" style="font-variant:small-caps"><p><span style="font-variant-caps:normal!important;font-variant:small-caps">Reset Mixed</span> Inherited Mixed</p></div>'
        );
        expect(caps('Reset Mixed')).toBe('normal');
        expect(caps('Inherited Mixed')).toBe('small-caps');
        expect(root.querySelector('[id="MixedId"]')).not.toBeNull();
        expect(root.querySelector('[id="MIXEDID"]')).toBeNull();
    });

    it('isolates marker-only small caps from list body while preserving numbering', () => {
        paste(editor, {
            ...wordSmallCapsClipboard,
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document"><style>@list l0:level1{mso-level-number-format:alpha-lower;mso-level-start-at:3}</style></head><body><!--StartFragment--><p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore;font-variant:small-caps">c.<span>&nbsp;</span></span>Body Mixed</p><p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore;font-variant:small-caps">d.<span>&nbsp;</span></span>Next Mixed</p><p>End guard</p><!--EndFragment--></body></html>',
        });
        const items = root.querySelectorAll('li');
        expect(items.length).toBe(2);
        expect(getComputedStyle(items[0]).fontVariantCaps).toBe('small-caps');
        expect(['Body Mixed', 'Next Mixed'].map(caps)).toEqual(['normal', 'normal']);
        expect(root.querySelector('ol')!.getAttribute('start')).toBe('3');
        expect(getComputedStyle(root.querySelector('ol')!).listStyleType).toBe('lower-alpha');
    });

    it('preserves caps in merge paste and drops source formatting for plain-text paste', () => {
        paste(editor, wordSmallCapsClipboard, 'mergeFormat');
        expect(caps('Native Mixed')).toBe('small-caps');
        undo(editor);
        paste(editor, { ...wordSmallCapsClipboard, text: 'Plain Mixed' }, 'asPlainText');
        expect(caps('Plain Mixed')).toBe('normal');
    });

    it('exports coexisting uppercase and small caps and clears both on links', () => {
        run(
            '<p><a href="https://example.com/MixedId" style="font-variant:small-caps;text-transform:uppercase">Linked Mixed</a></p>'
        );
        const exported = document.createElement('div');
        contentModelToDom(
            document,
            exported,
            cloneModel(editor.getContentModelCopy('clean'), {
                includeCachedElement: false,
            }),
            createModelToDomContext()
        );
        configure();
        run(exported.innerHTML, false);
        expect(caps('Linked Mixed')).toBe('small-caps');
        expect(getComputedStyle(element('Linked Mixed')).textTransform).toBe('uppercase');
        select('Linked Mixed');
        clearFormat(editor);
        expect(caps('Linked Mixed')).toBe('normal');
        expect(getComputedStyle(element('Linked Mixed')).textTransform).toBe('none');
        expect(element('Linked Mixed').closest('a')!.getAttribute('href')).toBe(
            'https://example.com/MixedId'
        );
        expect(root.textContent).toContain('Linked Mixed');
    });
});
