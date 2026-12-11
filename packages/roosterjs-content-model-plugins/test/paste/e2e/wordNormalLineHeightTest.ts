import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordNormalLineHeightClipboard } from './htmlTemplates/wordNormalLineHeightClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word normal line height paste', () => {
    const id = 'word-normal-line-height';
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
        document.getElementById(id)!.style.cssText = 'font-family:Calibri;font-size:14px';
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    function checkNormal() {
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(
            block =>
                block.blockType == 'Paragraph' &&
                block.segments.some(
                    segment => segment.segmentType == 'Text' && segment.text == 'Arial small run'
                )
        );
        expect(paragraph?.blockType).toBe('Paragraph');
        if (paragraph?.blockType == 'Paragraph') {
            expect(paragraph.format.lineHeight).toBe('normal');
            expect(paragraph.segmentFormat?.fontSize).toBe('24pt');
            expect(paragraph.segments[0].format.fontSize).toBe('9pt');
        }
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        [document.getElementById(id)!, exported].forEach(root => {
            const paragraphs = root.querySelectorAll('p');
            [1, 2, 3, 4, 5].forEach(index => {
                expect(paragraphs[index].style.lineHeight).toBe('normal');
            });
            expect(paragraphs[2].style.fontSize).toBe('24pt');
            expect(paragraphs[2].querySelector('span')!.style.fontSize).toBe('9pt');
        });
    }

    it('preserves class and inline normal through paste, clean model and export', () => {
        paste(editor, { ...wordNormalLineHeightClipboard });
        checkNormal();
    });

    it('uses source font metrics across fonts and smaller runs', () => {
        paste(editor, { ...wordNormalLineHeightClipboard });
        const paragraphs = document.getElementById(id)!.querySelectorAll('p');
        const source = new DOMParser().parseFromString(
            wordNormalLineHeightClipboard.rawHtml,
            'text/html'
        );
        const reference = document.createElement('div');
        reference.style.cssText = 'position:absolute;left:-2000px;width:1000px';
        const shadow = reference.attachShadow({ mode: 'open' });
        shadow.append(source.querySelector('style')!, source.body);
        document.body.appendChild(reference);
        try {
            const supplied = shadow.querySelectorAll('p');
            [1, 2, 3, 4, 5, 6, 7].forEach(index => {
                expect(getComputedStyle(paragraphs[index]).lineHeight).toBe(
                    getComputedStyle(supplied[index]).lineHeight
                );
                expect(paragraphs[index].getBoundingClientRect().height).toBe(
                    supplied[index].getBoundingClientRect().height
                );
            });
        } finally {
            reference.remove();
        }
    });

    it('retains intentional percentage compatibility, unitless and fixed controls', () => {
        paste(editor, { ...wordNormalLineHeightClipboard });
        const paragraphs = document.getElementById(id)!.querySelectorAll('p');
        expect(paragraphs[6].style.lineHeight).toBe('1.2');
        expect(paragraphs[7].style.lineHeight).toBe('48pt');
        expect(paragraphs[8].style.lineHeight).toBe('1.2');
    });

    it('restores normal and run formatting after undo and redo', () => {
        paste(editor, { ...wordNormalLineHeightClipboard });
        checkNormal();
        undo(editor);
        expect(document.getElementById(id)!.textContent).not.toContain('Arial small run');
        redo(editor);
        checkNormal();
    });

    it('matches non-Word normal semantics', () => {
        paste(editor, {
            ...wordNormalLineHeightClipboard,
            rawHtml: wordNormalLineHeightClipboard.rawHtml.replace(/<meta[^>]+>/g, ''),
        });
        checkNormal();
    });

    it('retains explicit normal inside a fixed-height container', () => {
        paste(editor, {
            ...wordNormalLineHeightClipboard,
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document"></head>' +
                '<body><!--StartFragment--><p>Start guard</p><div style="line-height:64px">' +
                '<p style="line-height:normal">Nested normal</p></div>' +
                '<p>End guard</p><!--EndFragment--></body></html>',
        });
        const paragraph = Array.from(document.getElementById(id)!.querySelectorAll('p')).find(
            element => element.textContent == 'Nested normal'
        )!;
        expect(paragraph.style.lineHeight).toBe('normal');
        expect(getComputedStyle(paragraph).lineHeight).toBe('normal');
    });

    [undefined, '2'].forEach(lineHeight => {
        it('honors a line-height sanitizer returning ' + lineHeight, () => {
            const root = document.getElementById(id)!;
            editor.dispose();
            editor = new Editor(root as HTMLDivElement, {
                plugins: [
                    new PastePlugin(),
                    {
                        getName: () => 'Line-height policy',
                        initialize: () => {},
                        dispose: () => {},
                        onPluginEvent: event => {
                            if (event.eventType == 'beforePaste') {
                                event.domToModelOption.formatParserOverride.lineHeight = format => {
                                    format.lineHeight = lineHeight;
                                };
                            }
                        },
                    },
                ],
            });
            paste(editor, { ...wordNormalLineHeightClipboard });
            const paragraph = root.querySelectorAll('p')[2];
            expect(paragraph.style.lineHeight).toBe(lineHeight || '');
            const model = editor.getContentModelCopy('clean');
            const exported = document.createElement('div');
            contentModelToDom(document, exported, model, createModelToDomContext());
            expect(exported.querySelectorAll('p')[2].style.lineHeight).toBe(lineHeight || '');
        });
    });

    ['mergeFormat', 'asPlainText'].forEach((type: 'mergeFormat' | 'asPlainText') => {
        it('preserves destination formatting for ' + type, () => {
            const root = document.getElementById(id)!;
            root.style.lineHeight = '2';
            paste(editor, { ...wordNormalLineHeightClipboard }, type);
            expect(root.textContent).toContain('Normal line height comparison');
            if (type == 'asPlainText') {
                expect(root.querySelector('[style*="line-height"]')).toBeNull();
            }
            expect(root.querySelector('[style*="font-size: 24pt"]')).toBeNull();
            expect(root.style.lineHeight).toBe('2');
        });
    });
});
