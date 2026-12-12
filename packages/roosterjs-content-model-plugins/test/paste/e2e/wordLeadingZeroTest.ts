import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    contentModelToText,
    createModelToDomContext,
    getAutoListStyleType,
    getListMetadata,
    getOrderedListNumberStr,
} from 'roosterjs-content-model-dom';
import {
    clearFormat,
    getListAnnounceData,
    setListLevel,
    setListStartNumber,
} from 'roosterjs-content-model-api';
import { initEditor } from './testUtils';
import { keyboardEnter } from '../../../lib/edit/keyboardEnter';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordLeadingZeroClipboard } from './htmlTemplates/wordLeadingZeroClipboard';
import type {
    ContentModelListItem,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word default native ArabicLZ numbering', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const definition =
        '@list l0:level1 {mso-level-number-format:arabic-leading-zero;mso-level-start-at:8;}';

    beforeEach(() => {
        editor = initEditor('word-leading-zero');
        root = document.getElementById('word-leading-zero') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function paragraph(text: string, extra = '', list = 'l0 level1 lfo1') {
        return `<p style="mso-list:${list};${extra}"><span style="mso-list:Ignore">08. </span>${text}</p>`;
    }
    function run(body: string, css = definition, word = true) {
        paste(editor, {
            ...wordLeadingZeroClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }<style>${css}</style></head><body><!--StartFragment-->${body}<p>End guard</p><!--EndFragment--></body></html>`,
        });
    }
    function styles() {
        return Array.from(root.querySelectorAll('li')).map(
            li => getComputedStyle(li).listStyleType
        );
    }
    function items(): ContentModelListItem[] {
        return editor
            .getContentModelCopy('clean')
            .blocks.filter(
                (b): b is ContentModelListItem =>
                    b.blockType == 'BlockGroup' && b.blockGroupType == 'ListItem'
            );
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
                    getName: () => 'ArabicLZ policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }
    it('uses dynamic counters for native start8, default1 and LFO format overrides', () => {
        paste(editor, wordLeadingZeroClipboard);
        expect(styles()).toEqual([
            ...Array(8).fill('decimal-leading-zero'),
            ...Array(3).fill('decimal'),
            ...Array(2).fill('upper-roman'),
        ]);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([
            8,
            1,
            8,
            8,
            9,
        ]);
        expect(root.textContent).not.toContain('08.');
        expect(
            items()
                .slice(0, 8)
                .map(item => getListMetadata(item.levels[0])?.orderedStyleType)
        ).toEqual(Array(8).fill(21));
        expect(getComputedStyle(root.querySelector('li')!).fontFamily).toBe('Arial');
        expect(getComputedStyle(root.querySelector('li')!).fontSize).toBe('16px');
        expect(getComputedStyle(root.querySelector('li')!).marginLeft).toBe('32px');
    });
    it('formats the shared plain number representation at boundaries without truncation', () => {
        expect(
            [0, 1, 8, 9, 10, 99, 100, -1, -9, -10].map(n => getOrderedListNumberStr(21, n))
        ).toEqual(['00', '01', '08', '09', '10', '99', '100', '-1', '-9', '-10']);
    });
    it('announces dynamic start and incremented numbers using the same formatter', () => {
        run(paragraph('First') + paragraph('Second') + paragraph('Third'));
        const model = editor.getContentModelCopy('clean');
        expect(
            model.blocks
                .filter(
                    (b): b is ContentModelListItem =>
                        b.blockType == 'BlockGroup' && b.blockGroupType == 'ListItem'
                )
                .map(item => getListAnnounceData([item, model])?.formatStrings)
        ).toEqual([['08'], ['09'], ['10']]);
    });
    it('reads standard CSS without editing metadata for announcements', () => {
        run(
            '<ol start="8" style="list-style-type:decimal-leading-zero"><li>First</li><li>Second</li></ol>',
            '',
            false
        );
        const model = editor.getContentModelCopy('clean');
        const first = model.blocks[0] as ContentModelListItem;
        expect(getAutoListStyleType('OL', {}, 0, 'decimal-leading-zero')).toBe(21);
        expect(getListAnnounceData([first, model])?.formatStrings).toEqual(['08']);
    });
    it('clones, exports and freshly repastes CSS without Word or editing metadata', () => {
        paste(editor, wordLeadingZeroClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'));
        const output = document.createElement('div');
        contentModelToDom(document, output, model, createModelToDomContext());
        output
            .querySelectorAll('[data-editing-info]')
            .forEach(e => e.removeAttribute('data-editing-info'));
        const html = output.innerHTML;
        expect(html).toContain('decimal-leading-zero');
        expect(html).not.toContain('mso-');
        // Plain content serialization retains editable body text, not the discarded fake markers.
        expect(contentModelToText(model)).toContain('Boundary eight');
        expect(contentModelToText(model)).not.toContain('08.');
        configure();
        run(html, '', false);
        expect(styles().slice(0, 8)).toEqual(Array(8).fill('decimal-leading-zero'));
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([
            8,
            1,
            8,
            8,
            9,
        ]);
    });
    it('retains independent LFO starts and continues the original instance after interruption', () => {
        run(
            paragraph('First') +
                '<p>Interruption</p>' +
                paragraph('Continued') +
                paragraph('Restarted', '', 'l0 level1 lfo2'),
            definition + '@list l0:level1 lfo2 {mso-level-start-at:3;}'
        );
        expect(styles()).toEqual(Array(3).fill('decimal-leading-zero'));
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([8, 9, 3]);
    });
    it('retains the Roman base when only one LFO changes its number format', () => {
        run(
            paragraph('Override', '', 'l0 level1 lfo2') + paragraph('Base', '', 'l0 level1 lfo3'),
            '@list l0:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;}' +
                '@list l0:level1 lfo2 {mso-level-number-format:arabic-leading-zero;}'
        );
        expect(styles()).toEqual(['decimal-leading-zero', 'upper-roman']);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([9, 9]);
    });
    it('honors explicit CSS and leaves explicit and composite templates on their existing path', () => {
        run(
            paragraph('CSS', 'list-style-type:lower-roman') +
                paragraph('Template', '', 'l1 level1 lfo2') +
                paragraph('Composite', '', 'l2 level1 lfo3'),
            definition +
                '@list l1:level1 {mso-level-number-format:arabic-leading-zero;mso-level-text:"%1)";}' +
                '@list l2:level1 {mso-level-number-format:arabic-leading-zero;mso-level-text:"%1.%2";}'
        );
        expect(styles()).toEqual(['lower-roman', '"1) "', 'decimal']);
    });
    it('does not infer padding from fake marker text, unsupported native widths or non-Word data', () => {
        run(
            paragraph('Decimal') + paragraph('Unsupported', '', 'l1 level1 lfo2'),
            '@list l0:level1 {mso-level-start-at:8;}' +
                '@list l1:level1 {mso-level-number-format:arabic-leading-zero2;}'
        );
        expect(styles()).toEqual(['decimal', 'decimal']);
        configure();
        run(paragraph('Generic'), definition, false);
        expect(root.querySelectorAll('li').length).toBe(0);
    });
    ['mso-level-number-format', 'list-style-type'].forEach(property => {
        it('honors rejection of ' + property, () => {
            configure({ [property]: false });
            run(paragraph('Rejected'));
            expect(styles()).toEqual(['decimal']);
        });
    });
    it('honors native and synthesized CSS policy transformations', () => {
        configure({ 'mso-level-number-format': () => 'arabic-leading-zero' });
        run(paragraph('Native'), '@list l0:level1 {mso-level-number-format:roman-upper;}');
        expect(styles()).toEqual(['decimal-leading-zero']);
        configure({
            'list-style-type': value => (value == 'decimal-leading-zero' ? 'lower-roman' : value),
        });
        run(paragraph('CSS'));
        expect(styles()).toEqual(['lower-roman']);
    });
    ['OL', 'LI'].forEach(tag => {
        it('honors the synthesized ' + tag + ' style attribute policy', () => {
            configure({}, { style: (value, owner) => (owner == tag ? null : value) });
            run(paragraph('Rejected'));
            expect(styles()).toEqual(['decimal']);
        });
    });
    it('honors disabled and overridden list format parsers', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = { listStyle: null };
            }
        });
        run(paragraph('Disabled'));
        expect(styles()).toEqual(['decimal']);
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = {
                    listStyle: format => {
                        format.listStyleType = 'upper-roman';
                    },
                };
            }
        });
        run(paragraph('Override'));
        expect(styles()).toEqual(['upper-roman']);
    });
    it('never restores native padding after explicit CSS is rejected', () => {
        configure({ 'list-style-type': false });
        run(paragraph('Rejected', 'list-style-type:upper-roman'));
        expect(styles()).toEqual(['decimal']);
    });
    it('splits dynamically and retains counters through undo and redo', () => {
        run(paragraph('LeftRight') + paragraph('Last'));
        select('LeftRight', 4);
        keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
        expect(styles()).toEqual(Array(3).fill('decimal-leading-zero'));
        expect(root.querySelector('ol')?.start).toBe(8);
        undo(editor);
        expect(root.textContent).toContain('LeftRight');
        expect(styles()).toEqual(Array(2).fill('decimal-leading-zero'));
        redo(editor);
        expect(styles()).toEqual(Array(3).fill('decimal-leading-zero'));
    });
    it('retains numbering through restart and undo redo while allowing an explicit bullet change', () => {
        run(paragraph('First') + paragraph('Second'));
        select('Second');
        setListStartNumber(editor, 3);
        expect(styles()).toEqual(Array(2).fill('decimal-leading-zero'));
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([8, 3]);
        undo(editor);
        redo(editor);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([8, 3]);
        setListLevel(editor, 'UL', 1);
        expect(styles()[1]).toBe('disc');
    });
    it('clears selected list formatting without leaving padding metadata behind', () => {
        run(paragraph('First'));
        select('First');
        clearFormat(editor);
        expect(root.querySelectorAll('li').length).toBe(0);
        expect(root.textContent).toContain('First');
    });
});
