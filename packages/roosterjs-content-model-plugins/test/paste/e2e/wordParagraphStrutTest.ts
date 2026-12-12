import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordParagraphStrutClipboard } from './htmlTemplates/wordParagraphStrutClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word paragraph font strut paste', () => {
    const id = 'word-paragraph-strut';
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
        document.getElementById(id)!.style.cssText = 'font-family:Calibri;font-size:14px';
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    function checkFonts() {
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks.find(
            block =>
                block.blockType == 'Paragraph' &&
                block.segments.some(
                    segment =>
                        segment.segmentType == 'Text' &&
                        segment.text == 'Small run, large paragraph'
                )
        );
        expect(paragraph?.blockType).toBe('Paragraph');
        if (paragraph?.blockType == 'Paragraph') {
            expect(paragraph.segmentFormat?.fontFamily).toBe('Arial');
            expect(paragraph.segmentFormat?.fontSize).toBe('24pt');
            expect(paragraph.segments[0].format.fontSize).toBe('9pt');
        }
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        [document.getElementById(id)!, exported].forEach(root => {
            const paragraphs = root.querySelectorAll('p');
            expect(paragraphs[1].style.fontFamily).toBe('Arial');
            expect(paragraphs[1].style.fontSize).toBe('24pt');
            expect(paragraphs[2].style.fontSize).toBe('24pt');
            expect(paragraphs[2].querySelector('span')!.style.fontSize).toBe('9pt');
            expect(paragraphs[3].style.fontFamily).toBe('Arial');
            expect(paragraphs[3].querySelector('span')!.style.fontFamily).toBe('"Courier New"');
        });
    }

    it('preserves source paragraph and smaller run fonts through paste, model and clean export', () => {
        paste(editor, { ...wordParagraphStrutClipboard });
        checkFonts();
    });

    it('preserves exact line boxes independently of the first text run font', () => {
        paste(editor, { ...wordParagraphStrutClipboard });
        const paragraphs = document.getElementById(id)!.querySelectorAll('p');
        const source = new DOMParser().parseFromString(
            wordParagraphStrutClipboard.rawHtml,
            'text/html'
        );
        const reference = document.createElement('div');
        reference.style.cssText = 'position:absolute;left:-2000px;width:1000px';
        const shadow = reference.attachShadow({ mode: 'open' });
        shadow.append(source.querySelector('style')!, source.body);
        document.body.appendChild(reference);
        try {
            const supplied = shadow.querySelectorAll('p');
            expect(paragraphs[1].getBoundingClientRect().height).toBe(128);
            [1, 2, 3].forEach(index => {
                expect(paragraphs[index].getBoundingClientRect().height).toBe(
                    supplied[index].getBoundingClientRect().height
                );
            });
        } finally {
            reference.remove();
        }
    });

    it('preserves the paragraph font outside Word input', () => {
        paste(editor, {
            ...wordParagraphStrutClipboard,
            rawHtml: wordParagraphStrutClipboard.rawHtml.replace(/<meta[^>]+>/g, ''),
        });
        checkFonts();
    });

    it('preserves normal line height independently of paragraph font struts', () => {
        paste(editor, { ...wordParagraphStrutClipboard });
        const paragraph = document.getElementById(id)!.querySelectorAll('p')[4];
        expect(paragraph.style.fontSize).toBe('24pt');
        expect(paragraph.style.lineHeight).toBe('normal');
    });

    it('restores paragraph and run fonts after undo and redo', () => {
        paste(editor, { ...wordParagraphStrutClipboard });
        checkFonts();
        undo(editor);
        expect(document.getElementById(id)!.textContent).not.toContain('Small run');
        redo(editor);
        checkFonts();
    });

    it('uses destination fonts for merge-format paste', () => {
        paste(editor, { ...wordParagraphStrutClipboard }, 'mergeFormat');
        const root = document.getElementById(id)!;
        const paragraph = Array.from(root.children).find(
            element => element.textContent == 'Small run, large paragraph'
        )!;
        expect(getComputedStyle(paragraph).fontSize).toBe('14px');
        expect(root.textContent).toContain('Small run, large paragraph');
        expect(root.querySelector('[style*="font-size: 24pt"]')).toBeNull();
    });

    [undefined, '18pt'].forEach(fontSize => {
        it('honors a paste font parser returning ' + fontSize, () => {
            const root = document.getElementById(id)!;
            editor.dispose();
            editor = new Editor(root as HTMLDivElement, {
                plugins: [
                    new PastePlugin(),
                    {
                        getName: () => 'Font policy',
                        initialize: () => {},
                        dispose: () => {},
                        onPluginEvent: event => {
                            if (event.eventType == 'beforePaste') {
                                event.domToModelOption.formatParserOverride.fontSize = format => {
                                    format.fontSize = fontSize;
                                };
                            }
                        },
                    },
                ],
            });
            paste(editor, {
                ...wordParagraphStrutClipboard,
                rawHtml:
                    '<html><head><meta name="ProgId" content="Word.Document"></head>' +
                    '<body><!--StartFragment--><p>Start guard</p>' +
                    '<p style="font-family:Arial;font-size:24pt">Sanitized paragraph</p>' +
                    '<p>End guard</p><!--EndFragment--></body></html>',
            });
            const paragraph = root.querySelectorAll('p')[1];
            expect(paragraph.style.fontSize).toBe(fontSize ? '18pt' : '');
            expect(root.querySelector('[style*="font-size: 24pt"]')).toBeNull();
        });
    });
});
