import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { clearFormat, getListAnnounceData, setListStartNumber } from 'roosterjs-content-model-api';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    getListMetadata,
    NumberingListType,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { keyboardEnter } from '../../../lib/edit/keyboardEnter';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordExplicitDefaultMarkerClipboard } from './htmlTemplates/wordExplicitDefaultMarkerClipboard';
import type {
    ContentModelListItem,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word explicit own-level default marker', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const definition =
        '@list l0:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;mso-level-text:"%1.";}';
    beforeEach(() => {
        editor = initEditor('word-explicit-default-marker');
        root = document.getElementById('word-explicit-default-marker') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function paragraph(text: string, extra = '', list = 'l0 level1 lfo1') {
        return `<p style="mso-list:${list};${extra}"><span style="mso-list:Ignore">IX. </span>${text}</p>`;
    }
    function run(body: string, css = definition, word = true) {
        paste(editor, {
            ...wordExplicitDefaultMarkerClipboard,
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
    function items(model = editor.getContentModelCopy('clean')): ContentModelListItem[] {
        return model.blocks.filter(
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
                    getName: () => 'Default marker policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }
    it('equates forced LFO defaults to omitted defaults without mutating base presets', () => {
        paste(editor, wordExplicitDefaultMarkerClipboard);
        expect(styles()).toEqual([
            'upper-roman',
            'upper-roman',
            'upper-roman',
            'upper-roman',
            '"IX) "',
            '"X) "',
            'lower-alpha',
            'lower-alpha',
            'decimal-leading-zero',
            'decimal-leading-zero',
            'decimal-leading-zero',
            'decimal',
            'decimal',
            'upper-roman',
            'upper-roman',
        ]);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([
            9,
            9,
            9,
            1,
            8,
            9,
            9,
        ]);
        expect(root.textContent).not.toContain('IX.');
    });
    [
        ['roman-upper', 'upper-roman', NumberingListType.UpperRoman, 'IX', 'X'],
        ['roman-lower', 'lower-roman', NumberingListType.LowerRoman, 'ix', 'x'],
        ['alpha-upper', 'upper-alpha', NumberingListType.UpperAlpha, 'I', 'J'],
        ['alpha-lower', 'lower-alpha', NumberingListType.LowerAlpha, 'i', 'j'],
        ['decimal', 'decimal', NumberingListType.Decimal, '9', '10'],
        [
            'arabic-leading-zero',
            'decimal-leading-zero',
            NumberingListType.DecimalLeadingZero,
            '09',
            '10',
        ],
    ].forEach(([format, style, preset, first, second]) => {
        it('uses the existing primitive and announcements for ' + format, () => {
            run(
                paragraph('First') + paragraph('Second'),
                definition.replace('roman-upper', String(format))
            );
            expect(styles()).toEqual([String(style), String(style)]);
            const model = editor.getContentModelCopy('clean');
            expect(
                items(model).map(item => getListMetadata(item.levels[0])?.orderedStyleType)
            ).toEqual([Number(preset), Number(preset)]);
            expect(
                items(model).map(item => getListAnnounceData([item, model])?.formatStrings)
            ).toEqual([[String(first)], [String(second)]]);
        });
    });
    it('uses real Word level two identity rather than the first synthesized level', () => {
        run(
            paragraph('Parent') +
                paragraph('Child', '', 'l0 level2 lfo1') +
                paragraph('Next child', '', 'l0 level2 lfo1'),
            definition +
                '@list l0:level2 {mso-level-number-format:alpha-lower;mso-level-start-at:3;mso-level-text:"%2.";}'
        );
        expect(styles()).toEqual(['upper-roman', 'lower-alpha', 'lower-alpha']);
        const child = items()[1];
        expect(child.levels.length).toBe(2);
        expect(getListMetadata(child.levels[1])?.orderedStyleType).toBe(
            NumberingListType.LowerAlpha
        );
        expect(child.levels[1].format.startNumberOverride).toBe(3);
    });
    it('does not normalize foreign slots, malformed slots, prefixes, suffixes or composites', () => {
        const templates = ['%2.', '%0.', '%01.', '%1x.', 'X%1.', '%1..', '%1.%2.', '\\\\%1.'];
        run(
            templates
                .map((_, n) => paragraph('Guard' + n, '', `l${n} level1 lfo${n + 1}`))
                .join(''),
            templates
                .map((template, n) => definition.replace('l0:', `l${n}:`).replace('%1.', template))
                .join('')
        );
        expect(styles()).toEqual(templates.map(() => 'decimal'));
    });
    ['%1\\.', '\\25 1\\2e ', '\\0000251\\00002e'].forEach(template => {
        it('normalizes only after one existing CSS escape decode: ' + template, () => {
            run(paragraph('Escaped'), definition.replace('%1.', template));
            expect(styles()).toEqual(['upper-roman']);
        });
    });
    it('keeps already supported nondefault suffixes dynamic', () => {
        const templates = ['%1)', '(%1)', '%1-'];
        run(
            templates
                .map(
                    (_, n) =>
                        paragraph('First' + n, '', `l${n} level1 lfo${n + 1}`) +
                        paragraph('Second' + n, '', `l${n} level1 lfo${n + 1}`)
                )
                .join(''),
            templates
                .map((template, n) => definition.replace('l0:', `l${n}:`).replace('%1.', template))
                .join('')
        );
        expect(styles()).toEqual(['"IX) "', '"X) "', '"(IX) "', '"(X) "', '"IX- "', '"X- "']);
    });
    it('preserves independent restart and continuation scopes', () => {
        run(
            paragraph('First') +
                '<p>Break</p>' +
                paragraph('Continue') +
                '<p>Another break</p>' +
                paragraph('Restart', '', 'l0 level1 lfo2'),
            definition + '@list l0:level1 lfo2 {mso-level-start-at:3;mso-level-text:"%1)";}'
        );
        expect(styles()).toEqual(['upper-roman', 'upper-roman', '"III) "']);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([9, 10, 3]);
    });
    it('reuses legal yes/no normalization including the ArabicLZ exception', () => {
        run(
            paragraph('Legal') +
                paragraph('No', '', 'l0 level1 lfo2') +
                paragraph('Padded', '', 'l1 level1 lfo3'),
            definition.replace(';}', ';mso-level-legal-format:yes;}') +
                '@list l0:level1 lfo2 {mso-level-legal-format:no;}' +
                definition
                    .replace('l0:', 'l1:')
                    .replace('roman-upper', 'arabic-leading-zero')
                    .replace(';}', ';mso-level-legal-format:yes;}')
        );
        expect(styles()).toEqual(['decimal', 'upper-roman', 'decimal-leading-zero']);
    });
    it('does not reinterpret bullet or numberless metadata as a numeric default', () => {
        run(
            paragraph('Bullet') + paragraph('None', '', 'l1 level1 lfo2'),
            '@list l0:level1 {mso-level-number-format:bullet;mso-level-text:•;}' +
                '@list l1:level1 {mso-level-number-format:none;}'
        );
        expect(styles()).toEqual(['"•"', 'none']);
    });
    it('honors explicit CSS and canonical list parser override and disable', () => {
        run(paragraph('CSS', 'list-style-type:lower-alpha'));
        expect(styles()).toEqual(['lower-alpha']);
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = {
                    listStyle: format => {
                        format.listStyleType = 'lower-roman';
                    },
                };
            }
        });
        run(paragraph('Override'));
        expect(styles()).toEqual(['lower-roman']);
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = { listStyle: null };
            }
        });
        run(paragraph('Disabled'));
        expect(styles()).toEqual(['decimal']);
    });
    it('honors numeric format sanitization and synthesized CSS policies', () => {
        configure({ 'mso-level-number-format': () => 'alpha-lower' });
        run(paragraph('Transformed'));
        expect(styles()).toEqual(['lower-alpha']);
        configure({ 'list-style-type': () => 'lower-alpha' });
        run(paragraph('Transformed'));
        expect(styles()).toEqual(['lower-alpha']);
        configure({ 'list-style-type': false });
        run(paragraph('Rejected'));
        expect(styles()).toEqual(['decimal']);
        configure({ 'list-style-type': false });
        run(paragraph('Rejected'), definition.replace('roman-upper', 'arabic-leading-zero'));
        expect(styles()).toEqual(['decimal']);
        configure({}, { style: (value, tag) => (tag == 'OL' || tag == 'LI' ? null : value) });
        run(paragraph('Rejected'), definition.replace('roman-upper', 'arabic-leading-zero'));
        expect(styles()).toEqual(['decimal']);
    });
    it('does not interpret Word metadata on generic HTML', () => {
        run(paragraph('Generic'), definition, false);
        expect(root.querySelectorAll('li').length).toBe(0);
    });
    it('clones and freshly repastes standard exported counters without Word metadata', () => {
        run(paragraph('First') + paragraph('Second'));
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean')),
            createModelToDomContext()
        );
        output
            .querySelectorAll('[data-editing-info]')
            .forEach(e => e.removeAttribute('data-editing-info'));
        const html = output.innerHTML;
        expect(html).not.toContain('mso-');
        configure();
        run(html, '', false);
        expect(styles()).toEqual(['upper-roman', 'upper-roman']);
        expect(root.querySelector('ol')?.start).toBe(9);
    });
    it('splits, restarts, undoes, redoes and clears editable default counters', () => {
        run(paragraph('LeftRight') + paragraph('Last'));
        select('LeftRight', 4);
        keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
        expect(styles()).toEqual(['upper-roman', 'upper-roman', 'upper-roman']);
        undo(editor);
        expect(root.textContent).toContain('LeftRight');
        redo(editor);
        expect(styles()).toEqual(['upper-roman', 'upper-roman', 'upper-roman']);
        select('Last');
        setListStartNumber(editor, 3);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([9, 3]);
        undo(editor);
        redo(editor);
        clearFormat(editor);
        expect(root.querySelectorAll('li').length).toBe(2);
        expect(root.textContent).toContain('Last');
    });
});
