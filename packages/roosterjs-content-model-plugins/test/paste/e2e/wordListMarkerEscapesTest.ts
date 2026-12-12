import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { paste, redo, undo } from 'roosterjs-content-model-core';
import { wordListMarkerEscapesClipboard } from './htmlTemplates/wordListMarkerEscapesClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word list marker CSS escapes', () => {
    const id = 'word-list-marker-css-escapes';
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

    function checkMarkers(element: HTMLElement) {
        expect(
            Array.from(element.querySelectorAll('li')).map(li => li.style.listStyleType)
        ).toEqual([
            '"(1) "',
            '"(2) "',
            '"(a) "',
            '"(b) "',
            '"(1) "',
            '"(2) "',
            '"(1) "',
            '"(2) "',
            '"1) "',
            '"2) "',
        ]);
        expect(element.querySelectorAll('ol').length).toBe(5);
        expect(element.textContent).not.toContain('(a)');
        expect(element.textContent).toContain('Escaped alpha second');
    }

    it('advances supported markers through paste, clean model and export', () => {
        paste(editor, { ...wordListMarkerEscapesClipboard });
        checkMarkers(root);
        const exported = document.createElement('div');
        contentModelToDom(
            document,
            exported,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        checkMarkers(exported);
    });

    it('restores decoded templates and independent numbering after undo and redo', () => {
        paste(editor, { ...wordListMarkerEscapesClipboard });
        checkMarkers(root);
        undo(editor);
        expect(root.textContent).not.toContain('Escaped decimal first');
        redo(editor);
        checkMarkers(root);
    });

    [
        { name: 'decimal', template: String.raw`\(%1\)`, expected: ['"(1) "', '"(2) "'] },
        {
            name: 'alpha-lower',
            template: String.raw`\(%1\)`,
            expected: ['"(a) "', '"(b) "'],
        },
        {
            name: 'alpha-upper',
            template: String.raw`\(%1\)`,
            expected: ['"(A) "', '"(B) "'],
        },
        {
            name: 'roman-lower',
            template: String.raw`\(%1\)`,
            expected: ['"(i) "', '"(ii) "'],
        },
        {
            name: 'roman-upper',
            template: String.raw`\(%1\)`,
            expected: ['"(I) "', '"(II) "'],
        },
        { name: 'short hex', template: String.raw`\28 %1\29 `, expected: ['"(1) "', '"(2) "'] },
        {
            name: 'six digit hex',
            template: String.raw`\000028%1\000029`,
            expected: ['"(1) "', '"(2) "'],
        },
        {
            name: 'hex whitespace terminators',
            template: '\\28\t%1\\29\r\n',
            expected: ['"(1) "', '"(2) "'],
        },
        {
            name: 'line continuation',
            template: '(%1\\\r\n)',
            expected: ['"(1) "', '"(2) "'],
        },
        { name: 'unescaped', template: '(%1)', expected: ['"(1) "', '"(2) "'] },
        { name: 'single escape', template: String.raw`%1\)`, expected: ['"1) "', '"2) "'] },
        { name: 'literal backslash', template: String.raw`\\(%1)` },
        { name: 'hex literal backslash', template: String.raw`\5c (%1)` },
        { name: 'literal quote', template: String.raw`(%1)\"` },
        { name: 'literal apostrophe', template: "(%1)'" },
        { name: 'trailing backslash', template: '(%1)\\' },
        { name: 'null escape', template: String.raw`\0 %1` },
        { name: 'surrogate escape', template: String.raw`\d800 %1` },
        { name: 'out of range escape', template: String.raw`\110000%1` },
        { name: 'non-BMP escape', template: String.raw`\1f600 %1` },
        { name: 'custom prefix', template: String.raw`Section\(%1\)` },
        { name: 'composite template', template: String.raw`\(%1.%2\)` },
    ].forEach(({ name, template, expected }) => {
        it('decodes once without broadening supported templates: ' + name, () => {
            const format = /^(alpha|roman)-/.test(name) ? name : 'decimal';
            paste(editor, {
                ...wordListMarkerEscapesClipboard,
                rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
                    <style>@list l0:level1 {mso-level-number-format:${format};mso-level-text:"${template}";}</style>
                    </head><body><!--StartFragment-->
                    <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">(1) </span>First item</p>
                    <p style="mso-list:l0 level1 lfo1"><span style="mso-list:Ignore">(2) </span>Second item</p>
                    <!--EndFragment--></body></html>`,
            });
            const items = Array.from(root.querySelectorAll('li'));
            expect(items.map(item => getComputedStyle(item).listStyleType)).toEqual(
                expected || ['decimal', 'decimal']
            );
            expect(items.map(item => item.textContent)).toEqual(['First item', 'Second item']);
        });
    });
});
