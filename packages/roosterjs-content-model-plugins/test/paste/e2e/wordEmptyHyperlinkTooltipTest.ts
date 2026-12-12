import { clearFormat, toggleBold } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordEmptyHyperlinkTooltipClipboard } from './htmlTemplates/wordEmptyHyperlinkTooltipClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word empty hyperlink tooltip', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-empty-link-title');
        root = document.getElementById('word-empty-link-title') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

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

    function title(text: string, container: HTMLElement = root) {
        return element(text, container).closest('[title]')?.getAttribute('title') ?? null;
    }

    function link(text: string, container: HTMLElement = root) {
        return element(text, container).closest('a')!;
    }

    function run(html: string, word = true) {
        paste(editor, {
            ...wordEmptyHyperlinkTooltipClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }</head><body><!--StartFragment-->${html}<p>End guard</p><!--EndFragment--></body></html>`,
        });
    }

    function configure(titlePolicy?: ValueSanitizer, later?: (event: PluginEvent) => void) {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: titlePolicy === undefined ? {} : { title: titlePolicy },
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Live link title policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    function expectCanonical(container: HTMLElement = root) {
        expect(title('1', container)).toBe('');
        expect(title('Absent-title link', container)).toBe('Table context tooltip');
        expect(link('Absent-title link', container).hasAttribute('title')).toBeFalse();
        expect(title('Named tooltip link', container)).toBe('Link-specific tip');
        expect(title('5', container)).toBe('');
        expect(title('Override', container)).toBe('Nested tip');
        ['Linked text', 'continued text', 'final text'].forEach(text => {
            expect(title(text, container)).toBe('Outer link tooltip');
        });
        ['Linked text', '5', 'continued text', 'Override', 'final text'].forEach(text => {
            expect(link(text, container).getAttribute('href')).toBe(
                'https://example.invalid/nested'
            );
            expect(link(text, container).getAttribute('target')).toBe('_blank');
        });
        expect(title('Footnote body', container)).toBe('');
    }

    it('retains both native reference shapes and surrounding link identity', () => {
        paste(editor, wordEmptyHyperlinkTooltipClipboard);
        expectCanonical();
    });

    [true, false].forEach(word => {
        it('distinguishes absent, empty and nested nonempty titles, Word=' + word, () => {
            run(
                '<p><a href="/target" target="_self" title="Outer">Before<span title="">Reset<span title="Inner">Override</span>Still reset</span>After<span>Inherited</span></a></p>',
                word
            );
            expect(
                ['Before', 'Reset', 'Override', 'Still reset', 'After', 'Inherited'].map(text =>
                    title(text)
                )
            ).toEqual(['Outer', '', 'Inner', '', 'Outer', 'Outer']);
            ['Before', 'Reset', 'Override', 'Still reset', 'After', 'Inherited'].forEach(text => {
                expect(link(text).getAttribute('href')).toBe('/target');
                expect(link(text).getAttribute('target')).toBe('_self');
            });
        });
    });

    it('does not create links from title-only A or unlinked SPAN elements', () => {
        run('<p><a title="">Title only</a><span title="">Unlinked</span></p>');
        expect(root.querySelector('a')).toBeNull();
        expect(root.textContent).toContain('Title onlyUnlinked');
    });

    it('does not invoke configured anchor identity parsers on nested SPAN elements', () => {
        editor.dispose();
        const tags: string[] = [];
        editor = new Editor(root, {
            plugins: [new PastePlugin()],
            defaultDomToModelOptions: {
                formatParserOverride: {
                    link: (format, source) => {
                        tags.push(source.tagName);
                        format.href = source.getAttribute('href') || undefined;
                        format.anchorTitle = source.getAttribute('title') ?? undefined;
                    },
                },
            },
        });
        run('<p><a href="/target" title="Outer">Before<span title="">Reset</span>After</a></p>');
        expect(title('Reset')).toBe('');
        expect(link('Reset').getAttribute('href')).toBe('/target');
        expect(tags.length).toBeGreaterThan(0);
        expect(tags.every(tag => tag == 'A')).toBeTrue();
    });

    it('honors a disabled destination link parser without inventing title-only links', () => {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [new PastePlugin()],
            defaultDomToModelOptions: { formatParserOverride: { link: null } },
        });
        run('<p><a href="/target" title="Outer">Before<span title="">Reset</span>After</a></p>');
        expect(root.querySelector('a')).toBeNull();
        expect(root.textContent).toContain('BeforeResetAfter');
    });

    it('honors a destination override disabling nested title parsing', () => {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [new PastePlugin()],
            defaultDomToModelOptions: { formatParserOverride: { linkTitle: null } },
        });
        run('<p><a href="/target" title="Outer">Before<span title="">Reset</span>After</a></p>');
        expect(title('Reset')).toBe('Outer');
        expect(link('Reset').getAttribute('href')).toBe('/target');
    });

    it('honors rejection of title attributes on actual links and nested references', () => {
        configure(false);
        paste(editor, wordEmptyHyperlinkTooltipClipboard);
        ['1', 'Named tooltip link', '5', 'Override', 'Linked text'].forEach(text => {
            expect(link(text).hasAttribute('title')).toBeFalse();
        });
    });

    it('honors live source SPAN rejection without losing the outer tooltip', () => {
        configure(undefined, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.attributeSanitizers.title = (value, tag) =>
                    tag == 'SPAN' ? null : value;
            }
        });
        paste(editor, wordEmptyHyperlinkTooltipClipboard);
        expect(title('1')).toBe('');
        expect(title('5')).toBe('Outer link tooltip');
        expect(title('Override')).toBe('Outer link tooltip');
    });

    it('honors destination A rejection after source SPAN acceptance', () => {
        configure((value, tag) => (tag == 'A' ? null : value));
        paste(editor, wordEmptyHyperlinkTooltipClipboard);
        expect(link('5').hasAttribute('title')).toBeFalse();
        expect(link('Override').hasAttribute('title')).toBeFalse();
        expect(link('1').hasAttribute('title')).toBeFalse();
    });

    it('applies live source and destination transformations in order', () => {
        configure(undefined, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.attributeSanitizers.title = (value, tag) =>
                    tag == 'SPAN' ? 'Source:' + value : tag == 'A' ? 'Destination:' + value : value;
            }
        });
        paste(editor, wordEmptyHyperlinkTooltipClipboard);
        expect(title('1')).toBe('Destination:');
        expect(title('5')).toBe('Destination:Source:');
        expect(title('Override')).toBe('Destination:Source:Nested tip');
        expect(title('Linked text')).toBe('Destination:Outer link tooltip');
    });

    it('retains an empty title produced by a sanitizer without inventing absent attributes', () => {
        configure(() => '');
        run('<p><a href="/a" title="Nonempty">Empty</a><a href="/b">Absent</a></p>');
        expect(title('Empty')).toBe('');
        expect(link('Absent').hasAttribute('title')).toBeFalse();
    });

    it('does not resurrect a rejected source value with a destination transformation', () => {
        configure((value, tag) =>
            tag == 'SPAN'
                ? 'javascript:rejected'
                : value == 'javascript:rejected'
                ? 'Restored'
                : value
        );
        run('<p><a href="/target" title="Outer">Before<span title="">Reset</span>After</a></p>');
        expect(title('Reset')).toBe('Outer');
        expect(link('Reset').getAttribute('href')).toBe('/target');
    });

    it('rejects unsafe destination transformations and preserves absent source titles', () => {
        configure((value, tag) => (tag == 'A' ? 'javascript:rejected' : value));
        run(
            '<p><a href="/target" title="Outer">Before<span title="">Reset</span><span>Absent</span></a></p>'
        );
        expect(link('Before').hasAttribute('title')).toBeFalse();
        expect(link('Reset').hasAttribute('title')).toBeFalse();
        expect(link('Absent').hasAttribute('title')).toBeFalse();
    });

    it('keeps accepted href target and relationship attributes under nested title resets', () => {
        run(
            '<p><a href="/target" target="_blank" rel="noopener" title="Outer">Before<span href="/wrong" target="_self" name="wrong" title="">Reset</span>After</a></p>'
        );
        expect(title('Reset')).toBe('');
        ['Before', 'Reset', 'After'].forEach(text => {
            expect(link(text).getAttribute('href')).toBe('/target');
            expect(link(text).getAttribute('target')).toBe('_blank');
            expect(link(text).getAttribute('rel')).toBe('noopener');
            expect(link(text).hasAttribute('name')).toBeFalse();
        });
    });

    it('retains resets through uncached model cloning, HTML export and fresh repaste', () => {
        paste(editor, wordEmptyHyperlinkTooltipClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        expectCanonical(exported);
        editor.dispose();
        root.innerHTML = '<p><br></p>';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        run(exported.innerHTML, false);
        expectCanonical();
    });

    it('retains link title semantics through formatting, clearing and undo redo', () => {
        editor.focus();
        run(
            '<p><a href="/target" title="Outer">Before<span title="" style="color:red">Selected</span>After</a></p>'
        );
        undo(editor);
        expect(root.textContent).not.toContain('Selected');
        redo(editor);
        expect(title('Selected')).toBe('');
        const range = document.createRange();
        range.selectNodeContents(element('Selected'));
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBold(editor);
        expect(title('Selected')).toBe('');
        clearFormat(editor);
        expect(title('Selected')).toBe('');
        expect(link('Selected').getAttribute('href')).toBe('/target');
        expect(element('Selected').style.color).not.toBe('red');
        undo(editor);
        redo(editor);
        expect(title('Selected')).toBe('');
        expect(title('Before')).toBe('Outer');
        expect(title('After')).toBe('Outer');
    });

    it('retains tooltip resets for merge-format paste but adds no links to plain text', () => {
        paste(editor, wordEmptyHyperlinkTooltipClipboard, 'mergeFormat');
        expect(title('1')).toBe('');
        expect(title('5')).toBe('');
        undo(editor);
        paste(editor, { ...wordEmptyHyperlinkTooltipClipboard, text: 'Plain text' }, 'asPlainText');
        expect(root.querySelector('a')).toBeNull();
        expect(root.textContent).toContain('Plain text');
    });
});
