import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { toggleBold } from 'roosterjs-content-model-api';
import { wordBreakClearClipboard } from './htmlTemplates/wordBreakClearClipboard';
import type { IEditor, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word float-clearing breaks', () => {
    const id = 'word-break-clear';
    let editor: IEditor;
    let root: HTMLElement;

    beforeEach(() => {
        editor = initEditor(id);
        root = document.getElementById(id)!;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function pasteBreak(attributes: string, word = true) {
        paste(editor, {
            ...wordBreakClearClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                '</head><body><!--StartFragment--><p>Start guard</p>' +
                `<p>Before<br ${attributes}>After</p><p>End guard</p>` +
                '<!--EndFragment--></body></html>',
        });
    }

    function checkClear(expected: string) {
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(
            block =>
                block.blockType == 'Paragraph' &&
                block.segments.some(segment => segment.segmentType == 'Br')
        );
        if (paragraph?.blockType != 'Paragraph') {
            fail('Missing break paragraph');
            return;
        }
        const br = paragraph.segments.find(segment => segment.segmentType == 'Br')!;
        if (expected) {
            expect(br.format).toEqual(jasmine.objectContaining({ clear: expected }));
        } else {
            expect(Object.prototype.hasOwnProperty.call(br.format, 'clear')).toBeFalse();
        }
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        expect(root.querySelector('br')!.style.clear).toBe(expected);
        expect(exported.querySelector('br')!.style.clear).toBe(expected);
        expect(exported.querySelector('br')!.hasAttribute('clear')).toBeFalse();
    }

    [
        ['clear="all"', 'both'],
        ['clear="left"', 'left'],
        ['clear="right"', 'right'],
        ['clear="none"', 'none'],
        ['clear="ALL"', 'both'],
        ['', ''],
        ['clear=""', ''],
        ['clear="both"', ''],
        ['clear="garbage"', ''],
        ['clear="all" style="clear:none"', 'none'],
        ['clear="none" style="clear:both"', 'both'],
        ['clear="right" style="clear:left"', 'left'],
        ['clear="left" style="clear:invalid"', 'left'],
        ['style="clear:both"', 'both'],
    ].forEach(([attributes, expected]) => {
        it('roundtrips ' + attributes, () => {
            pasteBreak(attributes);
            checkClear(expected);
        });
    });

    it('supports standard HTML outside Word', () => {
        pasteBreak('clear="all"', false);
        checkClear('both');
    });

    function configure(
        styles: Record<string, ValueSanitizer>,
        attributes: Record<string, ValueSanitizer> = {}
    ) {
        editor.dispose();
        editor = new Editor(root as HTMLDivElement, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
    }

    it('honors source attribute rejection', () => {
        configure({}, { clear: false });
        pasteBreak('clear="all"');
        checkClear('');
    });

    it('honors source attribute replacement before translating', () => {
        configure({}, { clear: () => 'right' });
        pasteBreak('clear="all"');
        checkClear('right');
    });

    it('does not interpret invalid source sanitizer output as CSS', () => {
        configure({}, { clear: () => 'both' });
        pasteBreak('clear="all"');
        checkClear('');
    });

    it('honors destination CSS rejection for translated native clearing', () => {
        configure({ clear: false });
        pasteBreak('clear="all"');
        checkClear('');
    });

    it('honors destination CSS replacement for translated native clearing', () => {
        configure({ clear: () => 'left' });
        pasteBreak('clear="all"');
        checkClear('left');
    });

    it('does not resurrect attributes after rejecting higher-priority CSS', () => {
        configure({ clear: false });
        pasteBreak('clear="all" style="clear:none"');
        checkClear('');
    });

    it('applies destination CSS replacement once', () => {
        const sanitizer = jasmine.createSpy('clear').and.returnValue('right');
        configure({ clear: sanitizer });
        pasteBreak('clear="all" style="clear:both"');
        checkClear('right');
        expect(sanitizer).toHaveBeenCalledTimes(1);
        expect(sanitizer).toHaveBeenCalledWith('both', 'br');
    });

    it('rejects invalid destination sanitizer output', () => {
        configure({ clear: () => 'both;color:red' });
        pasteBreak('clear="all"');
        checkClear('');
        expect(root.querySelector('br')!.style.color).toBe('');
    });

    it('retains explicit CSS when native attributes are rejected', () => {
        configure({}, { clear: false });
        pasteBreak('clear="all" style="clear:left"');
        checkClear('left');
    });

    it('does not manufacture clearing on a plain break via sanitizer defaults', () => {
        configure({ clear: () => 'both' }, { clear: () => 'all' });
        pasteBreak('');
        checkClear('');
    });

    it('preserves clearing through undo, redo, selection formatting and clean clone', () => {
        pasteBreak('clear="all"');
        checkClear('both');
        undo(editor);
        expect(root.textContent).not.toContain('After');
        redo(editor);
        checkClear('both');
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBold(editor);
        checkClear('both');
        expect(root.querySelector('b')).not.toBeNull();
    });

    it('preserves every canonical native and CSS control', () => {
        paste(editor, { ...wordBreakClearClipboard });
        const paragraphs = Array.from(root.querySelectorAll('p')).filter(paragraph =>
            paragraph.textContent?.startsWith('Before ')
        );
        expect(paragraphs.map(paragraph => paragraph.querySelector('br')!.style.clear)).toEqual([
            'both',
            'both',
            'left',
            'right',
            'right',
            'none',
            'none',
            'both',
        ]);
    });
});
