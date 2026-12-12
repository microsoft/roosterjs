import { applySegmentFormat, clearFormat, setHeadingLevel } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createContentModelDocument,
    createModelToDomContext,
    createParagraph,
    createSelectionMarker,
    createText,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { splitParagraph } from '../../../lib/edit/utils/splitParagraph';
import { wordOutlineHeadingClipboard } from './htmlTemplates/wordOutlineHeadingClipboard';
import type {
    DomToModelOption,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word outline heading semantics', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-outline-heading');
        root = document.getElementById('word-outline-heading') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(body: string, word = true, head = '') {
        paste(editor, {
            ...wordOutlineHeadingClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body><!--StartFragment--><p>Start guard</p>' +
                body +
                '<p>End guard</p><!--EndFragment--></body></html>',
        });
    }

    function paragraph(text = 'Target'): HTMLElement {
        return Array.from(root.querySelectorAll<HTMLElement>('p,div,h1,h2,h3,li')).find(
            element => element.textContent == text
        )!;
    }

    function select() {
        const range = document.createRange();
        range.selectNodeContents(paragraph());
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    function heading(level: string | null, text = 'Target') {
        expect(paragraph(text).getAttribute('role')).toBe(level ? 'heading' : null);
        expect(paragraph(text).getAttribute('aria-level')).toBe(level);
    }

    function configure(
        attributes: Record<string, ValueSanitizer> = {},
        styles: Record<string, ValueSanitizer> = {},
        later?: (event: PluginEvent) => void,
        defaultDomToModelOptions?: DomToModelOption
    ) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            defaultDomToModelOptions,
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Outline policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('projects native class and inline levels without importing heading typography', () => {
        paste(editor, wordOutlineHeadingClipboard);
        ['Native stylesheet seven', 'Native inline two', 'Native inline nine'].forEach(
            (text, index) => {
                heading(['7', '2', '9'][index], text);
                expect(paragraph(text).tagName).toBe('P');
                expect(getComputedStyle(paragraph(text)).fontSize).toBe('24px');
                expect(getComputedStyle(paragraph(text)).fontWeight).toBe('400');
                expect(getComputedStyle(paragraph(text)).marginTop).toBe('0px');
            }
        );
        heading('7', 'Standard heading seven');
        heading(null, 'Body text reset');
        heading(null, 'Invalid native control');
        expect(paragraph('Ordinary H2 control').tagName).toBe('H2');
        expect(paragraph('Ordinary H2 control').getAttribute('aria-level')).toBeNull();
        expect(paragraph('Explicit note control').getAttribute('role')).toBe('note');
    });

    it('retains the independent paragraph strut and smaller run geometry', () => {
        paste(editor, wordOutlineHeadingClipboard);
        const target = paragraph('Small run large heading strut');
        heading('7', target.textContent!);
        expect(getComputedStyle(target).fontSize).toBe('24px');
        expect(getComputedStyle(target.querySelector('span')!).fontSize).toBe('12px');
        expect(target.getBoundingClientRect().height).toBe(
            paragraph('Native stylesheet seven').getBoundingClientRect().height
        );
    });

    it('supports all native levels as one semantic capability and rejects malformed levels', () => {
        const values = ['1', '3', '4', '5', '6', '8', '0', '10', '-1', '2x', '2.5', 'body-text'];
        run(
            values
                .map(value => '<p style="mso-outline-level:' + value + '">' + value + '</p>')
                .join('')
        );
        values.forEach((value, index) => heading(index < 6 ? value : null, value));
    });

    it('keeps explicit tags roles and even rejected semantic authority above native fallback', () => {
        run(
            '<p role="note" style="mso-outline-level:7">Note</p>' +
                '<p role="heading" aria-level="3" style="mso-outline-level:9">Target</p>' +
                '<p role="" style="mso-outline-level:7">Empty</p>' +
                '<h2 style="mso-outline-level:9">H2</h2>'
        );
        heading('3');
        expect(paragraph('Note').getAttribute('role')).toBe('note');
        heading(null, 'Empty');
        expect(paragraph('H2').getAttribute('aria-level')).toBeNull();
    });

    it('never promotes list containers or inherits a parent heading into descendant paragraphs', () => {
        run(
            '<ul><li style="mso-outline-level:7">List</li></ul>' +
                '<div role="heading" aria-level="7"><p>Target</p></div>'
        );
        expect(root.querySelector('li')!.getAttribute('role')).not.toBe('heading');
        heading(null);
    });

    it('clones typed semantics exports and freshly repastes without Word metadata', () => {
        run('<p role="heading" aria-level="7">Target</p>', false);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const block = model.blocks.find(
            b =>
                b.blockType == 'Paragraph' &&
                b.segments.some(s => s.segmentType == 'Text' && s.text == 'Target')
        );
        expect(block?.format).toEqual(jasmine.objectContaining({ role: 'heading', ariaLevel: 7 }));
        const output = document.createElement('div');
        contentModelToDom(document, output, model, createModelToDomContext());
        expect(output.innerHTML).not.toContain('mso-');
        configure();
        run(output.innerHTML, false);
        heading('7');
    });

    it('preserves generic roles and standard positive levels beyond Word range without clamping', () => {
        run('<p role="heading" aria-level="12">Target</p><p role="note">Note</p>', false);
        heading('12');
        expect(paragraph('Note').getAttribute('role')).toBe('note');
    });

    it('does not parse malformed generic ARIA levels as valid integers', () => {
        run('<p role="heading" aria-level="7x">Target</p>', false);
        expect(paragraph().getAttribute('aria-level')).toBeNull();
    });

    it('preserves semantics through segment edits undo and redo', () => {
        run('<p style="mso-outline-level:7">Target</p>');
        select();
        applySegmentFormat(editor, { textColor: 'blue' });
        heading('7');
        undo(editor);
        heading('7');
        redo(editor);
        heading('7');
    });

    it('splits portable paragraph semantics along with editable text', () => {
        const paragraph = createParagraph(false);
        Object.assign(paragraph.format, { role: 'heading', ariaLevel: 7 });
        const marker = createSelectionMarker();
        paragraph.segments.push(createText('left'), marker, createText('right'));
        const model = createContentModelDocument();
        model.blocks.push(paragraph);
        const next = splitParagraph({ paragraph, marker, path: [model] });

        expect(next.format).toEqual({ role: 'heading', ariaLevel: 7 });
        expect(next.segments[1]).toEqual(createText('right'));
        expect(paragraph.segments).toEqual([createText('left')]);
        expect(paragraph.format).toEqual({ role: 'heading', ariaLevel: 7 });
    });

    [0, 2].forEach(level => {
        it('user heading API replaces outline and ARIA overrides with level ' + level, () => {
            run('<p style="mso-outline-level:7">Target</p>');
            heading('7');
            select();
            setHeadingLevel(editor, level as 0 | 2);
            heading(null);
            expect(paragraph().tagName).toBe(level ? 'H2' : 'P');
            undo(editor);
            heading('7');
        });
    });

    it('clear format removes semantic heading state from a cloned paragraph', () => {
        run('<p role="heading" aria-level="7">Target</p>', false);
        heading('7');
        select();
        clearFormat(editor);
        heading(null);
        expect(root.textContent).toContain('Target');
        undo(editor);
        heading('7');
    });

    ['role', 'aria-level'].forEach(attribute => {
        it('honors target rejection for native and generic ' + attribute, () => {
            configure({ [attribute]: false });
            run('<p style="mso-outline-level:7">Target</p>');
            expect(paragraph().getAttribute('role')).not.toBe('heading');
            configure({ [attribute]: false });
            run('<p role="heading" aria-level="7" style="mso-outline-level:9">Target</p>');
            expect(paragraph().getAttribute(attribute)).toBeNull();
            expect(paragraph().getAttribute('aria-level')).not.toBe('9');
        });
    });

    it('honors canonical sanitizer transformations on both projected and supplied attributes', () => {
        for (const body of [
            '<p style="mso-outline-level:7">Target</p>',
            '<p role="heading" aria-level="7">Target</p>',
        ]) {
            configure({ role: () => 'note', 'aria-level': () => '5' });
            run(body);
            expect(paragraph().getAttribute('role')).toBe('note');
            expect(paragraph().getAttribute('aria-level')).toBe('5');
        }
    });

    it('honors native style rejection and transforms body-text before projection', () => {
        configure({}, { 'mso-outline-level': false });
        run('<p style="mso-outline-level:7">Target</p>');
        heading(null);
        configure({ style: false });
        run('<p style="mso-outline-level:7">Target</p>');
        heading(null);
        configure({}, { 'mso-outline-level': () => 'body-text' });
        run('<p style="mso-outline-level:7">Target</p>');
        heading(null);
    });

    ['role', 'aria'].forEach(key => {
        it('honors live and default canonical parser disabling for ' + key, () => {
            configure({}, {}, event => {
                if (event.eventType == 'beforePaste') {
                    event.domToModelOption.formatParserOverride[key as 'role' | 'aria'] = null;
                }
            });
            run('<p style="mso-outline-level:7">Target</p>');
            heading(null);
            configure({}, {}, undefined, { formatParserOverride: { [key]: null } });
            run('<p style="mso-outline-level:7">Target</p>');
            heading(null);
        });
    });

    it('uses canonical parser transforms instead of separately recovering native semantics', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.role = format => {
                    format.role = 'note';
                };
            }
        });
        run('<p style="mso-outline-level:7">Target</p>');
        expect(paragraph().getAttribute('role')).toBe('note');
    });
});
