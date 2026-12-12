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
import { wordUnderlineColorClipboard } from './htmlTemplates/wordUnderlineColorClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word native underline color', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-underline-color');
        root = document.getElementById('word-underline-color') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, word = true) {
        paste(editor, {
            ...wordUnderlineColorClipboard,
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

    function decoration(text: string, line = 'underline', container: HTMLElement = root) {
        let current: HTMLElement | null = element(text, container);
        while (current && current != container) {
            const style = getComputedStyle(current);
            if (style.textDecorationLine.includes(line)) {
                return {
                    line: style.textDecorationLine,
                    color: style.textDecorationColor,
                    style: style.textDecorationStyle,
                };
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
                    getName: () => 'Live underline color policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('imports scalar native colors and honors standard CSS without changing glyph color', () => {
        paste(editor, wordUnderlineColorClipboard);
        expect(
            ['Native red', 'Stylesheet color', 'CSS priority'].map(t => decoration(t)?.color)
        ).toEqual(['rgb(255, 0, 0)', 'rgb(192, 32, 128)', 'rgb(0, 0, 255)']);
        expect(decoration('CSS priority')?.style).toBe('double');
        expect(getComputedStyle(element('Native red')).color).toBe('rgb(32, 32, 32)');
    });

    it('preserves independent ordinary colored single strike with patterned underline', () => {
        paste(editor, wordUnderlineColorClipboard);
        expect(decoration('Independent owners')).toEqual({
            line: 'underline',
            color: 'rgb(192, 32, 128)',
            style: 'wavy',
        });
        expect(decoration('Independent owners', 'line-through')).toEqual({
            line: 'line-through',
            color: 'rgb(0, 128, 0)',
            style: 'solid',
        });
    });

    it('keeps owner color across glyph changes and resets currentColor on a new owner', () => {
        paste(editor, wordUnderlineColorClipboard);
        expect(
            ['Outer', 'Foreground', 'Current', 'Restored'].map(t => decoration(t)?.color)
        ).toEqual(['rgb(255, 0, 0)', 'rgb(255, 0, 0)', 'rgb(32, 32, 32)', 'rgb(255, 0, 0)']);
        expect(getComputedStyle(element('Foreground')).color).toBe('rgb(0, 128, 0)');
    });

    it('gets, paints, replaces and explicitly resets color without resetting unrelated fields', () => {
        run(
            '<p><u style="text-underline:red">Source</u></p><p><u style="text-decoration:underline wavy blue">Target</u></p>'
        );
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(b => b.blockType == 'Paragraph');
        if (paragraph?.blockType != 'Paragraph') {
            throw new Error('Missing source');
        }
        const source = paragraph.segments.find(s => s.segmentType == 'Text')!;
        const format = getSegmentTextFormat(source, true);
        expect(format.underlineColor).toBe('red');
        select('Target');
        applySegmentFormat(editor, format);
        expect(decoration('Target')?.color).toBe('rgb(255, 0, 0)');
        applySegmentFormat(editor, { underlineColor: 'green' });
        expect(decoration('Target')?.color).toBe('rgb(0, 128, 0)');
        applySegmentFormat(editor, { underlineColor: '' });
        expect(decoration('Target')?.color).not.toBe('rgb(0, 128, 0)');
        toggleUnderline(editor);
        expect(decoration('Target')).toBeNull();
        toggleUnderline(editor);
        expect(decoration('Target')?.color).not.toBe('rgb(255, 0, 0)');
    });

    it('clears a custom-colored link while preserving href and default underline', () => {
        paste(editor, wordUnderlineColorClipboard);
        expect(decoration('Linked color')?.color).toBe('rgb(192, 32, 128)');
        select('Linked color');
        clearFormat(editor);
        const link = element('Linked color').closest('a')!;
        expect(link.getAttribute('href')).toBe('https://example.com');
        expect(decoration('Linked color')?.style).toBe('solid');
        expect(decoration('Linked color')?.color).toBe(getComputedStyle(link).color);
    });

    it('clones, exports and freshly repastes color and separate strike without Word provenance', () => {
        paste(editor, wordUnderlineColorClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        configure();
        run(exported.innerHTML, false);
        expect(decoration('Native red')?.color).toBe('rgb(255, 0, 0)');
        expect(decoration('Independent owners', 'line-through')?.color).toBe('rgb(0, 128, 0)');
        expect(decoration('Independent owners')?.style).toBe('wavy');
    });

    it('preserves standard generic colors but ignores generic native aliases', () => {
        run(
            '<p><u style="text-decoration:underline blue">Standard</u><u style="text-underline:red">Generic</u></p>',
            false
        );
        expect(decoration('Standard')?.color).toBe('rgb(0, 0, 255)');
        expect(decoration('Generic')?.color).not.toBe('rgb(255, 0, 0)');
    });

    it('keeps colors through undo and redo', () => {
        editor.focus();
        paste(editor, wordUnderlineColorClipboard);
        undo(editor);
        expect(root.textContent).not.toContain('Native red');
        redo(editor);
        expect(decoration('Native red')?.color).toBe('rgb(255, 0, 0)');
    });

    it('applies live source and destination color transforms', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['text-underline'] = () => 'green';
                event.domToModelOption.styleSanitizers['text-decoration-color'] = () => 'blue';
            }
        });
        run('<p><u style="text-underline:red">Transformed</u></p>');
        expect(decoration('Transformed')?.color).toBe('rgb(0, 0, 255)');
    });

    it('does not infer compound grammar or enable underline from color alone', () => {
        run(
            '<p><u style="text-underline:wave red">Compound</u><span style="text-underline:red">Latent</span></p>'
        );
        expect(decoration('Compound')?.color).not.toBe('rgb(255, 0, 0)');
        expect(decoration('Latent')).toBeNull();
    });

    ['text-underline', 'text-decoration-color'].forEach(property => {
        it('honors rejection of ' + property, () => {
            configure({ [property]: false });
            run('<p><u style="text-underline:red">Rejected</u></p>');
            expect(decoration('Rejected')?.color).not.toBe('rgb(255, 0, 0)');
            expect(decoration('Rejected')?.style).toBe('solid');
        });
    });

    ['text-decoration', 'text-decoration-line'].forEach(property => {
        it('does not restore rejected ' + property + ' through color', () => {
            configure({ [property]: false });
            run('<p><u style="text-underline:red">Rejected</u></p>');
            expect(decoration('Rejected')).toBeNull();
        });
    });

    it('does not restore a native alias after explicit standard color is rejected', () => {
        configure({ 'text-decoration-color': false });
        run('<p><u style="text-underline:red;text-decoration-color:blue">Rejected</u></p>');
        expect(decoration('Rejected')?.color).not.toBe('rgb(255, 0, 0)');
        expect(decoration('Rejected')?.color).not.toBe('rgb(0, 0, 255)');
    });

    it('does not restore removed standard color through the native alias', () => {
        configure({}, { style: value => value.replace('text-decoration-color:blue', '') });
        run('<p><u style="text-underline:red;text-decoration-color:blue">Removed</u></p>');
        expect(decoration('Removed')?.color).not.toBe('rgb(255, 0, 0)');
        expect(decoration('Removed')?.color).not.toBe('rgb(0, 0, 255)');
    });

    it('honors source attribute rejection and color transformation', () => {
        configure({}, { style: false });
        run('<p><u style="text-underline:red">Rejected</u></p>');
        expect(decoration('Rejected')?.color).not.toBe('rgb(255, 0, 0)');
        configure(
            {},
            { style: value => value.replace('text-underline:red', 'text-underline:blue') }
        );
        run('<p><u style="text-underline:red">Transformed</u></p>');
        expect(decoration('Transformed')?.color).toBe('rgb(0, 0, 255)');
    });

    it('honors color policy on the emitted owner as well as the source', () => {
        configure({ 'text-decoration-color': (value, tag) => (tag == 'U' ? null : value) });
        run('<p><span style="text-decoration:underline;text-underline:red">Rejected</span></p>');
        expect(decoration('Rejected')?.color).not.toBe('rgb(255, 0, 0)');
        configure({}, { style: (value, tag) => (tag == 'U' ? null : value) });
        run('<p><span style="text-decoration:underline;text-underline:red">Rejected</span></p>');
        expect(decoration('Rejected')?.color).not.toBe('rgb(255, 0, 0)');
    });

    it('honors a disabled underline parser and a full standard decoration transform', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = { underline: null };
            }
        });
        run('<p><u style="text-underline:red">Disabled</u></p>');
        expect(decoration('Disabled')).toBeNull();
        configure({ 'text-decoration': () => 'underline dashed green' });
        run('<p><u style="text-underline:red">Transformed</u></p>');
        expect(decoration('Transformed')).toEqual({
            line: 'underline',
            style: 'dashed',
            color: 'rgb(0, 128, 0)',
        });
    });

    it('honors important explicit standard color and ordinary nested owners', () => {
        run(
            '<p style="color:black"><u style="text-underline:red;text-decoration-color:blue!important;text-decoration-color:green">Priority</u><u style="text-underline:red">Outer<u>Single</u><span style="text-decoration:none">Reset</span>Restored</u></p>'
        );
        expect(['Priority', 'Outer', 'Single', 'Restored'].map(t => decoration(t)?.color)).toEqual([
            'rgb(0, 0, 255)',
            'rgb(255, 0, 0)',
            'rgb(0, 0, 0)',
            'rgb(255, 0, 0)',
        ]);
        expect(decoration('Reset')).toBeNull();
    });

    it('keeps currentColor on the original owner across nested foreground changes', () => {
        run(
            '<p><u style="color:blue;text-decoration-color:currentColor">Owner<span style="color:green">Child</span></u></p>'
        );
        expect(decoration('Owner')?.color).toBe('rgb(0, 0, 255)');
        expect(decoration('Child')?.color).toBe('rgb(0, 0, 255)');
        expect(getComputedStyle(element('Child')).color).toBe('rgb(0, 128, 0)');
    });

    it('preserves independent decorations and unrelated fields under partial format calls', () => {
        run(
            '<p><b><u style="text-decoration:underline wavy red"><s style="text-decoration-color:green">Target</s></u></b></p>'
        );
        select('Target');
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(getComputedStyle(element('Target')).fontWeight).toBe('700');
        expect(decoration('Target')).toEqual({
            line: 'underline',
            style: 'wavy',
            color: 'rgb(255, 0, 0)',
        });
        expect(decoration('Target', 'line-through')?.color).toBe('rgb(0, 128, 0)');
        applySegmentFormat(editor, { underlineColor: 'purple' });
        expect(decoration('Target')?.style).toBe('wavy');
        expect(decoration('Target', 'line-through')?.color).toBe('rgb(0, 128, 0)');
        expect(getComputedStyle(element('Target')).color).toBe('rgb(0, 0, 255)');
    });

    it('keeps native pattern and word coverage with standard color without compound MSO grammar', () => {
        run(
            '<p><u style="text-underline:double;text-decoration-color:red">Double</u></p><p><u style="text-underline:words;text-decoration-color:blue"><s style="text-decoration-color:green">One&nbsp;&nbsp;two</s></u></p>'
        );
        expect(decoration('Double')).toEqual({
            line: 'underline',
            style: 'double',
            color: 'rgb(255, 0, 0)',
        });
        expect(decoration('One')?.color).toBe('rgb(0, 0, 255)');
        expect(decoration('\u00a0\u00a0')).toBeNull();
        expect(decoration('\u00a0\u00a0', 'line-through')?.color).toBe('rgb(0, 128, 0)');
        expect(element('One').closest('p')!.textContent).toBe('One\u00a0\u00a0two');
    });

    it('preserves colors on merge format and drops them on plain-text paste', () => {
        paste(editor, wordUnderlineColorClipboard, 'mergeFormat');
        expect(decoration('Native red')?.color).toBe('rgb(255, 0, 0)');
        expect(decoration('Independent owners', 'line-through')?.color).toBe('rgb(0, 128, 0)');
        undo(editor);
        paste(editor, { ...wordUnderlineColorClipboard, text: 'Plain text' }, 'asPlainText');
        expect(decoration('Plain text')).toBeNull();
        expect(decoration('Plain text', 'line-through')).toBeNull();
    });

    it('paints both independent owners and retains a nested linked color', () => {
        run(
            '<p><a href="https://example.com"><span style="text-underline:red"><s style="text-decoration-color:green">Source</s></span></a></p><p>Target</p>'
        );
        expect(decoration('Source')?.color).toBe('rgb(255, 0, 0)');
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(b => b.blockType == 'Paragraph');
        if (paragraph?.blockType != 'Paragraph') {
            throw new Error('Missing source');
        }
        const source = paragraph.segments.find(s => s.segmentType == 'Text')!;
        const format = getSegmentTextFormat(source, true);
        expect(format.underlineColor).toBe('red');
        expect(format.strikethroughColor).toBe('green');
        select('Target');
        applySegmentFormat(editor, format);
        expect(decoration('Target')?.color).toBe('rgb(255, 0, 0)');
        expect(decoration('Target', 'line-through')).toEqual({
            line: 'line-through',
            style: 'solid',
            color: 'rgb(0, 128, 0)',
        });
    });
});
