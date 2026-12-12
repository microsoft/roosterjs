import {
    cloneModel,
    contentModelToDom,
    createDomToModelContext,
    createModelToDomContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { setTableCellSize, toggleBold } from 'roosterjs-content-model-api';
import { wordHiddenContentClipboard } from './htmlTemplates/wordHiddenContentClipboard';
import type { ContentModelTable, IEditor, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word hidden content visibility', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        root = document.createElement('div');
        document.body.appendChild(root);
        editor = new Editor(root, {
            defaultDomToModelOptions: { processNonVisibleElements: true },
            plugins: [new PastePlugin()],
        });
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function pasteHtml(rawHtml = wordHiddenContentClipboard.rawHtml) {
        paste(editor, { ...wordHiddenContentClipboard, rawHtml });
    }

    function checkHidden() {
        const tables = root.querySelectorAll('table');
        expect(tables.length).toBe(4);
        expect(Array.from(tables).map(table => table.rows[1].style.display)).toEqual([
            'none',
            'none',
            'table-row',
            '',
        ]);
        expect(root.textContent).toContain('Hidden nested run');
        expect(root.textContent).toContain('Hidden row contract');
        expect(root.innerText).not.toContain('Hidden run');
        expect(root.innerText).not.toContain('Hidden nested run');
        expect(root.innerText).not.toContain('Hidden list run');
        expect(root.innerText).toContain('Visible after');
        expect(root.innerText).toContain('Visible list body');
        expect(root.innerText).toContain('Visible sibling item');
        expect(root.style.display).not.toBe('none');
        expect(root.querySelector('ol')!.style.display).not.toBe('none');
    }

    [0, 1, 2, 3].forEach(index => {
        it('matches source row geometry for contract ' + index, () => {
            pasteHtml();
            const table = root.querySelectorAll('table')[index];
            expect(table.getBoundingClientRect().height).toBe([19, 19, 35, 28][index]);
            expect(table.rows[1].getBoundingClientRect().height).toBe([0, 0, 16, 9][index]);
            expect(table.rows[1].style.height).toBe(index == 3 ? '0px' : '12pt');
        });
    });

    it('preserves hidden data and nested runs without hiding visible siblings or lists', () => {
        pasteHtml();
        checkHidden();
    });

    it('preserves the same non-Word CSS without using mso-hide as a fallback', () => {
        pasteHtml(wordHiddenContentClipboard.rawHtml.replace(/<meta[^>]+>/g, ''));
        checkHidden();
    });

    it('keeps mso-hide-only and arbitrary display values from becoming hidden runs', () => {
        pasteHtml(
            '<p>Start <span style="mso-hide:all">Visible without CSS</span>' +
                '<span style="display:inline-block">Visible inline block</span>' +
                '<span style="display:inline">Visible inline</span></p>'
        );
        expect(root.innerText).toContain('Visible without CSS');
        expect(root.innerText).toContain('Visible inline block');
        expect(root.innerText).toContain('Visible inline');
    });

    it('roundtrips clean model, cloning, HTML export and repaste', () => {
        pasteHtml();
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        expect(exported.querySelector('tr[style*="display: none"]')).not.toBeNull();
        expect(exported.textContent).toContain('Hidden nested run');
        undo(editor);
        pasteHtml(exported.innerHTML);
        checkHidden();
    });

    it('retains authored heights and zero measured hidden rows when recalculating', () => {
        pasteHtml();
        const model = domToContentModel(
            root,
            createDomToModelContext(
                { recalculateTableSize: true },
                { processNonVisibleElements: true }
            )
        );
        const table = model.blocks.find(block => block.blockType == 'Table') as ContentModelTable;
        expect(table.rows[1].height).toBe(0);
        expect(table.rows[1].format.height).toBe('12pt');
        const exported = document.createElement('div');
        contentModelToDom(document, exported, cloneModel(model), createModelToDomContext());
        expect(exported.querySelectorAll('tr')[1].style.display).toBe('none');
    });

    it('preserves visibility through formatting, undo and redo', () => {
        pasteHtml();
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBold(editor);
        checkHidden();
        undo(editor);
        checkHidden();
        redo(editor);
        checkHidden();
        undo(editor);
        undo(editor);
        expect(root.querySelector('table')).toBeNull();
        redo(editor);
        checkHidden();
    });

    it('retains hidden rows during table size edits', () => {
        pasteHtml();
        const table = root.querySelector('table')!;
        editor.setDOMSelection({
            type: 'table',
            table,
            firstRow: 0,
            lastRow: 2,
            firstColumn: 0,
            lastColumn: 0,
        });
        setTableCellSize(editor, undefined, 200);
        checkHidden();
        expect(root.querySelector('table')!.rows[1].getBoundingClientRect().height).toBe(0);
    });

    it('preserves merged hidden rows without manufacturing visibility from height', () => {
        pasteHtml(
            '<table><tr style="height:12pt"><td rowspan="2">Merged visible</td><td>First</td></tr>' +
                '<tr style="display:none;height:36pt"><td>Hidden merged row</td></tr>' +
                '<tr><td>Last</td><td>Last cell</td></tr></table>'
        );
        const table = root.querySelector('table')!;
        expect(table.rows[1].getBoundingClientRect().height).toBe(0);
        expect(table.rows[1].style.height).toBe('36pt');
        expect(table.rows[0].cells[0].rowSpan).toBe(2);
        expect(root.textContent).toContain('Hidden merged row');
        expect(root.innerText).not.toContain('Hidden merged row');
    });

    ['source', 'live'].forEach(policy => {
        [false, 'visible', 'hidden'].forEach(result => {
            it('honors ' + policy + ' display sanitizer ' + result, () => {
                editor.dispose();
                const sanitizer: ValueSanitizer =
                    result === false
                        ? false
                        : (_value, tag) =>
                              result == 'hidden' ? 'none' : tag == 'tr' ? 'table-row' : 'inline';
                editor = new Editor(root, {
                    defaultDomToModelOptions: { processNonVisibleElements: true },
                    plugins: [
                        new PastePlugin(
                            undefined,
                            policy == 'source'
                                ? {
                                      styleSanitizers: { display: sanitizer },
                                      attributeSanitizers: {},
                                      additionalAllowedTags: [],
                                      additionalDisallowedTags: [],
                                  }
                                : undefined
                        ),
                        {
                            getName: () => 'Live display policy',
                            initialize: () => {},
                            dispose: () => {},
                            onPluginEvent: event => {
                                if (policy == 'live' && event.eventType == 'beforePaste') {
                                    event.domToModelOption.styleSanitizers.display = sanitizer;
                                }
                            },
                        },
                    ],
                });
                pasteHtml();
                const row = root.querySelector('table')!.rows[1];
                expect(row.style.display).toBe(
                    result == 'hidden' ? 'none' : result == 'visible' ? 'table-row' : ''
                );
                expect(root.textContent).toContain('Hidden nested run');
                if (result == 'hidden') {
                    expect(root.innerText).not.toContain('Hidden nested run');
                } else {
                    expect(root.innerText).toContain('Hidden nested run');
                    expect(root.innerText).toContain('Hidden row contract');
                }
            });
        });
    });

    it('does not carry hidden formatting into a visible typing position', () => {
        pasteHtml();
        const end = Array.from(root.querySelectorAll('p')).find(p => p.textContent == 'End guard')!;
        const range = document.createRange();
        range.selectNodeContents(end);
        range.collapse(false);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        paste(editor, {
            ...wordHiddenContentClipboard,
            rawHtml: '<span>Visible inserted text</span>',
            text: 'Visible inserted text',
        });
        checkHidden();
        expect(root.innerText).toContain('Visible inserted text');
    });

    [false, true].forEach(shiftKey => {
        it('skips hidden rows with ' + (shiftKey ? 'Shift+Tab' : 'Tab'), () => {
            pasteHtml();
            const table = root.querySelector('table')!;
            const range = document.createRange();
            range.selectNodeContents(table.rows[shiftKey ? 2 : 0].cells[0]);
            range.collapse(true);
            editor.setDOMSelection({ type: 'range', range, isReverted: false });
            root.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'Tab',
                    shiftKey,
                    bubbles: true,
                    cancelable: true,
                })
            );
            const selection = editor.getDOMSelection();
            expect(selection?.type).toBe('range');
            if (selection?.type == 'range') {
                expect(table.rows[shiftKey ? 0 : 2].contains(selection.range.startContainer)).toBe(
                    true
                );
            }
            checkHidden();
        });
    });
});
