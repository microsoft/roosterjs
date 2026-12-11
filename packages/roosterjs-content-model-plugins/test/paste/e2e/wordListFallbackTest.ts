import { initEditor } from './testUtils';
import { Editor, paste } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordListFallbackClipboard } from './htmlTemplates/wordListFallbackClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word list fallback paste', () => {
    const id = 'WordListFallbackPaste';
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

    it('preserves unknown markers without duplicating defined or native numbering', () => {
        paste(editor, { ...wordListFallbackClipboard });

        expect(root.textContent).toContain('A. Alpha item');
        expect(root.textContent).toContain('B. Beta item');
        expect(root.textContent).toContain('IV. Nested marker');
        expect(Array.from(root.querySelectorAll('li')).map(item => item.textContent)).toEqual([
            'Defined decimal item',
            'Native list control',
        ]);
        expect(root.querySelector('b')?.textContent).toBe('Word Desktop: partial list selection');
    });

    it('keeps ordinary HTML unchanged', () => {
        paste(editor, {
            types: ['text/html'],
            text: '',
            image: null,
            customValues: {},
            rawHtml: '<p><span style="mso-list:Ignore">A. </span>Ordinary HTML</p>',
        });

        expect(root.textContent).toBe('A. Ordinary HTML');
        expect(root.querySelector('li')).toBeNull();
    });

    it('applies configured sanitizers to preserved marker content', () => {
        editor.dispose();
        editor = new Editor(root as HTMLDivElement, {
            plugins: [
                new PastePlugin(undefined, {
                    additionalAllowedTags: ['custom-marker'],
                    additionalDisallowedTags: [],
                    attributeSanitizers: { title: false },
                    styleSanitizers: { color: false },
                }),
            ],
        });
        paste(editor, {
            types: ['text/html'],
            text: '',
            image: null,
            customValues: {},
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document"></head><body>' +
                '<p style="mso-list:l7 level1 lfo7"><span style="mso-list:Ignore">' +
                '<custom-marker title="Rejected title" style="color:red">IV.</custom-marker> ' +
                '</span>Item</p></body></html>',
        });

        expect(root.textContent).toBe('IV. Item');
        expect(root.querySelector('custom-marker')).not.toBeNull();
        expect(root.querySelector('custom-marker')?.hasAttribute('title')).toBeFalse();
        expect(root.querySelector('[style*="red"]')).toBeNull();
    });
});
