import { applySegmentFormat } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    addSegment,
    cloneModel,
    contentModelToDom,
    createEntity,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordBookmarkNamespaceClipboard } from './htmlTemplates/wordBookmarkNamespaceClipboard';
import type {
    ClipboardData,
    DomToModelOptionForSanitizing,
    IEditor,
    PluginEvent,
} from 'roosterjs-content-model-types';

describe('Word paste bookmark namespace', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-bookmark-namespace');
        root = document.getElementById('word-bookmark-namespace') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function data(html: string): ClipboardData {
        return {
            ...wordBookmarkNamespaceClipboard,
            text: 'Start New Link End',
            rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment--><p>Start</p>${html}<p>End</p><!--EndFragment--></body></html>`,
        };
    }

    function end() {
        const range = document.createRange();
        range.selectNodeContents(root);
        range.collapse(false);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    function seed(html = '<p><a name="DesktopTopic">Existing</a></p>') {
        paste(editor, data(html));
        end();
    }

    function link(text = 'Link') {
        return Array.from(root.querySelectorAll('a[href]')).find(e => e.textContent == text)!;
    }

    function target(anchor = link()) {
        const key = decodeURIComponent(anchor.getAttribute('href')!.slice(1));
        return (
            Array.from(root.querySelectorAll('[id]')).find(e => e.id == key) ||
            Array.from(root.querySelectorAll('a[name]')).find(e => e.getAttribute('name') == key)
        );
    }

    function configure(
        options: Partial<DomToModelOptionForSanitizing>,
        later?: (event: PluginEvent) => void
    ) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: {},
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                    ...options,
                }),
                {
                    getName: () => 'Bookmark policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('rebinds a supplied native bookmark without changing surviving destination references', () => {
        seed('<p><a name="DesktopTopic">Existing</a><a href="#DesktopTopic">Old link</a></p>');
        paste(
            editor,
            data('<p><a href="#DesktopTopic">Link</a><a name="DesktopTopic">New</a></p>')
        );
        expect(target()?.textContent).toBe('New');
        expect(target(link('Old link'))?.textContent).toBe('Existing');
        expect(link().getAttribute('href')).not.toBe('#DesktopTopic');
    });

    it('reserves both source aliases and surviving destination IDs', () => {
        seed('<p id="DesktopTopic_2">ID reservation</p><p><a name="DesktopTopic">Existing</a></p>');
        paste(editor, { ...wordBookmarkNamespaceClipboard });
        expect(target(link('Pasted local link'))?.textContent).toBe('Pasted target');
        expect(link('Pasted local link').getAttribute('href')).toBe('#DesktopTopic_3');
        expect(root.querySelector('a[name="DesktopTopic_1"]')?.textContent).toBe(
            'Reserved source alias'
        );
    });

    it('allocates independently on genuine repeated pastes and leaves clipboard input unchanged', () => {
        seed();
        const source = data(
            '<p><a name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>'
        );
        const raw = source.rawHtml;
        for (let i = 0; i < 3; i++) {
            paste(editor, { ...source });
            end();
        }
        expect(source.rawHtml).toBe(raw);
        const links = Array.from(root.querySelectorAll('a[href]'));
        expect(new Set(links.map(e => e.getAttribute('href'))).size).toBe(3);
        expect(links.every(e => target(e)?.textContent == 'New')).toBeTrue();
    });

    for (const type of ['normal', 'mergeFormat', 'asPlainText'] as const) {
        it(`reuses the pre-paste namespace when changing paste option to ${type}`, () => {
            seed();
            const source = data(
                '<p><a name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>'
            );
            paste(editor, source);
            paste(editor, source, type);
            if (type == 'asPlainText') {
                expect(root.querySelectorAll('a[name]').length).toBe(1);
            } else {
                expect(target()?.textContent).toBe('New');
                expect(link().getAttribute('href')).toBe('#DesktopTopic_1');
                expect(root.querySelectorAll('a[name]').length).toBe(2);
            }
        });
    }

    it('retains noncolliding names and references outside the fragment and external URLs', () => {
        seed('<p><a name="ExistingOnly">Existing</a></p>');
        paste(editor, { ...wordBookmarkNamespaceClipboard });
        expect(link('Pasted local link').getAttribute('href')).toBe('#DesktopTopic');
        expect(target(link('Outside-paste target link'))?.textContent).toBe('Existing');
        expect(link('External control').getAttribute('href')).toBe(
            'https://example.test/doc#DesktopTopic'
        );
    });

    for (const href of ['#A%20B', '#A B', '#%E6%96%87']) {
        it(`resolves encoded or literal source fragments ${href}`, () => {
            const name = decodeURIComponent(href.slice(1));
            seed(`<p><a name="${name}">Existing</a></p>`);
            paste(editor, data(`<p><a name="${name}">New</a><a href="${href}">Link</a></p>`));
            expect(target()?.textContent).toBe('New');
        });
    }

    it('leaves malformed, empty and missing fragments untouched', () => {
        seed();
        paste(
            editor,
            data(
                '<p><a href="#%ZZ">Bad</a><a href="#">Empty</a><a href="#Absent">Missing</a><a name="DesktopTopic">New</a></p>'
            )
        );
        expect(link('Bad').getAttribute('href')).toBe('#%ZZ');
        expect(link('Empty').getAttribute('href')).toBe('#');
        expect(link('Missing').getAttribute('href')).toBe('#Absent');
    });

    it('gives source IDs priority over earlier named anchors', () => {
        seed('<p id="Topic">Existing ID</p>');
        paste(
            editor,
            data(
                '<p><a name="Topic">Named</a></p><p id="Topic">ID target</p><p><a href="#Topic">Link</a></p>'
            )
        );
        expect(target()?.textContent).toBe('ID target');
        expect(link().getAttribute('href')).not.toBe('#Topic');
    });

    it('preserves same-element ID/name aliases and distinct aliases', () => {
        seed('<p id="ID">Existing ID</p><p><a name="Name">Existing name</a></p>');
        paste(
            editor,
            data(
                '<p><a id="ID" name="Name">New</a><a href="#ID">Link</a><a href="#Name">Alias</a></p>'
            )
        );
        expect(target()?.textContent).toBe('New');
        expect(target(link('Alias'))).toBe(target());
    });

    it('keeps equal ID and name aliases equal after remapping', () => {
        seed();
        paste(
            editor,
            data(
                '<p><a id="DesktopTopic" name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>'
            )
        );
        expect(target()?.textContent).toBe('New');
        expect(target()?.id).toBe(target()?.getAttribute('name'));
    });

    it('supports generic ID-only anchors without inventing a named bookmark', () => {
        seed('<p id="OnlyId">Existing ID</p>');
        paste(
            editor,
            data('<p><a id="OnlyId" title="Identity">New</a><a href="#OnlyId">Link</a></p>')
        );
        expect(target()?.textContent).toBe('New');
        expect(target()?.hasAttribute('name')).toBeFalse();
        expect(target()?.getAttribute('title')).toBe('Identity');
    });

    it('resolves ID-before-name priority even without a destination collision', () => {
        paste(
            editor,
            data(
                '<p><a name="Shared">Name target</a></p><p id="Shared">ID target</p><p><a href="#Shared">Link</a></p>'
            )
        );
        expect(target()?.textContent).toBe('ID target');
        expect(root.querySelector('a[name]')?.textContent).toBe('Name target');
    });

    it('does not split a colliding bookmark around formatted runs', () => {
        seed();
        paste(
            editor,
            data(
                '<p><a name="DesktopTopic">One <b>two</b> three</a><a href="#DesktopTopic">Link</a></p>'
            )
        );
        expect(target()?.textContent).toBe('One two three');
        expect(root.querySelectorAll('a[name]').length).toBe(2);
    });

    it('reserves and remaps targets inside nested tables', () => {
        seed('<table><tr><td><a name="DesktopTopic">Existing</a></td></tr></table>');
        paste(
            editor,
            data(
                '<table><tr><td><a name="DesktopTopic">New</a></td></tr></table><p><a href="#DesktopTopic">Link</a></p>'
            )
        );
        expect(target()?.textContent).toBe('New');
    });

    it('keeps literal percent aliases separate from decoded aliases', () => {
        seed('<p><a name="A%20B">Existing literal</a><a name="A B">Existing decoded</a></p>');
        paste(
            editor,
            data(
                '<p><a name="A%20B">Literal</a><a name="A B">Decoded</a><a href="#A%2520B">Link</a><a href="#A%20B">Decoded link</a></p>'
            )
        );
        expect(target()?.textContent).toBe('Literal');
        expect(target(link('Decoded link'))?.textContent).toBe('Decoded');
    });

    it('restores the original namespace after undoing and redoing paste', () => {
        seed();
        paste(
            editor,
            data('<p><a name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>')
        );
        expect(target()?.textContent).toBe('New');
        undo(editor);
        expect(root.querySelectorAll('a[name]').length).toBe(1);
        redo(editor);
        expect(target()?.textContent).toBe('New');
        expect(root.querySelectorAll('a[name]').length).toBe(2);
    });

    it('binds duplicate source names to the first supplied target', () => {
        seed();
        paste(
            editor,
            data(
                '<p><a name="DesktopTopic">First</a></p><p><a name="DesktopTopic">Second</a></p><p><a href="#DesktopTopic">Link</a></p>'
            )
        );
        expect(target()?.textContent).toBe('First');
        const names = Array.from(root.querySelectorAll('a[name]')).map(e => e.getAttribute('name'));
        expect(new Set(names).size).toBe(names.length);
    });

    it('does not reserve targets wholly replaced by the selection', () => {
        seed();
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        paste(
            editor,
            data('<p><a name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>')
        );
        expect(target()?.textContent).toBe('New');
        expect(link().getAttribute('href')).toBe('#DesktopTopic');
    });

    it('reserves a partially selected surviving target', () => {
        seed();
        const text = root.querySelector('a')!.firstChild!;
        const range = document.createRange();
        range.setStart(text, 1);
        range.setEnd(text, 3);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        paste(
            editor,
            data('<p><a name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>')
        );
        expect(target()?.textContent).toBe('New');
        expect(link().getAttribute('href')).not.toBe('#DesktopTopic');
    });

    it('preserves empty bookmarks and a formatted bookmark as one destination', () => {
        seed();
        paste(
            editor,
            data(
                '<p><a name="DesktopTopic"></a>Empty target<a href="#DesktopTopic">Link</a></p><p><a name="Other">One <b>two</b> three</a></p>'
            )
        );
        expect(target()).toBeDefined();
        expect(link().getAttribute('href')).not.toBe('#DesktopTopic');
        expect(root.querySelectorAll('a[name="Other"]').length).toBe(1);
    });

    it('does not recreate policy-removed targets or rewrite their references', () => {
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.link = (
                    format,
                    element,
                    context,
                    style
                ) => {
                    context.defaultFormatParsers.link(format, element, context, style);
                    delete format.name;
                };
            }
        });
        seed();
        paste(
            editor,
            data('<p><a name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>')
        );
        expect(root.querySelector('a[name]')).toBeNull();
        expect(link().getAttribute('href')).toBe('#DesktopTopic');
    });

    it('uses the post-policy names and references', () => {
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.link = (
                    format,
                    element,
                    context,
                    style
                ) => {
                    context.defaultFormatParsers.link(format, element, context, style);
                    if (format.name) {
                        format.name = 'Policy';
                    }
                    if (format.href) {
                        format.href = '#Policy';
                    }
                };
            }
        });
        seed();
        paste(
            editor,
            data('<p><a name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>')
        );
        expect(target()?.textContent).toBe('New');
        expect(link().getAttribute('href')).toBe('#Policy_1');
    });

    it('honors custom link processors that remove the target', () => {
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.processorOverride.a = (group, element, context) =>
                    context.elementProcessors.child(group, element, context);
            }
        });
        seed();
        paste(editor, { ...wordBookmarkNamespaceClipboard });
        expect(root.querySelector('a')).toBeNull();
        expect(root.textContent).toContain('Pasted target');
    });

    it('reserves source aliases and remaps local references in custom entity DOM', () => {
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.processorOverride.span = (group, element) =>
                    addSegment(group, createEntity(element.cloneNode(true) as HTMLElement));
            }
        });
        seed();
        paste(
            editor,
            data(
                '<p><span id="DesktopTopic_1">Reserved entity</span><a name="DesktopTopic">New</a><span><a href="#DesktopTopic">Link</a></span></p>'
            )
        );
        expect(target()?.textContent).toBe('New');
        expect(link().getAttribute('href')).toBe('#DesktopTopic_2');
        expect(root.querySelector('[id="DesktopTopic_1"]')?.textContent).toBe('Reserved entity');
    });

    it('reconciles ID and name aliases supplied by an editable General scope', () => {
        configure({ attributeSanitizers: { id: true, name: true } });
        seed('<p><a name="DesktopTopic">Existing</a><a href="#DesktopTopic">Old link</a></p>');
        paste(
            editor,
            data(
                '<p><a dir="rtl" id="DesktopTopic" name="DesktopTopic">New <b>target</b></a><a href="#DesktopTopic">Link</a></p>'
            )
        );
        expect(target()?.textContent).toBe('New target');
        expect(target()?.id).toBe(target()?.getAttribute('name'));
        expect(target()?.getAttribute('dir')).toBe('rtl');
        expect(target(link('Old link'))?.textContent).toBe('Existing');
    });

    it('uses the editor custom DOM creator without modifying its supplied document', () => {
        seed();
        const source = data(
            '<p><a name="DesktopTopic">New</a><a href="#DesktopTopic">Link</a></p>'
        );
        const doc = new DOMParser().parseFromString(source.rawHtml!, 'text/html');
        const original = doc.body.innerHTML;
        spyOn(editor, 'getDOMCreator').and.returnValue({
            isBypassed: true,
            htmlToDOM: () => doc.cloneNode(true) as Document,
        });
        paste(editor, source);
        expect(target()?.textContent).toBe('New');
        expect(doc.body.innerHTML).toBe(original);
    });

    it('keeps model/render/format/undo/export identity after collision', () => {
        seed();
        paste(
            editor,
            data('<p><a name="DesktopTopic">New target</a><a href="#DesktopTopic">Link</a></p>')
        );
        const href = link().getAttribute('href');
        const text = target()!.firstChild!;
        const range = document.createRange();
        range.setStart(text, 1);
        range.setEnd(text, 3);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        applySegmentFormat(editor, { fontWeight: 'bold' });
        expect(target()?.textContent).toBe('New target');
        expect(link().getAttribute('href')).toBe(href);
        undo(editor);
        redo(editor);
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean'), {
                includeCachedElement: false,
            }),
            createModelToDomContext()
        );
        expect(output.querySelector(`a[href="${href}"]`)).not.toBeNull();
        expect(output.querySelectorAll('a[name]').length).toBe(2);
        expect(target()?.textContent).toBe('New target');
        expect(href).not.toBe('#DesktopTopic');
    });
});
