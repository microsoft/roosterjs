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
import { wordLanguageClipboard } from './htmlTemplates/wordLanguageClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word native language inheritance', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-language');
        root = document.getElementById('word-language') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, body = '') {
        paste(editor, {
            ...wordLanguageClipboard,
            rawHtml: `<html><body ${body}><!--StartFragment-->${html}<p>End guard</p><!--EndFragment--></body></html>`,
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

    function lang(text: string) {
        return element(text).closest('[lang]')?.getAttribute('lang') ?? null;
    }

    function select(text: string) {
        const range = document.createRange();
        range.selectNodeContents(element(text));
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        editor.triggerEvent('mouseUp', { rawEvent: new MouseEvent('mouseup') });
    }

    function configure(sanitizer?: ValueSanitizer, later?: (event: PluginEvent) => void) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: sanitizer === undefined ? {} : { lang: sanitizer },
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Live language policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('preserves active native run, override and restoration', () => {
        paste(editor, wordLanguageClipboard);
        expect(['French', 'Japanese', 'Restored'].map(lang)).toEqual(['FR-FR', 'JA-JP', 'FR-FR']);
        expect(element('French').matches(':lang(fr)')).toBeTrue();
    });

    it('preserves supplied BODY language outside fragment markers', () => {
        paste(editor, wordLanguageClipboard);
        expect(lang('BodyFallback')).toBe('EN-US');
        expect(element('BodyFallback').matches(':lang(en)')).toBeTrue();
    });

    it('preserves BODY language without fragment markers', () => {
        paste(editor, {
            ...wordLanguageClipboard,
            rawHtml: '<html><body lang="EN-US"><p>BodyOnly</p><p>End guard</p></body></html>',
        });
        expect(lang('BodyOnly')).toBe('EN-US');
    });

    it('keeps explicit empty SPAN distinct from absence under a retained general parent', () => {
        run(
            '<p><abbr lang="FR-FR">General <span lang="">Unknown</span> GeneralRestored</abbr></p>'
        );
        expect(lang('Unknown')).toBe('');
        expect(element('Unknown').matches(':lang(fr)')).toBeFalse();
        expect(['General', 'GeneralRestored'].map(lang)).toEqual(['FR-FR', 'FR-FR']);
    });

    it('supports generic paragraph scope and nested empty override', () => {
        run('<p lang="FR-FR">Paragraph <span lang="">Unknown</span> Restored</p>');
        expect(['Paragraph', 'Unknown', 'Restored'].map(lang)).toEqual(['FR-FR', '', 'FR-FR']);
    });

    it('does not replace active lang with inactive native language slots', () => {
        paste(editor, wordLanguageClipboard);
        expect(['NativeNone', 'ActiveGerman'].map(lang)).toEqual(['X-NONE', 'DE-DE']);
        expect(element('ActiveGerman').matches(':lang(de)')).toBeTrue();
    });

    it('clones exports and freshly generically repastes language scopes', () => {
        paste(editor, wordLanguageClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        configure();
        run(exported.innerHTML);
        expect(['French', 'Unknown', 'BodyFallback', 'LinkedFrench'].map(lang)).toEqual([
            'FR-FR',
            '',
            'EN-US',
            'FR-FR',
        ]);
    });

    it('honors source attribute policy transformations including BODY', () => {
        configure(() => 'DE-DE');
        run('<p><span lang="FR-FR">Transformed</span> BodyTransformed</p>', 'lang="EN-US"');
        expect(['Transformed', 'BodyTransformed'].map(lang)).toEqual(['DE-DE', 'DE-DE']);
    });

    it('honors policy rejection without manufacturing language', () => {
        configure(false);
        run('<p lang="FR-FR">Rejected <span lang="JA-JP">Nested</span></p>', 'lang="EN-US"');
        expect(['Rejected', 'Nested'].map(lang)).toEqual([null, null]);
    });

    it('does not infer a whole-run language from slots or ordinary text', () => {
        run(
            '<p>Ordinary <span style="mso-ansi-language:FR-FR;mso-fareast-language:JA-JP">Slots</span></p>'
        );
        expect(['Ordinary', 'Slots'].map(lang)).toEqual([null, null]);
        const range = document.createRange();
        range.selectNodeContents(element('Ordinary'));
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        expect(lang('Ordinary')).toBeNull();
    });

    it('gets and paints language including explicit unknown onto a link', () => {
        run(
            '<p lang="">UnknownSource</p><p><a href="https://example.com/MixedPath" lang="FR-FR">Target</a></p>'
        );
        const paragraph = editor.getContentModelCopy('clean').blocks[0];
        if (paragraph.blockType != 'Paragraph') {
            throw new Error('Missing source paragraph');
        }
        const source = paragraph.segments.find(s => s.segmentType == 'Text')!;
        expect(getSegmentTextFormat(source, true).lang).toBe('');
        select('Target');
        expect(getFormatState(editor).lang).toBe('FR-FR');
        applySegmentFormat(editor, getSegmentTextFormat(source, true));
        expect(lang('Target')).toBe('');
        expect(element('Target').matches(':lang(fr)')).toBeFalse();
        expect(element('Target').closest('a')!.getAttribute('href')).toBe(
            'https://example.com/MixedPath'
        );
        applySegmentFormat(editor, { lang: 'DE-DE' });
        expect(lang('Target')).toBe('DE-DE');
    });

    it('preserves omitted language and independent casing during partial format updates', () => {
        run(
            '<p lang="FR-FR" style="text-transform:uppercase;font-variant:small-caps">MixedText</p>'
        );
        select('MixedText');
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(lang('MixedText')).toBe('FR-FR');
        applySegmentFormat(editor, { lang: '' });
        expect(lang('MixedText')).toBe('');
        expect(getComputedStyle(element('MixedText')).textTransform).toBe('uppercase');
        expect(getComputedStyle(element('MixedText')).fontVariantCaps).toBe('small-caps');
        expect(root.textContent).toContain('MixedText');
    });

    it('clears language on links with an explicit reset and preserves the target', () => {
        run('<p lang="FR-FR"><a href="https://example.com/MixedPath">Linked</a></p>');
        select('Linked');
        clearFormat(editor);
        expect(lang('Linked')).toBe('');
        expect(element('Linked').matches(':lang(fr)')).toBeFalse();
        expect(element('Linked').closest('a')!.getAttribute('href')).toBe(
            'https://example.com/MixedPath'
        );
    });

    it('formats only a selected substring and restores language through undo and redo', () => {
        run('<p lang="FR-FR">Before Mixed After</p>');
        const node = element('Before Mixed After').firstChild!;
        const range = document.createRange();
        range.setStart(node, 7);
        range.setEnd(node, 12);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        applySegmentFormat(editor, { lang: 'JA-JP' });
        expect(['Before', 'Mixed', 'After'].map(lang)).toEqual(['FR-FR', 'JA-JP', 'FR-FR']);
        undo(editor);
        expect(lang('Mixed')).toBe('FR-FR');
        redo(editor);
        expect(lang('Mixed')).toBe('JA-JP');
        expect(root.textContent).toContain('Before Mixed After');
    });

    it('keeps collapsed pending language through partial updates and explicit resets', () => {
        editor.focus();
        applySegmentFormat(editor, { lang: 'FR-FR', textTransform: 'uppercase' });
        expect(editor.getPendingFormat()?.lang).toBe('FR-FR');
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(editor.getPendingFormat()?.lang).toBe('FR-FR');
        applySegmentFormat(editor, { lang: '' });
        expect(editor.getPendingFormat()?.lang).toBe('');
        expect(getFormatState(editor).lang).toBe('');
        expect(editor.getPendingFormat()?.textTransform).toBe('uppercase');
    });

    it('honors source and emitted span policies without losing explicit empty transforms', () => {
        configure((value, tag) => (tag == 'span' ? null : value));
        run('<p lang="FR-FR">Rejected</p>', 'lang="EN-US"');
        expect(lang('Rejected')).toBeNull();
        configure((value, tag) => (tag == 'span' ? '' : value));
        run('<p lang="FR-FR">Unknown</p>', 'lang="EN-US"');
        expect(lang('Unknown')).toBe('');
        configure((value, tag) => (tag == 'p' ? null : value));
        run('<p lang="FR-FR">Inherited</p>', 'lang="EN-US"');
        expect(lang('Inherited')).toBe('EN-US');
    });

    it('uses late policy changes and honors disabled language parsers', () => {
        configure(undefined, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.attributeSanitizers.lang = () => 'DE-DE';
            }
        });
        run('<p lang="FR-FR">Local</p><p>Inherited</p>', 'lang="EN-US"');
        expect(['Local', 'Inherited'].map(lang)).toEqual(['DE-DE', 'DE-DE']);
        configure(undefined, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.language = null;
            }
        });
        run('<p lang="FR-FR">Disabled</p>', 'lang="EN-US"');
        expect(lang('Disabled')).toBeNull();
    });

    it('rejects unsafe source and callback values while accepting standard empty attributes', () => {
        run('<p lang="javascript:bad">Unsafe</p><p lang="">Unknown</p>');
        expect(lang('Unsafe')).toBeNull();
        expect(lang('Unknown')).toBe('');
        configure(() => 'javascript:bad');
        run('<p lang="FR-FR">Unsafe</p>', 'lang="EN-US"');
        expect(lang('Unsafe')).toBeNull();
    });

    it('preserves generic general scopes and inherited cell language', () => {
        run(
            '<abbr lang="FR-FR">Outer <abbr lang="">Unknown <span lang="DE-DE">Inner</span></abbr> Restored</abbr><table><tr><td lang="JA-JP">Cell</td></tr></table>'
        );
        expect(['Outer', 'Unknown', 'Inner', 'Restored', 'Cell'].map(lang)).toEqual([
            'FR-FR',
            '',
            'DE-DE',
            'FR-FR',
            'JA-JP',
        ]);
    });

    it('gets and clears language inherited through general elements', () => {
        run(
            '<p><abbr lang="FR-FR">GeneralSource</abbr></p><p><abbr>BodySource</abbr></p>',
            'lang="EN-US"'
        );
        expect(lang('BodySource')).toBe('EN-US');
        select('GeneralSource');
        expect(getFormatState(editor).lang).toBe('FR-FR');
        clearFormat(editor);
        expect(element('GeneralSource').matches(':lang(fr)')).toBeFalse();
        select('BodySource');
        expect(getFormatState(editor).lang).toBe('EN-US');
        configure((value, tag) => (tag == 'span' ? null : value));
        run('<p><abbr lang="FR-FR">Retained <span lang="DE-DE">RejectedOverride</span></abbr></p>');
        expect(element('RejectedOverride').matches(':lang(fr)')).toBeTrue();
        expect(root.querySelector('span[lang]')).toBeNull();
    });

    it('isolates marker language from list body language', () => {
        paste(editor, {
            ...wordLanguageClipboard,
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document"><style>@list l0:level1{mso-level-number-format:alpha-lower;mso-level-start-at:3}</style></head><body><!--StartFragment--><p style="mso-list:l0 level1 lfo1"><span lang="FR-FR" style="mso-list:Ignore">c.<span>&nbsp;</span></span>Body</p><p>End guard</p><!--EndFragment--></body></html>',
        });
        expect(root.querySelectorAll('li').length).toBe(1);
        expect(element('Body').matches(':lang(fr)')).toBeFalse();
        expect(lang('Body')).toBe('');
        expect(root.querySelector('ol')!.getAttribute('start')).toBe('3');
    });

    it('preserves source language on merge paste but does not apply it to plain text', () => {
        paste(editor, { ...wordLanguageClipboard }, 'mergeFormat');
        expect(['French', 'Unknown', 'BodyFallback'].map(lang)).toEqual(['FR-FR', '', 'EN-US']);
        undo(editor);
        paste(editor, { ...wordLanguageClipboard, text: 'Plain' }, 'asPlainText');
        expect(element('Plain').matches(':lang(fr)')).toBeFalse();
        expect(element('Plain').matches(':lang(en)')).toBeFalse();
    });
});
