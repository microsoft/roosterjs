import { toggleBold } from 'roosterjs-content-model-api';
import {
    cloneModelForPaste,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordBodyLinkColorClipboard } from './htmlTemplates/wordBodyLinkColorClipboard';
import type {
    ContentModelDocument,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word BODY default hyperlink color', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-body-link-color');
        root = document.getElementById('word-body-link-color') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function link() {
        return root.querySelector('a')!;
    }

    function color() {
        return getComputedStyle(link().querySelector('span') || link()).color;
    }

    function pasteLink(body = 'link="#c00000"', style = '', head = '', word = true) {
        paste(editor, {
            ...wordBodyLinkColorClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body ' +
                body +
                '><!--StartFragment--><p style="color:#222222"><a href="https://example.invalid/default" style="' +
                style +
                '">Source-default hyperlink</a></p><p>End guard</p><!--EndFragment--></body></html>',
        });
    }

    function exportHtml(model: ContentModelDocument = editor.getContentModelCopy('clean')) {
        const container = document.createElement('div');
        contentModelToDom(document, container, model, createModelToDomContext());
        return container.innerHTML;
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
                    getName: () => 'Live hyperlink policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('retains the supplied default and explicit controls in the canonical fixture', () => {
        paste(editor, wordBodyLinkColorClipboard);
        const colors = Array.from(root.querySelectorAll('a')).map(
            a => getComputedStyle(a.querySelector('span') || a).color
        );
        expect(colors).toEqual([
            'rgb(192, 0, 0)',
            'rgb(0, 102, 204)',
            // Pre-existing inherit conversion limitation, not a passing #222222 control.
            'rgb(0, 0, 238)',
            'rgb(112, 48, 160)',
        ]);
        expect(root.textContent).toContain('Ordinary text control');
    });

    [
        ['#c00000', 'rgb(192, 0, 0)'],
        ['red', 'rgb(255, 0, 0)'],
        ['#0c0', 'rgb(0, 204, 0)'],
        ['rgb(30, 60, 90)', 'rgb(30, 60, 90)'],
    ].forEach(([input, expected]) => {
        it('retains supported supplied color ' + input, () => {
            pasteLink('link="' + input + '"');
            expect(color()).toBe(expected);
            expect(exportHtml()).toContain(input == 'red' ? 'color: red' : expected);
        });
    });

    [
        '',
        'link=""',
        'vlink="#7030a0"',
        'link="not-a-color"',
        'link="var(--missing)"',
        'link="inherit"',
        'link="currentcolor"',
    ].forEach(body => {
        it('does not invent a default for ' + body, () => {
            pasteLink(body);
            expect(color()).toBe('rgb(0, 0, 238)');
        });
    });

    [
        'color:#0066cc',
        'color:inherit',
        'color:initial',
        'color:unset',
        'color:revert',
        'all:initial',
        'all:inherit',
    ].forEach(style => {
        it('never applies the BODY fallback over explicit authority ' + style, () => {
            pasteLink('link="#c00000"', style);
            expect(color()).not.toBe('rgb(192, 0, 0)');
            if (style == 'color:inherit') {
                expect(color()).toBe('rgb(0, 0, 238)');
            }
        });
    });

    it('uses inlined stylesheet color rather than BODY default', () => {
        pasteLink('link="#c00000"', '', '<style>a{color:#0066cc}</style>');
        expect(color()).toBe('rgb(0, 102, 204)');
    });

    it('does not enable the Word fallback for ordinary HTML', () => {
        pasteLink('link="#c00000"', '', '', false);
        expect(color()).toBe('rgb(0, 0, 238)');
    });

    it('honors source BODY link rejection', () => {
        configure({}, { link: false });
        pasteLink();
        expect(color()).toBe('rgb(0, 0, 238)');
    });

    it('honors target color rejection', () => {
        configure({ color: false });
        pasteLink();
        expect(color()).toBe('rgb(0, 0, 238)');
    });

    it('uses the editor-approved DOMCreator for document defaults', () => {
        const creator = editor.getDOMCreator();
        const original = creator.htmlToDOM;
        const parser = spyOn(creator, 'htmlToDOM').and.callFake((html: string) => {
            const parsed = original(html);
            if (parsed.body.hasAttribute('link')) {
                parsed.body.setAttribute('link', '#008000');
            }
            return parsed;
        });
        pasteLink();
        expect(color()).toBe('rgb(0, 128, 0)');
        expect(parser.calls.allArgs().some(args => args[0].includes('link="#c00000"'))).toBe(true);
    });

    it('does not restore a BODY default removed by the editor DOMCreator', () => {
        const creator = editor.getDOMCreator();
        const original = creator.htmlToDOM;
        spyOn(creator, 'htmlToDOM').and.callFake((html: string) => {
            const parsed = original(html);
            parsed.body.removeAttribute('link');
            return parsed;
        });
        pasteLink();
        expect(color()).toBe('rgb(0, 0, 238)');
    });

    it('honors late source and target transformations once per anchor', () => {
        const source = jasmine.createSpy('source').and.callFake((value: string, tag: string) => {
            expect(value).toBe('#c00000');
            expect(tag).toBe('BODY');
            return '#008000';
        });
        const target = jasmine.createSpy('target').and.callFake((value: string, tag: string) => {
            if (tag == 'A') {
                expect(value).toBe('rgb(0, 128, 0)');
                return '#663399';
            }
            return value;
        });
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.attributeSanitizers.link = source;
                event.domToModelOption.styleSanitizers.color = target;
            }
        });
        pasteLink();
        expect(color()).toBe('rgb(102, 51, 153)');
        expect(source).toHaveBeenCalledTimes(1);
        expect(target.calls.allArgs().filter(args => args[1] == 'A').length).toBe(1);
    });

    [null, '', 'not-a-color', 'var(--missing)'].forEach(result => {
        it('honors target rejection or invalid transformation ' + result, () => {
            configure({ color: (_value, tag) => (tag == 'A' ? result : _value) });
            pasteLink();
            expect(color()).toBe('rgb(0, 0, 238)');
        });
    });

    it('uses current source policy for each anchor rather than caching its result', () => {
        let count = 0;
        configure({}, { link: () => (++count == 1 ? '#c00000' : '#008000') });
        paste(editor, {
            ...wordBodyLinkColorClipboard,
            rawHtml: wordBodyLinkColorClipboard.rawHtml!.replace('class="explicit"', ''),
        });
        expect(getComputedStyle(root.querySelectorAll('a')[1]).color).toBe('rgb(0, 128, 0)');
        expect(count).toBe(3);
    });

    it('preserves unrelated raw MSO metadata for subsequent parsers', () => {
        let raw = '';
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.additionalFormatParsers.link = [
                    (_format, element) => {
                        raw = element.getAttribute('style') || '';
                    },
                ];
            }
        });
        pasteLink('link="#c00000"', "mso-ansi-language:EN-US;mso-test:'First;Second'");
        expect(color()).toBe('rgb(192, 0, 0)');
        expect(raw).toContain('mso-ansi-language:EN-US');
        expect(raw).toContain("mso-test:'First;Second'");
    });

    it('retains default color through cloning, export and repaste', () => {
        pasteLink();
        const html = exportHtml(cloneModelForPaste(editor.getContentModelCopy('clean')));
        expect(html).toContain('rgb(192, 0, 0)');
        editor.dispose();
        root.innerHTML = '<p><br></p>';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        paste(editor, { ...wordBodyLinkColorClipboard, rawHtml: html });
        expect(color()).toBe('rgb(192, 0, 0)');
    });

    it('retains color through undo redo and unrelated formatting', () => {
        pasteLink();
        undo(editor);
        expect(root.querySelector('a')).toBeNull();
        redo(editor);
        expect(color()).toBe('rgb(192, 0, 0)');
        const range = document.createRange();
        range.selectNodeContents(link());
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBold(editor);
        expect(color()).toBe('rgb(192, 0, 0)');
        expect(root.querySelector('a b')?.textContent).toBe('Source-default hyperlink');
    });

    it('retains link emphasis when merging source formatting', () => {
        paste(editor, wordBodyLinkColorClipboard, 'mergeFormat');
        expect(color()).toBe('rgb(192, 0, 0)');
        expect(getComputedStyle(root.querySelectorAll('a')[1]).color).toBe('rgb(0, 102, 204)');
    });

    it('does not reintroduce the source default when pasting plain text', () => {
        paste(editor, wordBodyLinkColorClipboard, 'asPlainText');
        expect(root.textContent).toContain('Source-default hyperlink');
        expect(exportHtml()).not.toContain('rgb(192, 0, 0)');
    });
});
