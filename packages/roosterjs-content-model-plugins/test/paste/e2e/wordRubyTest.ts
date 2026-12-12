import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordRubyClipboard } from './htmlTemplates/wordRubyClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word ruby layout', () => {
    const id = 'word-ruby';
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

    function exportContent() {
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        return output;
    }

    it('does not introduce block children in ruby, annotations or fallback parentheses', () => {
        paste(editor, wordRubyClipboard);
        const ruby = root.querySelector('ruby')!;

        expect(ruby.querySelector('div,p')).toBeNull();
        expect(ruby.querySelector('rt')!.textContent).toBe('reading');
        expect(Array.from(ruby.querySelectorAll('rp')).map(rp => rp.textContent)).toEqual([
            '(',
            ')',
        ]);
        expect(root.textContent!.replace(/\u00a0/g, ' ')).toContain(
            'Before LONG BASE TEXT(reading) After'
        );
        expect(
            Array.from(root.querySelectorAll('ruby')[1].querySelectorAll('rt')).map(
                rt => rt.textContent
            )
        ).toEqual(['a', 'b']);
    });

    it('lays out the annotation above and horizontally over the base', () => {
        paste(editor, wordRubyClipboard);
        const ruby = root.querySelector('ruby')!;
        const range = document.createRange();
        range.selectNodeContents(ruby.querySelector('b')!);
        const base = range.getBoundingClientRect();
        range.selectNodeContents(ruby.querySelector('rt')!);
        const annotation = range.getBoundingClientRect();

        expect(base.width).toBeGreaterThan(0);
        expect(annotation.width).toBeGreaterThan(0);
        expect(annotation.top).toBeLessThan(base.top);
        expect(annotation.bottom).toBeLessThan(base.bottom);
        expect(annotation.right).toBeGreaterThan(base.left);
        expect(annotation.left).toBeLessThan(base.right);
    });

    it('preserves inherited run styling and the surrounding paragraph formatting', () => {
        paste(editor, wordRubyClipboard);
        const ruby = root.querySelector('ruby')!;
        const base = getComputedStyle(ruby.querySelector('b')!);
        const annotation = getComputedStyle(ruby.querySelector('rt')!);

        expect(base.fontSize).toBe('32px');
        expect(base.fontFamily).toContain('Calibri');
        expect(base.fontWeight).toBe('700');
        expect(base.color).toBe('rgb(0, 0, 128)');
        expect(annotation.fontSize).toBe('16px');
        expect(annotation.color).toBe('rgb(255, 0, 0)');
        expect(ruby.closest('p')!.style.lineHeight).toBe('1.8');
        expect(ruby.closest('p')!.style.textAlign).toBe('center');
    });

    it('keeps a clean disconnected model export free of block wrappers', () => {
        paste(editor, wordRubyClipboard);
        const output = exportContent();

        expect(output.querySelectorAll('ruby').length).toBe(2);
        expect(output.querySelector('ruby div,ruby p')).toBeNull();
        expect(output.querySelector('b')!.textContent).toBe('LONG BASE TEXT');
        expect(output.querySelector('rt')!.style.fontSize).toBe('16px');
    });

    it('preserves standard non-Word ruby layout', () => {
        paste(editor, {
            ...wordRubyClipboard,
            rawHtml: wordRubyClipboard.rawHtml.replace(
                '<meta name="ProgId" content="Word.Document">',
                ''
            ),
        });

        expect(root.querySelectorAll('ruby').length).toBe(2);
        expect(root.querySelector('ruby div,ruby p')).toBeNull();
        expect(root.querySelector('ruby')!.closest('p')!.style.lineHeight).toBe('150%');
    });

    it('retains inline ruby layout through paste undo and redo', () => {
        paste(editor, wordRubyClipboard);
        undo(editor);
        expect(root.querySelector('ruby')).toBeNull();
        redo(editor);

        expect(root.querySelectorAll('ruby').length).toBe(2);
        expect(root.querySelector('ruby div,ruby p')).toBeNull();
        expect(root.querySelector('rt')!.textContent).toBe('reading');
    });

    it('honors configured sanitizers on ruby and annotations', () => {
        editor.dispose();
        editor = new Editor(root as HTMLDivElement, {
            plugins: [
                new PastePlugin(undefined, {
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                    styleSanitizers: { color: () => 'green' },
                    attributeSanitizers: { title: false },
                }),
            ],
        });
        paste(editor, {
            ...wordRubyClipboard,
            rawHtml: wordRubyClipboard.rawHtml
                .replace('<ruby style=', '<ruby title="remove ruby title" style=')
                .replace('<rt\n', '<rt title="remove annotation title"\n'),
        });

        const ruby = root.querySelector('ruby')!;
        const annotation = ruby.querySelector('rt')!;
        expect(ruby.hasAttribute('title')).toBeFalse();
        expect(annotation.hasAttribute('title')).toBeFalse();
        expect(getComputedStyle(annotation).color).toBe('rgb(0, 128, 0)');
        expect(getComputedStyle(annotation).fontSize).toBe('16px');
        expect(annotation.textContent).toBe('reading');
    });
});
