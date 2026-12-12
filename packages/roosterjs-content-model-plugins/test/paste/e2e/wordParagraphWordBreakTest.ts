import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { clearFormat, toggleBold, toggleBullet } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordParagraphWordBreakClipboard } from './htmlTemplates/wordParagraphWordBreakClipboard';
import type { ContentModelTable, IEditor, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word paragraph word-breaking policy', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const policies = ['break-all', 'normal', 'keep-all'];

    beforeEach(() => {
        root = document.createElement('div');
        document.body.appendChild(root);
        editor = new Editor(root, { plugins: [new PastePlugin()] });
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function pasteHtml(rawHtml = wordParagraphWordBreakClipboard.rawHtml) {
        paste(editor, { ...wordParagraphWordBreakClipboard, rawHtml });
    }

    function checkPolicies(container: HTMLElement = root) {
        expect(
            Array.from(container.querySelectorAll('td > p, td > div')).map(
                p => (p as HTMLElement).style.wordBreak
            )
        ).toEqual(policies);
        expect(container.querySelector('wbr')).toBeNull();
    }

    policies.forEach((policy, index) => {
        it('retains ' + policy + ' in the model and matches an identical DOM-built table', () => {
            pasteHtml();
            const table = root.querySelectorAll('table')[index];
            const paragraph = table.querySelector('p')!;
            const model = editor.getContentModelCopy('clean');
            const tables = model.blocks.filter(
                (block): block is ContentModelTable => block.blockType == 'Table'
            );
            const block = tables[index].rows[0].cells[0].blocks[0];
            expect(block.blockType).toBe('Paragraph');
            if (block.blockType == 'Paragraph') {
                expect(block.format.wordBreak).toBe(policy);
            }
            expect(paragraph.style.wordBreak).toBe(policy);

            const reference = document.createElement('table');
            reference.cellSpacing = '0';
            reference.cellPadding = '0';
            reference.style.cssText = 'border-collapse:collapse;width:90pt';
            const cell = reference.insertRow().insertCell();
            cell.width = '120';
            cell.style.cssText = 'width:90pt;padding:0;border:1px solid #444';
            const supplied = document.createElement('p');
            supplied.style.cssText =
                'font-family:Arial;font-size:12pt;line-height:18pt;margin:0;word-break:' + policy;
            supplied.textContent =
                index == 2
                    ? '漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字漢字'
                    : 'ExtraordinaryLongUnbrokenWordForNativeParagraph';
            cell.appendChild(supplied);
            document.body.appendChild(reference);
            try {
                expect(paragraph.textContent).toBe(supplied.textContent);
                expect(table.getBoundingClientRect().width).toBe(
                    reference.getBoundingClientRect().width
                );
                expect(paragraph.getBoundingClientRect().height).toBe(
                    supplied.getBoundingClientRect().height
                );
            } finally {
                reference.remove();
            }
        });
    });

    it('roundtrips clean model, clone, HTML and repaste without changing characters', () => {
        pasteHtml();
        const text = root.textContent;
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        checkPolicies(exported);
        expect(exported.textContent).toBe(text);
        undo(editor);
        pasteHtml(exported.innerHTML);
        checkPolicies();
        expect(root.textContent).toBe(text);
    });

    it('retains policy through formatting and undo/redo', () => {
        pasteHtml();
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBold(editor);
        checkPolicies();
        undo(editor);
        checkPolicies();
        redo(editor);
        checkPolicies();
    });

    it('honors stylesheet policy and inline normal priority', () => {
        pasteHtml(
            '<html><head><meta name="ProgId" content="Word.Document">' +
                '<style>p.policy {word-break:break-all}</style></head><body>' +
                '<p>Start guard</p><p class="policy">Class policy</p>' +
                '<p class="policy" style="word-break:normal">Normal reset</p></body></html>'
        );
        const paragraphs = root.querySelectorAll('p');
        expect(paragraphs[1].style.wordBreak).toBe('break-all');
        expect(paragraphs[2].style.wordBreak).toBe('normal');
    });

    it('retains container inheritance, nested normal reset and sibling isolation', () => {
        pasteHtml(
            '<p>Start guard</p><blockquote style="word-break:keep-all">' +
                '<p>Inherited policy</p><p style="word-break:normal">Reset policy</p>' +
                '<p>Inherited sibling</p></blockquote><p>Outside sibling</p>' +
                '<table><tr><td style="word-break:break-all"><p style="word-break:normal">' +
                'Cell reset</p></td></tr></table>'
        );
        const paragraphs = root.querySelectorAll('p');
        expect(getComputedStyle(paragraphs[1]).wordBreak).toBe('keep-all');
        expect(getComputedStyle(paragraphs[2]).wordBreak).toBe('normal');
        expect(getComputedStyle(paragraphs[3]).wordBreak).toBe('keep-all');
        expect(getComputedStyle(paragraphs[4]).wordBreak).toBe('normal');
        expect(root.querySelector('td')!.style.wordBreak).toBe('break-all');
        expect(getComputedStyle(root.querySelector('td p')!).wordBreak).toBe('normal');
    });

    it('preserves ordinary non-Word paragraph policy', () => {
        pasteHtml(wordParagraphWordBreakClipboard.rawHtml.replace(/<meta[^>]+>/g, ''));
        checkPolicies();
    });

    ['source', 'live'].forEach(policy => {
        [false, 'normal'].forEach(result => {
            it('honors ' + policy + ' word-break sanitizer ' + result, () => {
                editor.dispose();
                const sanitizer: ValueSanitizer = result === false ? false : () => 'normal';
                editor = new Editor(root, {
                    plugins: [
                        new PastePlugin(
                            undefined,
                            policy == 'source'
                                ? {
                                      styleSanitizers: { 'word-break': sanitizer },
                                      attributeSanitizers: {},
                                      additionalAllowedTags: [],
                                      additionalDisallowedTags: [],
                                  }
                                : undefined
                        ),
                        {
                            getName: () => 'Live word-break policy',
                            initialize: () => {},
                            dispose: () => {},
                            onPluginEvent: event => {
                                if (policy == 'live' && event.eventType == 'beforePaste') {
                                    event.domToModelOption.styleSanitizers[
                                        'word-break'
                                    ] = sanitizer;
                                }
                            },
                        },
                    ],
                });
                pasteHtml();
                expect(
                    Array.from(root.querySelectorAll('td p')).map(
                        p => (p as HTMLElement).style.wordBreak
                    )
                ).toEqual(policies.map(() => (result === false ? '' : 'normal')));
            });
        });
    });

    [undefined, 'keep-all'].forEach(wordBreak => {
        it('honors a parser override returning ' + wordBreak, () => {
            editor.dispose();
            editor = new Editor(root, {
                plugins: [
                    new PastePlugin(),
                    {
                        getName: () => 'Word-break parser policy',
                        initialize: () => {},
                        dispose: () => {},
                        onPluginEvent: event => {
                            if (event.eventType == 'beforePaste') {
                                event.domToModelOption.formatParserOverride.wordBreak = format => {
                                    format.wordBreak = wordBreak;
                                };
                            }
                        },
                    },
                ],
            });
            pasteHtml();
            expect(
                Array.from(root.querySelectorAll('td p')).map(
                    p => (p as HTMLElement).style.wordBreak
                )
            ).toEqual(policies.map(() => wordBreak || ''));
        });
    });

    ['mergeFormat', 'asPlainText'].forEach((type: 'mergeFormat' | 'asPlainText') => {
        it('respects destination formatting with ' + type, () => {
            root.style.wordBreak = 'keep-all';
            paste(editor, { ...wordParagraphWordBreakClipboard }, type);
            expect(root.style.wordBreak).toBe('keep-all');
            expect(root.textContent).toContain('Paragraph word-breaking comparison');
            if (type == 'asPlainText') {
                expect(root.querySelector('[style*="word-break"]')).toBeNull();
            } else {
                // Merge formatting retains source block layout, just like line-height.
                checkPolicies();
            }
        });
    });

    it('clears selected paragraph policy without changing text', () => {
        pasteHtml(
            '<p>Start guard</p><p style="word-break:break-all">First policy</p>' +
                '<p style="word-break:keep-all">Second policy</p>'
        );
        expect(root.querySelectorAll('p')[1].style.wordBreak).toBe('break-all');
        const text = root.textContent;
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        expect(root.querySelector('[style*="word-break"]')).toBeNull();
        expect(root.textContent).toBe(text);
    });

    it('transfers supplied list policy when unlisting and listing again', () => {
        pasteHtml('<p>Start guard</p><ul><li style="word-break:normal">List reset</li></ul>');
        const range = document.createRange();
        range.selectNodeContents(root.querySelector('li')!);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBullet(editor);
        expect(root.querySelector('li')).toBeNull();
        const paragraph = Array.from(root.querySelectorAll('p,div')).find(
            element => element.textContent == 'List reset'
        ) as HTMLElement;
        expect(paragraph.style.wordBreak).toBe('normal');
        toggleBullet(editor);
        expect(root.querySelector('li')!.style.wordBreak).toBe('normal');
    });

    it('clears list policy rather than restoring it while unwrapping the list', () => {
        pasteHtml('<p>Start guard</p><ul><li style="word-break:keep-all">List policy</li></ul>');
        expect(root.querySelector('li')!.style.wordBreak).toBe('keep-all');
        const text = root.textContent;
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        expect(root.querySelector('[style*="word-break"]')).toBeNull();
        expect(root.textContent).toBe(text);
    });

    it('keeps a child normal reset when removing a differently formatted list', () => {
        pasteHtml(
            '<p>Start guard</p><ul><li style="word-break:keep-all">' +
                '<p style="word-break:normal">Child reset</p></li></ul>'
        );
        const paragraph = root.querySelector('li p')!;
        expect(getComputedStyle(paragraph).wordBreak).toBe('normal');
        const range = document.createRange();
        range.selectNodeContents(paragraph);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBullet(editor);
        expect(root.querySelector('li')).toBeNull();
        const unlisted = Array.from(root.querySelectorAll('p')).find(
            element => element.textContent == 'Child reset'
        )!;
        expect(unlisted.style.wordBreak).toBe('normal');
    });
});
