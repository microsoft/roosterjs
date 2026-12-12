import {
    applySegmentFormat,
    clearFormat,
    formatParagraphWithContentModel,
    getFormatState,
    toggleBold,
    toggleBullet,
} from 'roosterjs-content-model-api';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordOverflowWrapClipboard } from './htmlTemplates/wordOverflowWrapClipboard';
import type {
    ContentModelTable,
    EditorPlugin,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word source overflow wrapping', () => {
    let root: HTMLDivElement;
    let editor: IEditor;

    beforeEach(() => {
        root = document.createElement('div');
        root.style.cssText = 'overflow-wrap:normal;word-break:normal';
        document.body.appendChild(root);
        editor = new Editor(root, { plugins: [new PastePlugin()] });
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function insert(rawHtml = wordOverflowWrapClipboard.rawHtml) {
        paste(editor, { ...wordOverflowWrapClipboard, rawHtml });
    }

    function select(element: Node = root) {
        const range = document.createRange();
        range.selectNodeContents(element);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    function paragraphs() {
        return Array.from(root.querySelectorAll<HTMLElement>('td p,td > div'));
    }

    function policies() {
        return paragraphs().map(p => getComputedStyle(p).overflowWrap);
    }

    function configure(plugin: EditorPlugin) {
        editor.dispose();
        editor = new Editor(root, { plugins: [new PastePlugin(), plugin] });
    }

    function policyPlugin(callback: NonNullable<EditorPlugin['onPluginEvent']>): EditorPlugin {
        return {
            getName: () => 'Overflow wrapping policy',
            initialize: () => {},
            dispose: () => {},
            onPluginEvent: callback,
        };
    }

    it('retains BODY inheritance, modern property and explicit legacy normal at equal widths', () => {
        insert();
        expect(policies()).toEqual(['break-word', 'normal', 'break-word', 'break-word']);
        expect(paragraphs().map(p => p.getBoundingClientRect().width)).toEqual([
            120,
            120,
            120,
            120,
        ]);
        expect(paragraphs().map(p => p.getBoundingClientRect().height)).toEqual([72, 24, 72, 48]);
        const model = editor.getContentModelCopy('clean');
        const tables = model.blocks.filter(
            (block): block is ContentModelTable => block.blockType == 'Table'
        );
        const block = tables[0].rows[0].cells[0].blocks[0];
        expect(block.blockType).toBe('Paragraph');
        if (block.blockType == 'Paragraph') {
            expect(block.format.overflowWrap).toBe('break-word');
            expect(block.format.wordBreak).toBe('normal');
        }
    });

    it('keeps a token fitting the next line whole instead of approximating with break-all', () => {
        insert();
        const paragraph = paragraphs()[3];
        const reference = document.createElement('p');
        reference.style.cssText =
            'width:120px;font:12pt Arial;line-height:18pt;margin:0;overflow-wrap:break-word';
        reference.textContent = 'Short NativeToken';
        root.appendChild(reference);
        function tops(p: HTMLElement) {
            const text = document.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode()!;
            const range = document.createRange();
            return Array.from(p.textContent!).map((_, i) => {
                range.setStart(text, i);
                range.setEnd(text, i + 1);
                return range.getBoundingClientRect().top - p.getBoundingClientRect().top;
            });
        }
        expect(tops(paragraph)).toEqual(tops(reference));
        expect(getComputedStyle(paragraph).overflowWrap).toBe('break-word');
        reference.style.wordBreak = 'break-all';
        expect(tops(paragraph)).not.toEqual(tops(reference));
    });

    it('roundtrips a clean clone and fresh generic HTML repaste', () => {
        insert();
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        const text = root.textContent;
        editor.dispose();
        root.textContent = '';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        insert(exported.innerHTML);
        expect(policies()).toEqual(['break-word', 'normal', 'break-word', 'break-word']);
        expect(root.textContent).toBe(text);
    });

    it('retains supplied policy through formatting and undo/redo', () => {
        insert();
        select();
        toggleBold(editor);
        expect(policies()).toEqual(['break-word', 'normal', 'break-word', 'break-word']);
        undo(editor);
        expect(policies()).toEqual(['break-word', 'normal', 'break-word', 'break-word']);
        redo(editor);
        expect(policies()).toEqual(['break-word', 'normal', 'break-word', 'break-word']);
    });

    it('honors alias declaration order, important and stylesheet versus inline precedence', () => {
        insert(
            '<style>p.wrap {word-wrap:break-word}</style><p>Guard</p>' +
                '<p class="wrap" style="overflow-wrap:normal">Inline</p>' +
                '<p style="word-wrap:normal;overflow-wrap:anywhere">Modern last</p>' +
                '<p style="overflow-wrap:anywhere;word-wrap:normal">Legacy last</p>' +
                '<p style="word-wrap:break-word!important;overflow-wrap:normal">Important</p>'
        );
        expect(
            Array.from(root.querySelectorAll('p'))
                .slice(1)
                .map(p => getComputedStyle(p).overflowWrap)
        ).toEqual(['normal', 'anywhere', 'normal', 'break-word']);
    });

    it('honors BODY stylesheet and nested initial, inherit, unset and normal resets', () => {
        insert(
            '<html><head><style>body {word-wrap:break-word}</style></head><body>' +
                '<!--StartFragment--><p>Guard</p><blockquote style="overflow-wrap:anywhere">' +
                '<p style="overflow-wrap:initial">Initial</p><p style="overflow-wrap:inherit">Inherit</p>' +
                '<p style="overflow-wrap:unset">Unset</p><p style="word-wrap:normal">Normal</p>' +
                '</blockquote><p>Body sibling</p><!--EndFragment--></body></html>'
        );
        expect(
            Array.from(root.querySelectorAll('p'))
                .slice(1)
                .map(p => getComputedStyle(p).overflowWrap)
        ).toEqual(['normal', 'anywhere', 'anywhere', 'normal', 'break-word']);
    });

    it('does not inject a native or target policy when the source has none', () => {
        root.style.overflowWrap = 'anywhere';
        insert('<p>Guard</p><p>Ordinary source</p>');
        expect(root.querySelector('[style*="overflow-wrap"]')).toBeNull();
        expect(root.querySelector('[style*="word-wrap"]')).toBeNull();
        expect(getComputedStyle(root.querySelectorAll('p')[1]).overflowWrap).toBe('anywhere');
    });

    it('moves list policy while preserving a child normal reset', () => {
        insert(
            '<p>Guard</p><ul><li style="overflow-wrap:break-word">' +
                '<p style="overflow-wrap:normal">Child</p></li></ul>'
        );
        const child = root.querySelector('li p')!;
        expect(getComputedStyle(child).overflowWrap).toBe('normal');
        select(child);
        toggleBullet(editor);
        expect(root.querySelector('li')).toBeNull();
        const paragraph = Array.from(root.querySelectorAll('p')).find(
            p => p.textContent == 'Child'
        )!;
        expect(paragraph.style.overflowWrap).toBe('normal');
        toggleBullet(editor);
        expect(getComputedStyle(root.querySelector('li')!).overflowWrap).toBe('normal');
    });

    it('clears selected paragraph and list policies without restoring inherited wrapping', () => {
        insert(
            '<p>Guard</p><p style="word-wrap:break-word">Paragraph</p>' +
                '<ul><li style="overflow-wrap:anywhere">List</li></ul>'
        );
        expect(root.querySelector('[style*="overflow-wrap"]')).not.toBeNull();
        const text = root.textContent;
        select();
        clearFormat(editor);
        expect(root.querySelector('[style*="overflow-wrap"]')).toBeNull();
        expect(root.textContent).toBe(text);
        undo(editor);
        expect(root.querySelector('[style*="overflow-wrap"]')).not.toBeNull();
    });

    ['source', 'live'].forEach(channel => {
        ['word-wrap', 'overflow-wrap'].forEach(property => {
            [false, 'normal'].forEach(result => {
                it('honors ' + channel + ' ' + property + ' sanitizer ' + result, () => {
                    const sanitizer: ValueSanitizer = result === false ? false : () => 'normal';
                    editor.dispose();
                    editor = new Editor(root, {
                        plugins: [
                            new PastePlugin(
                                undefined,
                                channel == 'source'
                                    ? {
                                          styleSanitizers: { [property]: sanitizer },
                                          attributeSanitizers: {},
                                          additionalAllowedTags: [],
                                          additionalDisallowedTags: [],
                                      }
                                    : undefined
                            ),
                            policyPlugin(event => {
                                if (channel == 'live' && event.eventType == 'beforePaste') {
                                    event.domToModelOption.styleSanitizers[property] = sanitizer;
                                }
                            }),
                        ],
                    });
                    insert();
                    expect(policies()).toEqual(Array(4).fill('normal'));
                });
            });
        });
    });

    [false, 'overflow-wrap:normal'].forEach(result => {
        it('honors style attribute rejection or transformation ' + result, () => {
            configure(
                policyPlugin(event => {
                    if (event.eventType == 'beforePaste') {
                        event.domToModelOption.attributeSanitizers.style =
                            result === false ? false : () => 'overflow-wrap:normal';
                    }
                })
            );
            insert();
            expect(policies()).toEqual(Array(4).fill('normal'));
        });
    });

    [null, 'normal'].forEach(value => {
        it('honors a parser override ' + value, () => {
            configure(
                policyPlugin(event => {
                    if (event.eventType == 'beforePaste') {
                        event.domToModelOption.formatParserOverride.overflowWrap =
                            value === null
                                ? null
                                : format => {
                                      format.overflowWrap = 'normal';
                                  };
                    }
                })
            );
            insert();
            expect(policies()).toEqual(Array(4).fill('normal'));
        });
    });

    it('rechecks inherited BODY policy on emitted paragraphs', () => {
        configure(
            policyPlugin(event => {
                if (event.eventType == 'beforePaste') {
                    event.domToModelOption.styleSanitizers['overflow-wrap'] = (value, tag) =>
                        tag == 'p' ? 'normal' : value;
                }
            })
        );
        insert();
        expect(policies()).toEqual(Array(4).fill('normal'));
    });

    it('keeps plain text destination defaults and source block policy for merge format', () => {
        root.style.overflowWrap = 'anywhere';
        paste(editor, { ...wordOverflowWrapClipboard }, 'asPlainText');
        expect(root.querySelector('[style*="overflow-wrap"]')).toBeNull();
        select();
        paste(editor, { ...wordOverflowWrapClipboard }, 'mergeFormat');
        expect(policies()).toEqual(['break-word', 'normal', 'break-word', 'break-word']);
        expect(root.style.overflowWrap).toBe('anywhere');
    });

    it('gets and applies paragraph policy without making segment-only painter change it', () => {
        insert();
        select(paragraphs()[0]);
        expect(getFormatState(editor).overflowWrap).toBe('break-word');
        applySegmentFormat(editor, { fontWeight: 'bold' });
        expect(getFormatState(editor).overflowWrap).toBe('break-word');
        expect(paragraphs()[0].querySelector('b')).not.toBeNull();
        formatParagraphWithContentModel(editor, 'resetOverflowWrap', paragraph => {
            paragraph.format.overflowWrap = 'normal';
        });
        expect(getFormatState(editor).overflowWrap).toBe('normal');
        expect(paragraphs()[0].getBoundingClientRect().height).toBe(24);
        undo(editor);
        expect(getFormatState(editor).overflowWrap).toBe('break-word');
        select();
        expect(getFormatState(editor).overflowWrap).toBeUndefined();
    });

    it('rejects invalid sanitizer replacements instead of recovering inherited values', () => {
        configure(
            policyPlugin(event => {
                if (event.eventType == 'beforePaste') {
                    event.domToModelOption.styleSanitizers['overflow-wrap'] = () =>
                        'break-word;color:red';
                }
            })
        );
        insert();
        expect(policies()).toEqual(Array(4).fill('normal'));
        expect(root.querySelector('[style*="overflow-wrap"]')).toBeNull();
    });

    it('does not let a style attribute transform restore a blocked alias', () => {
        configure(
            policyPlugin(event => {
                if (event.eventType == 'beforePaste') {
                    event.domToModelOption.attributeSanitizers.style = () => 'word-wrap:break-word';
                    event.domToModelOption.styleSanitizers['overflow-wrap'] = false;
                }
            })
        );
        insert();
        expect(policies()).toEqual(Array(4).fill('normal'));
        expect(root.querySelector('[style*="overflow-wrap"]')).toBeNull();
    });

    it('clears a whole paragraph inside a wrapping cell without changing its siblings', () => {
        insert();
        select(paragraphs()[0]);
        clearFormat(editor);
        expect(policies()).toEqual(['normal', 'normal', 'break-word', 'break-word']);
        undo(editor);
        expect(policies()).toEqual(['break-word', 'normal', 'break-word', 'break-word']);
    });

    it('retains BODY wrapping through synthesized Word lists', () => {
        insert(
            '<html><head><meta name="ProgId" content="Word.Document"></head>' +
                '<body style="word-wrap:break-word"><!--StartFragment--><p>Guard</p>' +
                '<p style="mso-list:l0 level1 lfo1">LongUnbrokenWordInList</p>' +
                '<!--EndFragment--></body></html>'
        );
        const text = root.querySelector('li')!.lastElementChild || root.querySelector('li')!;
        expect(getComputedStyle(text).overflowWrap).toBe('break-word');
    });

    it('lets a source list container reset BODY wrapping for its descendants only', () => {
        insert(
            '<html><body style="word-wrap:break-word"><!--StartFragment--><p>Guard</p>' +
                '<ul style="overflow-wrap:normal"><li>List reset</li></ul>' +
                '<p>Body sibling</p><!--EndFragment--></body></html>'
        );
        expect(getComputedStyle(root.querySelector('li')!).overflowWrap).toBe('normal');
        expect(getComputedStyle(root.querySelector('ul')!.nextElementSibling!).overflowWrap).toBe(
            'break-word'
        );
    });
});
