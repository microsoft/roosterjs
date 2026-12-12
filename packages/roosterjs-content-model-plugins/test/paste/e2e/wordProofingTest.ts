import { applySegmentFormat, clearFormat, toggleBold } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    copyFormat,
    createModelToDomContext,
    getSegmentTextFormat,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordProofingClipboard } from './htmlTemplates/wordProofingClipboard';
import type {
    IEditor,
    PluginEvent,
    SpellCheckFormat,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word native proofing', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-proofing');
        root = document.getElementById('word-proofing') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, word = true) {
        paste(editor, {
            ...wordProofingClipboard,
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

    function configured(text: string, container: HTMLElement = root) {
        return element(text, container).closest('[spellcheck]')?.getAttribute('spellcheck') ?? null;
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
                    getName: () => 'Live proofing policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('retains the canonical inline, stylesheet, nested and explicit HTML flags', () => {
        paste(editor, wordProofingClipboard);
        expect(
            [
                'Unproofed sample',
                'Inline unproofed',
                'Proofed sample',
                'Outer off',
                'Nested on',
                'Nested off',
                'HTML priority',
            ].map(text => configured(text))
        ).toEqual(['false', 'false', 'true', 'false', 'true', 'false', 'true']);
        expect(element('Unproofed sample').spellcheck).toBeFalse();
        expect(element('Proofed sample').spellcheck).toBeTrue();
        expect(configured('Unspecified control')).toBeNull();
    });

    ['true', 'false', '', 'TRUE', 'FALSE'].forEach(value => {
        it('retains standard HTML spellcheck ' + JSON.stringify(value), () => {
            run(`<p><span spellcheck="${value}">Standard</span></p>`, false);
            expect(configured('Standard')).toBe(value.toLowerCase() == 'false' ? 'false' : 'true');
        });
    });

    it('does not impose a value for absent or invalid metadata on a disabled host', () => {
        root.spellcheck = false;
        run('<p>Absent</p><p style="mso-no-proof:maybe" spellcheck="invalid">Invalid</p>');
        expect(root.querySelector('[spellcheck]')).toBeNull();
        expect(element('Absent').spellcheck).toBeFalse();
        expect(element('Invalid').spellcheck).toBeFalse();
    });

    it('ignores native flags on non-Word input', () => {
        run('<p style="mso-no-proof:yes">Ordinary HTML</p>', false);
        expect(configured('Ordinary HTML')).toBeNull();
    });

    it('lets explicit standard HTML override native flags and nested native resets override inheritance', () => {
        run(
            '<p spellcheck="false" style="mso-no-proof:no">Outer<span style="mso-no-proof:no">Reset</span><span spellcheck="false" style="mso-no-proof:no">Explicit</span></p>'
        );
        expect(['Outer', 'Reset', 'Explicit'].map(text => configured(text))).toEqual([
            'false',
            'true',
            'false',
        ]);
    });

    [true, false].forEach(host => {
        it('does not leak marker-only opt-out into an unspecified list body, host=' + host, () => {
            root.spellcheck = host;
            paste(editor, wordProofingClipboard);
            expect(root.querySelectorAll('li').length).toBe(1);
            expect(element('Ordinary list body').spellcheck).toBe(host);
            expect(
                element('Ordinary list body').closest('li')!.hasAttribute('spellcheck')
            ).toBeFalse();
        });
    });

    it('keeps explicit list-body defaults and nested resets independent of marker defaults', () => {
        run(
            '<p style="mso-list:l0 level1 lfo1;mso-no-proof:yes"><span style="mso-list:Ignore;mso-no-proof:no">1. </span>Body off<span style="mso-no-proof:no">Body on</span></p><p style="mso-list:l0 level1 lfo1;mso-no-proof:no"><span style="mso-list:Ignore;mso-no-proof:yes">2. </span>Body enabled<span style="mso-no-proof:yes">Body disabled</span></p>'
        );
        expect(
            ['Body off', 'Body on', 'Body enabled', 'Body disabled'].map(text => configured(text))
        ).toEqual(['false', 'true', 'true', 'false']);
    });

    it('honors source style attribute rejection', () => {
        configure({}, { style: false });
        run('<p style="mso-no-proof:yes">Rejected</p>');
        expect(configured('Rejected')).toBeNull();
    });

    it('honors source native-property rejection for inline and stylesheet flags', () => {
        configure({ 'mso-no-proof': false });
        paste(editor, wordProofingClipboard);
        expect(configured('Unproofed sample')).toBeNull();
        expect(configured('Inline unproofed')).toBeNull();
    });

    it('honors destination attribute rejection for native and standard values', () => {
        configure({}, { spellcheck: false });
        paste(editor, wordProofingClipboard);
        expect(root.querySelector('[spellcheck]')).toBeNull();
    });

    it('honors source and destination transforms installed after Word setup', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['mso-no-proof'] = () => 'no';
                event.domToModelOption.attributeSanitizers.spellcheck = () => 'false';
            }
        });
        run('<p style="mso-no-proof:yes">Transformed</p>');
        expect(configured('Transformed')).toBe('false');
    });

    it('honors transformed style attributes without restoring rejected source values', () => {
        configure({}, { style: () => 'mso-no-proof:no' });
        run('<p style="mso-no-proof:yes">Transformed</p>');
        expect(configured('Transformed')).toBe('true');
    });

    it('rejects invalid destination transformations', () => {
        configure({}, { spellcheck: () => 'invalid' });
        run('<p style="mso-no-proof:yes">Rejected</p>');
        expect(configured('Rejected')).toBeNull();
    });

    it('retains proofing through uncached model cloning, export and repaste', () => {
        paste(editor, wordProofingClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        expect(configured('Unproofed sample', exported)).toBe('false');
        expect(configured('Nested on', exported)).toBe('true');
        editor.dispose();
        root.innerHTML = '<p><br></p>';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        run(exported.innerHTML, false);
        expect(configured('Unproofed sample')).toBe('false');
        expect(configured('Nested on')).toBe('true');
        expect(element('Ordinary list body').spellcheck).toBeTrue();
    });

    it('retains semantic proofing through selection, editing, clear formatting and undo redo', () => {
        editor.focus();
        run('<p><span style="mso-no-proof:yes;color:red">Selected text</span></p>');
        undo(editor);
        expect(root.textContent).not.toContain('Selected text');
        redo(editor);
        expect(configured('Selected text')).toBe('false');
        const range = document.createRange();
        range.selectNodeContents(element('Selected text'));
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBold(editor);
        expect(configured('Selected text')).toBe('false');
        clearFormat(editor);
        expect(configured('Selected text')).toBe('false');
        expect(element('Selected text').style.color).not.toBe('red');
        undo(editor);
        redo(editor);
        expect(configured('Selected text')).toBe('false');
    });

    it('transfers proofing with the existing text format getter', () => {
        run('<p style="mso-no-proof:yes">Source</p>');
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks[0];
        expect(paragraph.blockType).toBe('Paragraph');
        if (paragraph.blockType == 'Paragraph') {
            const format = getSegmentTextFormat(paragraph.segments[0]);
            expect(format.spellCheck).toBeFalse();
            const target: SpellCheckFormat = { spellCheck: true };
            copyFormat(target, format, ['spellCheck']);
            expect(target.spellCheck).toBeFalse();
        }
    });

    it('keeps target proofing semantics when applying visual format-painter styles', () => {
        run('<p style="mso-no-proof:yes">Target</p>');
        const range = document.createRange();
        range.selectNodeContents(element('Target'));
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        applySegmentFormat(editor, { textColor: 'blue', spellCheck: true });
        expect(configured('Target')).toBe('false');
        expect(getComputedStyle(element('Target')).color).toBe('rgb(0, 0, 255)');
    });

    it('retains actual model flags on paragraphs, cells and hyperlinks without neighboring bleed', () => {
        run(
            '<p><a href="#target" style="mso-no-proof:yes">Link off</a>Neighbor</p><table><tr><td style="mso-no-proof:yes">Cell off<span style="mso-no-proof:no">Cell reset</span></td></tr></table>'
        );
        expect(
            ['Link off', 'Neighbor', 'Cell off', 'Cell reset'].map(text => configured(text))
        ).toEqual(['false', null, 'false', 'true']);
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks[0];
        if (paragraph.blockType != 'Paragraph') {
            throw new Error('Expected paragraph');
        }
        expect(paragraph.segments[0].format.spellCheck).toBeFalse();
        expect(paragraph.segments[1].format.spellCheck).toBeUndefined();
    });

    it('retains semantic proofing on merge formatting but imports none on plain text paste', () => {
        paste(editor, wordProofingClipboard, 'mergeFormat');
        expect(configured('Unproofed sample')).toBe('false');
        undo(editor);
        paste(editor, { ...wordProofingClipboard, text: 'Plain text' }, 'asPlainText');
        expect(root.querySelector('[spellcheck]')).toBeNull();
        expect(root.textContent).toContain('Plain text');
    });
});
