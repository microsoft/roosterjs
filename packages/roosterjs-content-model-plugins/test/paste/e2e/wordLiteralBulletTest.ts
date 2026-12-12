import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { keyboardDelete } from '../../../lib/edit/keyboardDelete';
import { keyboardEnter } from '../../../lib/edit/keyboardEnter';
import { keyboardTab } from '../../../lib/edit/keyboardTab';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { setIndentation, setListLevel, setListStyle } from 'roosterjs-content-model-api';
import { wordLiteralBulletClipboard } from './htmlTemplates/wordLiteralBulletClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word literal custom bullet glyphs', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    beforeEach(() => {
        editor = initEditor('word-literal-bullet');
        root = document.getElementById('word-literal-bullet') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(template = '+', extra = '', format = 'bullet', definitions = '') {
        paste(editor, {
            ...wordLiteralBulletClipboard,
            rawHtml: `<html><head><meta name="ProgId" content="Word.Document"><style>
                @list l0:level1 {mso-level-number-format:${format};mso-level-text:"${template}";}
                ${definitions}</style></head><body><!--StartFragment-->
                <p style="font:16px Arial;mso-list:l0 level1 lfo1;${extra}"><span style="mso-list:Ignore;font-family:'Segoe UI Symbol'">+<span style="font:7pt Arial">&nbsp; </span></span>First</p>
                <p style="font:16px Arial;mso-list:l0 level1 lfo1;${extra}"><span style="mso-list:Ignore;font-family:'Segoe UI Symbol'">+ </span>Second</p><p>End guard</p>
                <!--EndFragment--></body></html>`,
        });
    }
    function styles(container: HTMLElement = root) {
        return Array.from(container.querySelectorAll('li')).map(
            li => li.style.listStyleType || getComputedStyle(li).listStyleType
        );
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
                    getName: () => 'Literal bullet policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }
    function select(text: string, offset = 0) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent === text) {
                const range = document.createRange();
                range.setStart(node, offset);
                range.collapse(true);
                editor.setDOMSelection({ type: 'range', range, isReverted: false });
                return;
            }
        }
        throw new Error('Missing selection: ' + text);
    }
    [
        ['plus', '+', '"+"'],
        ['light check', '✓', '"✓"'],
        ['diamond', '◆', '"◆"'],
        ['heavy check', '✔', '"✔ "'],
        ['escaped heavy check', '\\2714', '"✔ "'],
        ['dash control', '-', '"- "'],
        ['escaped dash control', '\\002D', '"- "'],
        ['quote and backslash', '\\22\\5c ', '"\\"\\\\"'],
        ['non-BMP', '\\1f539', '"🔹"'],
        ['control escape', '\\a', '"\\a "'],
    ].forEach(([name, template, expected]) => {
        it('preserves ' + name + ' without editable marker text', () => {
            run(template);
            expect(styles()).toEqual([expected, expected]);
            expect(Array.from(root.querySelectorAll('li')).map(li => li.textContent)).toEqual([
                'First',
                'Second',
            ]);
        });
    });
    it('keeps canonical marker and body fonts separate through clone and export', () => {
        paste(editor, wordLiteralBulletClipboard);
        const expected = ['"+"', '"✓"', '"◆"', '"✔ "', '"✔ "', '"- "', '"- "'].reduce<string[]>(
            (all, value) => all.concat(value, value),
            []
        );
        expect(styles()).toEqual(expected);
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean')),
            createModelToDomContext()
        );
        expect(styles(output)).toEqual(expected);
        Array.from(root.querySelectorAll('li')).forEach(li => {
            expect(getComputedStyle(li).fontFamily).toContain('Segoe UI Symbol');
            expect(getComputedStyle(li.querySelector('span')!).fontFamily).toBe('Arial');
        });
        output
            .querySelectorAll('[data-editing-info]')
            .forEach(e => e.removeAttribute('data-editing-info'));
        const html = output.innerHTML;
        configure();
        paste(editor, { ...wordLiteralBulletClipboard, rawHtml: html });
        expect(styles()).toEqual(expected);
    });
    ['mso-level-text', 'list-style-type'].forEach(property => {
        it('honors rejection of ' + property, () => {
            configure({ [property]: false });
            run();
            expect(styles()).toEqual(['disc', 'disc']);
        });
    });
    it('honors native number format rejection', () => {
        configure({ 'mso-level-number-format': false });
        run();
        expect(styles()).toEqual(['decimal', 'decimal']);
    });
    it('honors live source text transformations', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['mso-level-text'] = () => '◆';
            }
        });
        run();
        expect(styles()).toEqual(['"◆"', '"◆"']);
    });
    it('honors synthesized owner transformations', () => {
        configure({ 'list-style-type': (value, tag) => (tag == 'UL' ? 'square' : value) });
        run();
        expect(styles()).toEqual(['square', 'square']);
    });
    it('does not bypass target policy when a literal transforms to a known preset', () => {
        configure({ 'mso-level-text': () => '-', 'list-style-type': false });
        run();
        expect(styles()).toEqual(['disc', 'disc']);
    });
    it('honors a replacement list style parser', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = {
                    listStyle: format => {
                        format.listStyleType = 'square';
                    },
                };
            }
        });
        run();
        expect(styles()).toEqual(['square', 'square']);
    });
    it('honors synthesized style attribute rejection', () => {
        configure({}, { style: (value, tag) => (tag == 'LI' ? null : value) });
        run();
        expect(styles()).toEqual(['disc', 'disc']);
    });
    it('does not restore native styles after standard CSS rejection', () => {
        configure({ 'list-style-type': false });
        run('+', 'list-style-type:square');
        expect(styles()).toEqual(['disc', 'disc']);
    });
    it('keeps explicit standard CSS authoritative', () => {
        run('+', 'list-style-type:square');
        expect(styles()).toEqual(['square', 'square']);
    });
    it('honors disabled list style parsing', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = { listStyle: null };
            }
        });
        run();
        expect(styles()).toEqual(['disc', 'disc']);
    });
    it('resolves literal LFO overrides', () => {
        run('+', '', 'bullet', '@list l0:level1 lfo1 {mso-level-text:"◆";}');
        expect(styles()).toEqual(['"◆"', '"◆"']);
    });
    it('never freezes dynamic numbered templates as literal bullets', () => {
        run('%1.%2', '', 'decimal');
        expect(styles()).toEqual(['decimal', 'decimal']);
    });
    it('splits, joins, indents and restores literal bullets with existing editing APIs', () => {
        run();
        select('First', 2);
        keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
        expect(styles()).toEqual(['"+"', '"+"', '"+"']);
        select('rst');
        keyboardDelete(editor, new KeyboardEvent('keydown', { key: 'Backspace', which: 8 }), {});
        expect(styles()).toEqual(['"+"', '"+"']);
        select('Second');
        setIndentation(editor, 'indent');
        expect(styles()).toEqual(['"+"', '"+"']);
        setIndentation(editor, 'outdent');
        expect(styles()).toEqual(['"+"', '"+"']);
        undo(editor);
        redo(editor);
        expect(styles()).toEqual(['"+"', '"+"']);
    });
    it('allows preset switching without restoring custom markers on undo redo', () => {
        run();
        select('First');
        setListStyle(editor, { unorderedStyleType: 3 });
        expect(styles()).toEqual(['square', 'square']);
        undo(editor);
        expect(styles()).toEqual(['"+"', '"+"']);
        redo(editor);
        expect(styles()).toEqual(['square', 'square']);
    });
    it('retains a literal bullet when Tab creates a real nested list', () => {
        run();
        select('Second');
        keyboardTab(editor, new KeyboardEvent('keydown', { key: 'Tab', which: 9 }), {
            indentList: true,
            indentMultipleBlocks: true,
            indentParagraph: true,
            indentTable: true,
            appendTableRow: true,
        });
        const lists = editor
            .getContentModelCopy('clean')
            .blocks.filter(
                block => block.blockType == 'BlockGroup' && block.blockGroupType == 'ListItem'
            );
        const nested = lists[1];
        if (nested.blockType == 'BlockGroup' && nested.blockGroupType == 'ListItem') {
            expect(nested.levels.length).toBe(2);
            expect(nested.levels[1].format.listStyleType).toBe('"+"');
        }
        expect(styles()).toEqual(['"+"', '"+"']);
        setIndentation(editor, 'outdent');
        setListLevel(editor, 'UL', 2);
        const item = editor.getContentModelCopy('clean').blocks[1];
        if (item.blockType == 'BlockGroup' && item.blockGroupType == 'ListItem') {
            expect(item.levels.length).toBe(2);
            expect(item.levels[1].format.listStyleType).toBe('"+"');
        }
        setListLevel(editor, 'OL', 2);
        expect(getComputedStyle(root.querySelectorAll('li')[1]).listStyleType).not.toBe('"+"');
    });
});
