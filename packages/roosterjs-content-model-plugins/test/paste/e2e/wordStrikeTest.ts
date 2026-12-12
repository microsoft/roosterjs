import {
    applySegmentFormat,
    clearFormat,
    getFormatState,
    toggleStrikethrough,
} from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    getSegmentTextFormat,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordStrikeClipboard } from './htmlTemplates/wordStrikeClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word native double strike', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    beforeEach(() => {
        editor = initEditor('word-strike');
        root = document.getElementById('word-strike') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(html: string, word = true) {
        paste(editor, {
            ...wordStrikeClipboard,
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
        throw new Error('Missing ' + text);
    }
    function decoration(text: string, line = 'line-through') {
        for (let e: HTMLElement | null = element(text); e && e != root; e = e.parentElement) {
            const style = getComputedStyle(e);
            if (style.textDecorationLine.includes(line)) {
                return { style: style.textDecorationStyle, color: style.textDecorationColor };
            }
        }
        return null;
    }
    function select(text: string, start?: number, end?: number) {
        const range = document.createRange();
        range.selectNodeContents(element(text));
        if (start !== undefined) {
            range.setStart(element(text).firstChild!, start);
            range.setEnd(element(text).firstChild!, end ?? start);
        }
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
                    getName: () => 'Strike policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }
    it('imports native implied tag, stylesheet and standard double independently of controls', () => {
        paste(editor, wordStrikeClipboard);
        expect(
            ['Native double', 'Stylesheet double', 'Standard double'].map(t => decoration(t)?.style)
        ).toEqual(['double', 'double', 'double']);
        expect(decoration('Solid control')?.style).toBe('solid');
        expect(decoration('Single control')?.style).toBe('solid');
        expect(decoration('Off control')).toBeNull();
    });
    it('preserves independent underline and strike style and color in either nesting order', () => {
        paste(editor, wordStrikeClipboard);
        expect(decoration('Independent owners')).toEqual({
            style: 'double',
            color: 'rgb(0, 128, 0)',
        });
        expect(decoration('Independent owners', 'underline')).toEqual({
            style: 'wavy',
            color: 'rgb(128, 0, 128)',
        });
        run(
            '<p><u style="text-underline:wave;text-decoration-color:red"><s style="text-line-through:double;text-decoration-color:blue">Reverse</s></u></p>'
        );
        expect(decoration('Reverse')).toEqual({ style: 'double', color: 'rgb(0, 0, 255)' });
        expect(decoration('Reverse', 'underline')).toEqual({
            style: 'wavy',
            color: 'rgb(255, 0, 0)',
        });
    });
    it('resets nested owners and off without changing siblings or foreground ownership', () => {
        run(
            '<p><s style="text-line-through:double;text-decoration-color:red">Outer<span style="color:green">Child</span><s>Single</s><span style="text-line-through:none">Off</span>Restored</s></p>'
        );
        expect(['Outer', 'Child', 'Single', 'Restored'].map(t => decoration(t)?.style)).toEqual([
            'double',
            'double',
            'solid',
            'double',
        ]);
        expect(decoration('Child')?.color).toBe('rgb(255, 0, 0)');
        expect(decoration('Off')).toBeNull();
    });
    it('honors explicit CSS priority and does not infer compound native grammar', () => {
        run(
            '<p><s style="text-line-through:double;text-decoration-style:solid!important;text-decoration-style:double">Priority</s><s style="text-line-through:double red">Compound</s><s style="text-line-through:wave">Unknown</s><span style="text-line-through:single">Unverified</span></p>'
        );
        expect(['Priority', 'Compound', 'Unknown'].map(t => decoration(t)?.style)).toEqual([
            'solid',
            'solid',
            'solid',
        ]);
        expect(decoration('Unverified')).toBeNull();
    });
    it('ignores native aliases in generic HTML but preserves standard double', () => {
        run(
            '<p><s style="text-line-through:double">Alias</s><span style="text-decoration-line:line-through;text-decoration-style:double">Standard</span></p>',
            false
        );
        expect(decoration('Alias')?.style).toBe('solid');
        expect(decoration('Standard')?.style).toBe('double');
    });
    it('gets and paints independent fields while omitted partial calls preserve them', () => {
        run(
            '<p><s style="text-line-through:double;text-decoration-color:green"><u style="text-underline:wave;text-decoration-color:red">Source</u></s></p><p><b>Target</b></p>'
        );
        const paragraph = editor
            .getContentModelCopy('clean')
            .blocks.find(b => b.blockType == 'Paragraph');
        if (paragraph?.blockType != 'Paragraph') {
            throw new Error('Missing paragraph');
        }
        const source = paragraph.segments.find(s => s.segmentType == 'Text')!;
        const format = getSegmentTextFormat(source, true);
        expect(format.strikethroughStyle).toBe('double');
        expect(getSegmentTextFormat(source).strikethroughStyle).toBeUndefined();
        select('Target');
        applySegmentFormat(editor, format);
        applySegmentFormat(editor, { textColor: 'blue' });
        applySegmentFormat(editor, { underlineColor: 'purple' });
        expect(decoration('Target')).toEqual({ style: 'double', color: 'rgb(0, 128, 0)' });
        expect(decoration('Target', 'underline')).toEqual({
            style: 'wavy',
            color: 'rgb(128, 0, 128)',
        });
        applySegmentFormat(editor, { strikethrough: true });
        expect(decoration('Target')?.style).toBe('solid');
    });
    it('clears and toggles strike without reviving stale pattern or disturbing underline', () => {
        run(
            '<p><u style="text-underline:wave"><s style="text-line-through:double">Target</s></u></p>'
        );
        select('Target');
        toggleStrikethrough(editor);
        expect(decoration('Target')).toBeNull();
        toggleStrikethrough(editor);
        expect(decoration('Target')?.style).toBe('solid');
        expect(decoration('Target', 'underline')?.style).toBe('wavy');
        clearFormat(editor);
        expect(decoration('Target')).toBeNull();
    });
    it('exposes independent decoration state to the format painter and removes mixed patterns', () => {
        run(
            '<p><s style="text-line-through:double;text-decoration-color:green"><u style="text-underline:wave;text-decoration-color:red">Source</u></s></p><p><s>Target</s></p>'
        );
        select('Source');
        editor.triggerEvent('mouseUp', { rawEvent: new MouseEvent('mouseup') });
        const state = getFormatState(editor);
        expect(state.strikethroughStyle).toBe('double');
        expect(state.strikethroughColor).toBe('green');
        expect(state.underlineStyle).toBe('wavy');
        expect(state.underlineColor).toBe('red');
        select('Target');
        applySegmentFormat(editor, {
            strikethrough: state.isStrikeThrough,
            strikethroughStyle: state.strikethroughStyle,
            strikethroughColor: state.strikethroughColor,
            underline: state.isUnderline,
            underlineStyle: state.underlineStyle,
            underlineColor: state.underlineColor,
        });
        expect(decoration('Target')).toEqual({ style: 'double', color: 'rgb(0, 128, 0)' });
        expect(decoration('Target', 'underline')).toEqual({
            style: 'wavy',
            color: 'rgb(255, 0, 0)',
        });
        applySegmentFormat(editor, { strikethroughStyle: 'solid' });
        const range = document.createRange();
        range.setStart(element('Source').firstChild!, 0);
        range.setEnd(element('Target').firstChild!, 6);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        editor.triggerEvent('mouseUp', { rawEvent: new MouseEvent('mouseup') });
        expect(getFormatState(editor).strikethroughStyle).toBeUndefined();
    });
    it('clears strike on links preserving href and ordinary link underline', () => {
        run(
            '<p><a href="https://example.com" style="text-decoration:underline line-through;text-line-through:double">Linked</a></p>'
        );
        expect(decoration('Linked')?.style).toBe('double');
        select('Linked');
        clearFormat(editor);
        expect(decoration('Linked')).toBeNull();
        expect(element('Linked').closest('a')?.getAttribute('href')).toBe('https://example.com');
        expect(decoration('Linked', 'underline')?.style).toBe('solid');
    });
    it('clones exports and freshly generically repastes independent owners', () => {
        paste(editor, wordStrikeClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        configure();
        run(exported.innerHTML, false);
        expect(decoration('Native double')?.style).toBe('double');
        expect(decoration('Independent owners')).toEqual({
            style: 'double',
            color: 'rgb(0, 128, 0)',
        });
        expect(decoration('Independent owners', 'underline')?.style).toBe('wavy');
    });
    it('keeps styles across partial selection split undo redo and pending format', () => {
        run('<p><s style="text-line-through:double">ABCDE</s></p>');
        select('ABCDE', 1, 4);
        applySegmentFormat(editor, { strikethroughStyle: 'solid', textColor: 'blue' });
        expect(decoration('BCD')?.style).toBe('solid');
        expect(decoration('A')?.style).toBe('double');
        expect(decoration('E')?.style).toBe('double');
        undo(editor);
        expect(decoration('ABCDE')?.style).toBe('double');
        redo(editor);
        expect(decoration('BCD')?.style).toBe('solid');
        select('E', 1);
        applySegmentFormat(editor, { strikethroughStyle: 'double', strikethrough: true });
        expect(editor.getPendingFormat()?.strikethroughStyle).toBe('double');
    });
    it('preserves merge-format strike but strips plain-text decoration', () => {
        paste(editor, wordStrikeClipboard, 'mergeFormat');
        expect(decoration('Native double')?.style).toBe('double');
        undo(editor);
        paste(editor, { ...wordStrikeClipboard, text: 'Plain' }, 'asPlainText');
        expect(decoration('Plain')).toBeNull();
    });
    ['text-line-through', 'text-decoration-style'].forEach(property => {
        it('honors rejection of ' + property, () => {
            configure({ [property]: false });
            run('<p><s style="text-line-through:double">Rejected</s></p>');
            expect(decoration('Rejected')?.style).toBe('solid');
        });
    });
    ['text-decoration', 'text-decoration-line'].forEach(property => {
        it('does not restore rejected ' + property, () => {
            configure({ [property]: false });
            run('<p><s style="text-line-through:double">Rejected</s></p>');
            expect(decoration('Rejected')).toBeNull();
        });
    });
    it('honors source attribute rejection and live native transformation', () => {
        configure({}, { style: false });
        run('<p><s style="text-line-through:double">Rejected</s></p>');
        expect(decoration('Rejected')?.style).toBe('solid');
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['text-line-through'] = () => 'double';
            }
        });
        run('<p><s style="text-line-through:single">Transformed</s></p>');
        expect(decoration('Transformed')?.style).toBe('double');
    });
    it('honors source and emitted style transforms independently', () => {
        configure({ 'text-decoration-style': (v, tag) => (tag == 'S' ? 'dashed' : v) });
        run(
            '<p><span style="text-decoration:line-through;text-line-through:double">Transformed</span></p>'
        );
        expect(decoration('Transformed')?.style).toBe('dashed');
        configure({}, { style: (v, tag) => (tag == 'S' ? null : v) });
        run(
            '<p><span style="text-decoration:line-through;text-line-through:double">Rejected</span></p>'
        );
        expect(decoration('Rejected')?.style).toBe('solid');
    });
    it('does not revive a native alias after explicit standard style removal', () => {
        configure({}, { style: v => v.replace('text-decoration-style:solid', '') });
        run('<p><s style="text-line-through:double;text-decoration-style:solid">Removed</s></p>');
        expect(decoration('Removed')?.style).toBe('solid');
    });
    it('honors disabled strike parser and custom full decoration transforms', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = { strike: null };
            }
        });
        run('<p><s style="text-line-through:double">Disabled</s></p>');
        expect(decoration('Disabled')).toBeNull();
        configure({ 'text-decoration': () => 'line-through double green' });
        run('<p><s style="text-line-through:double">Transformed</s></p>');
        expect(decoration('Transformed')).toEqual({ style: 'double', color: 'rgb(0, 128, 0)' });
    });
    it('isolates list markers from body double strike and sibling body text', () => {
        run(
            '<p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore"><s style="text-line-through:double">1.</s>&nbsp;</span><s style="text-line-through:double">Body</s>Plain</p>'
        );
        expect(decoration('Body')?.style).toBe('double');
        expect(decoration('Plain')).toBeNull();
    });
    it('retains paired revision containers and inline flow with independent double strike', () => {
        run(
            '<p>Before<ins cite="https://example.com" datetime="2026-01-01"><s style="text-line-through:double">Inserted</s></ins><del><s style="text-line-through:double">Deleted</s></del>After</p>'
        );
        expect(decoration('Inserted')?.style).toBe('double');
        expect(decoration('Deleted')?.style).toBe('double');
        expect(root.querySelector('ins')?.getAttribute('cite')).toBe('https://example.com');
        expect(root.querySelectorAll('ins p,del p').length).toBe(0);
        expect(root.querySelector('p')?.textContent).toBe('BeforeInsertedDeletedAfter');
    });
});
