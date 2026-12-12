import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { clearFormat, getListAnnounceData, setListStartNumber } from 'roosterjs-content-model-api';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    getListMetadata,
    NumberingListType,
} from 'roosterjs-content-model-dom';
import { getStyleMetadata } from '../../../lib/paste/WordDesktop/getStyleMetadata';
import { initEditor } from './testUtils';
import { keyboardEnter } from '../../../lib/edit/keyboardEnter';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordLegalNumberingClipboard } from './htmlTemplates/wordLegalNumberingClipboard';
import type {
    ContentModelListItem,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word independent legal numbering', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const definition =
        '@list l0:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;mso-level-legal-format:yes;}';
    beforeEach(() => {
        editor = initEditor('word-legal-numbering');
        root = document.getElementById('word-legal-numbering') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function paragraph(text: string, extra = '', list = 'l0 level1 lfo1') {
        return `<p style="mso-list:${list};${extra}"><span style="mso-list:Ignore">9. </span>${text}</p>`;
    }
    function run(body: string, css = definition, word = true) {
        paste(editor, {
            ...wordLegalNumberingClipboard,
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
                    getName: () => 'Legal numbering policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }
    it('retains a partial legal yes or no without inventing a start or counter format', () => {
        const metadata = getStyleMetadata(`<style>${definition}
            @list l0:level1 lfo2 {mso-level-legal-format:no;}
            @list l0:level1 lfo3 {mso-level-legal-format:yes;}</style>`);
        expect(metadata.get('l0:level1')).toEqual(
            jasmine.objectContaining({ 'mso-level-legal-format': 'yes' })
        );
        for (const [instance, value] of [
            ['lfo2', 'no'],
            ['lfo3', 'yes'],
        ]) {
            expect(metadata.get('l0:level1 ' + instance)).toEqual(
                jasmine.objectContaining({
                    'mso-level-legal-format': value,
                    'mso-level-start-at': undefined,
                    'mso-level-number-format': undefined,
                })
            );
        }
    });
    it('materializes base and LFO legal counters without changing ordinary controls or styles', () => {
        paste(editor, wordLegalNumberingClipboard);
        expect(styles()).toEqual([
            'decimal',
            'decimal',
            'upper-roman',
            'upper-roman',
            'decimal',
            'decimal',
            'upper-roman',
            'upper-roman',
            'decimal',
            'decimal',
            'decimal-leading-zero',
            'decimal-leading-zero',
            'decimal-leading-zero',
            '"•"',
            'none',
            '"(9) "',
            '"(10) "',
        ]);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([
            9,
            9,
            9,
            9,
            1,
            8,
            1,
            9,
        ]);
        expect(root.textContent).not.toContain('9.');
        expect(getComputedStyle(root.querySelector('li')!).fontFamily).toBe('Arial');
        expect(getComputedStyle(root.querySelector('li')!).fontSize).toBe('16px');
        expect(getComputedStyle(root.querySelector('li')!).marginLeft).toBe('32px');
    });
    it('keeps absent and no ordinary Roman numbering and does not infer legal from marker text', () => {
        run(
            paragraph('Absent') + paragraph('No', '', 'l1 level1 lfo2'),
            '@list l0:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;}' +
                '@list l1:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;mso-level-legal-format:no;}'
        );
        expect(styles()).toEqual(['upper-roman', 'upper-roman']);
    });
    it('isolates LFO yes and no and continues the unchanged base across interruptions', () => {
        run(
            paragraph('Base') +
                '<p>Interruption</p>' +
                paragraph('Reset', '', 'l0 level1 lfo2') +
                paragraph('Continued') +
                paragraph('Restarted', '', 'l0 level1 lfo3'),
            definition +
                '@list l0:level1 lfo2 {mso-level-legal-format:no;}' +
                '@list l0:level1 lfo3 {mso-level-start-at:3;}'
        );
        expect(styles()).toEqual(['decimal', 'upper-roman', 'decimal', 'decimal']);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([9, 9, 10, 3]);
        configure();
        run(
            paragraph('Override', '', 'l0 level1 lfo2') + paragraph('Base'),
            definition.replace('legal-format:yes', 'legal-format:no') +
                '@list l0:level1 lfo2 {mso-level-legal-format:yes;}'
        );
        expect(styles()).toEqual(['decimal', 'upper-roman']);
    });
    ['roman-lower', 'roman-upper', 'alpha-lower', 'alpha-upper'].forEach(format => {
        it(
            'coerces the current ' + format + ' counter itself and announces decimal numbers',
            () => {
                run(
                    paragraph('First') + paragraph('Second'),
                    definition.replace('roman-upper', format)
                );
                const model = editor.getContentModelCopy('clean');
                expect(styles()).toEqual(['decimal', 'decimal']);
                expect(
                    items(model).map(item => getListAnnounceData([item, model])?.formatStrings)
                ).toEqual([['9'], ['10']]);
            }
        );
    });
    it('preserves supported parenthesis and dash templates as editable advancing counters', () => {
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
                .map(
                    (template, n) =>
                        `@list l${n}:level1 {mso-level-number-format:roman-upper;mso-level-start-at:9;mso-level-legal-format:yes;mso-level-text:"${template}";}`
                )
                .join('')
        );
        expect(styles()).toEqual(['"9) "', '"10) "', '"(9) "', '"(10) "', '"9- "', '"10- "']);
        expect(items().map(item => getListMetadata(item.levels[0])?.orderedStyleType)).toEqual([
            NumberingListType.DecimalParenthesis,
            NumberingListType.DecimalParenthesis,
            NumberingListType.DecimalDoubleParenthesis,
            NumberingListType.DecimalDoubleParenthesis,
            NumberingListType.DecimalDash,
            NumberingListType.DecimalDash,
        ]);
        configure();
        run(
            paragraph('Ordinary') + paragraph('Next'),
            definition
                .replace('legal-format:yes', 'legal-format:no')
                .replace(';}', ';mso-level-text:"(%1)";}')
        );
        expect(styles()).toEqual(['"(IX) "', '"(X) "']);
    });
    it('keeps bullet and none nonnumeric and preserves the ArabicLZ exception at 08 09 10', () => {
        paste(editor, wordLegalNumberingClipboard);
        expect(styles().slice(10, 15)).toEqual([
            'decimal-leading-zero',
            'decimal-leading-zero',
            'decimal-leading-zero',
            '"•"',
            'none',
        ]);
        const model = editor.getContentModelCopy('clean');
        expect(
            items(model)
                .slice(10, 13)
                .map(item => getListAnnounceData([item, model])?.formatStrings)
        ).toEqual([['08'], ['09'], ['10']]);
    });
    it('honors explicit CSS and a canonical parser override rather than native legal defaults', () => {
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
    });
    it('honors a disabled list parser even with a legal parenthesis template', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = { listStyle: null };
            }
        });
        run(paragraph('Disabled'), definition.replace(';}', ';mso-level-text:"(%1)";}'));
        expect(styles()).toEqual(['decimal']);
    });
    it('honors native legal rejection and transformation without mutating counter definitions', () => {
        configure({ 'mso-level-legal-format': false });
        run(paragraph('Rejected'));
        expect(styles()).toEqual(['upper-roman']);
        configure({ 'mso-level-legal-format': () => 'no' });
        run(paragraph('Transformed'));
        expect(styles()).toEqual(['upper-roman']);
    });
    it('honors synthesized CSS policies and does not restore rejected legal suffixes', () => {
        configure({ 'list-style-type': () => 'lower-alpha' });
        run(paragraph('Transformed'));
        expect(styles()).toEqual(['lower-alpha']);
        configure({ 'list-style-type': false });
        run(paragraph('Rejected'), definition.replace(';}', ';mso-level-text:"(%1)";}'));
        expect(styles()).toEqual(['decimal']);
    });
    ['OL', 'LI'].forEach(tag => {
        it('honors the synthesized ' + tag + ' style attribute policy for legal suffixes', () => {
            configure({}, { style: (value, owner) => (owner == tag ? null : value) });
            run(paragraph('Rejected'), definition.replace(';}', ';mso-level-text:"(%1)";}'));
            expect(styles()).toEqual(['decimal']);
        });
    });
    it('ignores legal metadata on generic HTML and preserves the existing composite boundary', () => {
        run(paragraph('Generic'), definition, false);
        expect(root.querySelectorAll('li').length).toBe(0);
        configure();
        run(paragraph('Composite'), definition.replace(';}', ';mso-level-text:"%1.%2";}'));
        expect(styles()).toEqual(['decimal']);
    });
    it('clones and freshly repastes standard exported counters without Word or editing metadata', () => {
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
        expect(styles()).toEqual(['decimal', 'decimal']);
        expect(root.querySelector('ol')?.start).toBe(9);
    });
    it('splits, restarts, undoes, redoes and clears editable legal counters', () => {
        run(paragraph('LeftRight') + paragraph('Last'));
        select('LeftRight', 4);
        keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
        expect(styles()).toEqual(['decimal', 'decimal', 'decimal']);
        undo(editor);
        expect(root.textContent).toContain('LeftRight');
        redo(editor);
        expect(styles()).toEqual(['decimal', 'decimal', 'decimal']);
        select('Last');
        setListStartNumber(editor, 3);
        expect(Array.from(root.querySelectorAll('ol')).map(ol => ol.start)).toEqual([9, 3]);
        undo(editor);
        redo(editor);
        expect(styles()).toEqual(['decimal', 'decimal', 'decimal']);
        clearFormat(editor);
        expect(root.querySelectorAll('li').length).toBe(2);
        expect(root.textContent).toContain('Last');
    });
});
