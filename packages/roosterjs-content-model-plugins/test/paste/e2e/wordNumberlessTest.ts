import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { keyboardDelete } from '../../../lib/edit/keyboardDelete';
import { keyboardEnter } from '../../../lib/edit/keyboardEnter';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { setIndentation, setListLevel, setListStartNumber } from 'roosterjs-content-model-api';
import { wordNumberlessClipboard } from './htmlTemplates/wordNumberlessClipboard';
import type { IEditor, PluginEvent, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word native numberless list levels', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const definition = '@list l0:level1 {mso-level-number-format:none;mso-level-text:"";}';

    beforeEach(() => {
        editor = initEditor('word-numberless');
        root = document.getElementById('word-numberless') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function paragraph(text: string, extra = '', list = 'l0 level1 lfo1') {
        return `<p style="mso-list:${list};${extra}"><span style="mso-list:Ignore"><span style="font:7pt Arial">&nbsp; </span></span>${text}</p>`;
    }
    function run(body: string, css = definition, word = true) {
        paste(editor, {
            ...wordNumberlessClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }<style>${css}</style></head><body><!--StartFragment-->${body}<p>End guard</p><!--EndFragment--></body></html>`,
        });
    }
    function item(text: string, container: HTMLElement = root): HTMLLIElement {
        const result = Array.from(container.querySelectorAll('li')).find(
            li =>
                Array.from(li.childNodes)
                    .filter(node => node.nodeName != 'OL' && node.nodeName != 'UL')
                    .map(node => node.textContent)
                    .join('')
                    .trim() === text
        );
        if (!result) {
            throw new Error('Missing list item: ' + text);
        }
        return result;
    }
    function style(text: string, container: HTMLElement = root) {
        return getComputedStyle(item(text, container)).listStyleType;
    }
    function select(text: string, offset = 0) {
        const walker = document.createTreeWalker(item(text), NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent?.trim() === text) {
                const range = document.createRange();
                range.setStart(node, offset);
                range.collapse(true);
                editor.setDOMSelection({ type: 'range', range, isReverted: false });
                return;
            }
        }
        throw new Error('Missing selection');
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
                    getName: () => 'Numberless policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }
    function checkCanonical(container: HTMLElement = root) {
        expect(
            ['Numberless first', 'Numberless second', 'Numberless child'].map(t =>
                style(t, container)
            )
        ).toEqual(['none', 'none', 'none']);
        expect(item('Numberless child', container).parentElement?.previousElementSibling).toBe(
            item('Parent seven', container)
        );
        expect(item('Numberless child', container).parentElement?.parentElement).toBe(
            item('Parent seven', container).parentElement
        );
        expect(item('Parent seven', container).closest('ol')?.start).toBe(7);
        expect(item('Decimal control three', container).closest('ol')?.start).toBe(3);
        expect(
            [
                'Parent seven',
                'Parent eight',
                'Decimal control three',
                'Decimal control four',
            ].map(t => style(t, container))
        ).toEqual(['decimal', 'decimal', 'decimal', 'decimal']);
        expect(container.querySelectorAll('li').length).toBe(7);
        expect(container.textContent).not.toContain('7.');
    }

    it('preserves numberless siblings, semantic nesting and independent visible counters', () => {
        paste(editor, wordNumberlessClipboard);
        checkCanonical();
        const lists = editor
            .getContentModelCopy('clean')
            .blocks.filter(b => b.blockType == 'BlockGroup' && b.blockGroupType == 'ListItem');
        expect(lists.length).toBe(7);
    });
    it('clones, exports and freshly repastes standard numberless lists without Word metadata', () => {
        paste(editor, wordNumberlessClipboard);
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
        checkCanonical();
    });
    it('resolves definition order and partial LFO overrides without leaking to other instances', () => {
        run(
            paragraph('Base') +
                paragraph('Override', '', 'l0 level1 lfo2') +
                paragraph('Independent', '', 'l0 level1 lfo3'),
            '@list l0:level1 {mso-level-number-format:decimal;}' +
                definition +
                '@list l0:level1 lfo2 {mso-level-number-format:roman-lower;mso-level-text:"";mso-level-start-at:4;}'
        );
        expect(['Base', 'Override', 'Independent'].map(t => style(t))).toEqual([
            'none',
            'lower-roman',
            'none',
        ]);
        expect(item('Override').closest('ol')?.start).toBe(4);
    });
    it('gives explicit standard CSS precedence over native none or decimal fallback', () => {
        run(
            paragraph('Roman', 'list-style-type:lower-roman') +
                paragraph('Hidden', 'list-style-type:none', 'l1 level1 lfo2'),
            definition + '@list l1:level1 {mso-level-number-format:decimal;}'
        );
        expect(['Roman', 'Hidden'].map(t => style(t))).toEqual(['lower-roman', 'none']);
    });
    it('does not replace explicit heading CSS with an unsupported source marker template', () => {
        run(
            '<h2 style="mso-list:l0 level1 lfo1;list-style-type:none"><span style="mso-list:Ignore">1.2 </span>Heading</h2>',
            '@list l0:level1 {mso-level-number-format:decimal;mso-level-text:"%1.%2";}'
        );
        expect(style('Heading')).toBe('none');
        expect(root.textContent).not.toContain('1.2');
    });
    it('applies an explicit numberless override while retaining the base start and other LFOs', () => {
        run(
            paragraph('Hidden', '', 'l0 level1 lfo2') + paragraph('Visible', '', 'l0 level1 lfo3'),
            '@list l0:level1 {mso-level-number-format:decimal;mso-level-start-at:7;}' +
                '@list l0:level1 lfo2 {mso-level-number-format:NoNe;mso-level-text:"";}'
        );
        expect(['Hidden', 'Visible'].map(t => style(t))).toEqual(['none', 'decimal']);
        expect(['Hidden', 'Visible'].map(t => item(t).closest('ol')?.start)).toEqual([7, 7]);
    });
    it('resolves scoped standard stylesheet and inline priority without changing siblings', () => {
        run(
            '<section class="scoped">' +
                paragraph('Scoped') +
                '</section>' +
                paragraph(
                    'Inline',
                    'list-style-type:lower-roman!important;list-style-type:decimal'
                ) +
                paragraph('Sibling', '', 'l0 level1 lfo3'),
            definition + '.scoped p {list-style-type:upper-roman}'
        );
        expect(['Scoped', 'Inline', 'Sibling'].map(t => style(t))).toEqual([
            'upper-roman',
            'lower-roman',
            'none',
        ]);
    });
    it('never infers none from absent, invalid or merely empty metadata', () => {
        run(
            paragraph('Empty') +
                paragraph('Invalid', '', 'l1 level1 lfo2') +
                '<p style="mso-list:l9 level1 lfo9"><span style="mso-list:Ignore">1. </span>Missing</p>',
            '@list l0:level1 {mso-level-text:"";}@list l1:level1 {mso-level-number-format:not-none;mso-level-text:"";}'
        );
        expect(['Empty', 'Invalid', 'Missing'].map(t => style(t))).toEqual([
            'decimal',
            'decimal',
            'decimal',
        ]);
    });
    it('keeps paragraph mso-list:none distinct from a numberless list level', () => {
        run('<p style="mso-list:none">Ordinary paragraph</p>' + paragraph('Numberless'));
        expect(root.querySelector('p')?.closest('li')).toBeNull();
        expect(root.querySelectorAll('li').length).toBe(1);
        expect(style('Numberless')).toBe('none');
    });
    it('preserves ordinary lists and ignores native aliases in non-Word content', () => {
        run(
            paragraph('Not Word') +
                '<ol start="3"><li>Ordinary</li></ol><ol style="list-style-type:none"><li>Standard</li></ol>',
            definition,
            false
        );
        expect(root.querySelectorAll('li').length).toBe(2);
        expect(style('Ordinary')).toBe('decimal');
        expect(style('Standard')).toBe('none');
        expect(root.textContent).toContain('Not Word');
    });
    ['mso-level-number-format', 'list-style-type'].forEach(property => {
        it('honors rejection of ' + property, () => {
            configure({ [property]: false });
            run(paragraph('Rejected'));
            expect(style('Rejected')).toBe('decimal');
        });
    });
    it('honors live source and emitted style transformations', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['mso-level-number-format'] = () => 'none';
            }
        });
        run(
            paragraph('Transformed'),
            '@list l0:level1 {mso-level-number-format:decimal;mso-level-text:"";}'
        );
        expect(style('Transformed')).toBe('none');
        configure({ 'list-style-type': value => (value == 'none' ? 'lower-roman' : value) });
        run(paragraph('Output'));
        expect(style('Output')).toBe('lower-roman');
    });
    it('honors style attribute rejection without restoring source list presentation', () => {
        configure({}, { style: false });
        run(paragraph('Rejected'));
        expect(root.querySelectorAll('li').length).toBe(0);
        expect(root.textContent).toContain('Rejected');
    });
    it('honors synthesized owner policies and does not restore removed standard declarations', () => {
        configure({ 'list-style-type': (value, tag) => (tag == 'OL' ? 'lower-roman' : value) });
        run(paragraph('Transformed'));
        expect(style('Transformed')).toBe('lower-roman');
        configure({}, { style: (value, tag) => (tag == 'LI' ? null : value) });
        run(paragraph('Rejected'));
        expect(style('Rejected')).toBe('decimal');
        configure({}, { style: value => value.replace('list-style-type:lower-roman', '') });
        run(paragraph('Removed', 'list-style-type:lower-roman'));
        expect(style('Removed')).toBe('decimal');
    });
    it('does not restore native none after an explicit standard style is rejected', () => {
        configure({ 'list-style-type': false });
        run(paragraph('Rejected', 'list-style-type:lower-roman'));
        expect(style('Rejected')).toBe('decimal');
    });
    it('honors disabled list style parsing', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride = { listStyle: null };
            }
        });
        run(paragraph('Disabled'));
        expect(style('Disabled')).toBe('decimal');
    });
    it('keeps source marker gutter and inline revision body formats isolated', () => {
        run(
            paragraph(
                '<ins cite="https://example.com"><s style="text-line-through:double">Body</s></ins>Plain',
                'font-size:16px'
            )
        );
        const body = root.querySelector('ins')!;
        expect(getComputedStyle(body).fontSize).toBe('16px');
        expect(getComputedStyle(root.querySelector('s')!).textDecorationStyle).toBe('double');
        expect(body.getAttribute('cite')).toBe('https://example.com');
        expect(root.querySelectorAll('ins p').length).toBe(0);
        expect(root.querySelector('li')?.textContent?.trim()).toBe('BodyPlain');
        expect(getComputedStyle(root.querySelector('li')!).listStyleType).toBe('none');
    });
    it('splits and rejoins numberless items with Enter and Backspace', () => {
        run(paragraph('LeftRight'));
        select('LeftRight', 4);
        keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
        expect(['Left', 'Right'].map(t => style(t))).toEqual(['none', 'none']);
        select('Right');
        keyboardDelete(editor, new KeyboardEvent('keydown', { key: 'Backspace', which: 8 }), {});
        expect(root.textContent).toContain('LeftRight');
        expect(root.querySelectorAll('li').length).toBe(1);
        expect(style('LeftRight')).toBe('none');
    });
    it('retains the style through indent, outdent, restart and undo redo', () => {
        run(paragraph('First') + paragraph('Second'));
        select('Second');
        setListLevel(editor, 'OL', 2);
        expect(style('Second')).toBe('none');
        expect(item('Second').parentElement?.previousElementSibling).toBe(item('First'));
        expect(item('Second').parentElement?.parentElement).toBe(item('First').parentElement);
        setListLevel(editor, 'OL', 1);
        expect(style('Second')).toBe('none');
        setListStartNumber(editor, 9);
        expect(item('Second').closest('ol')?.start).toBe(9);
        expect(style('Second')).toBe('none');
        undo(editor);
        expect(style('Second')).toBe('none');
        redo(editor);
        expect(item('Second').closest('ol')?.start).toBe(9);
        expect(style('Second')).toBe('none');
    });
    it('preserves numberless indentation without disabling explicit list type changes', () => {
        run(paragraph('First') + paragraph('Second'));
        select('Second');
        setIndentation(editor, 'indent');
        expect(style('Second')).toBe('none');
        expect(item('Second').parentElement?.previousElementSibling).toBe(item('First'));
        setIndentation(editor, 'outdent');
        expect(style('Second')).toBe('none');
        expect(item('Second').parentElement).toBe(item('First').parentElement);
        setListLevel(editor, 'UL', 1);
        expect(item('Second').parentElement?.tagName).toBe('UL');
        expect(style('Second')).toBe('disc');
    });
    it('continues a numberless list after an ordinary paragraph and restores paste on redo', () => {
        run(paragraph('First') + '<p>Interruption</p>' + paragraph('Continued'));
        expect(['First', 'Continued'].map(t => style(t))).toEqual(['none', 'none']);
        expect(item('Continued').closest('ol')?.start).toBe(2);
        undo(editor);
        expect(root.textContent).not.toContain('Continued');
        redo(editor);
        expect(['First', 'Continued'].map(t => style(t))).toEqual(['none', 'none']);
    });
});
