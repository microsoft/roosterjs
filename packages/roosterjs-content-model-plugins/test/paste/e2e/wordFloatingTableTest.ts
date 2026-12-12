import { initEditor } from './testUtils';
import { paste } from 'roosterjs-content-model-core';
import { wordFloatingTableClipboard } from './htmlTemplates/wordFloatingTableClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word floating table alignment', () => {
    const id = 'word-floating-table';
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
        paste(editor, wordFloatingTableClipboard);
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    ['left', 'right'].forEach((side, index) => {
        it('retains the supplied ' + side + ' floating table alignment', () => {
            const table = document.getElementById(id)!.querySelectorAll('table')[index];

            expect(table.getAttribute('align')).toBe(side);
            expect(getComputedStyle(table).cssFloat).toBe(side);

            if (side == 'right') {
                expect(getComputedStyle(table).direction).toBe('rtl');
            }
        });
    });

    it('retains the existing center-alignment normalization', () => {
        const table = document.getElementById(id)!.querySelectorAll('table')[2];

        expect(table.getAttribute('align')).toBeNull();
        expect(getComputedStyle(table).cssFloat).toBe('none');
    });
});
