import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { paste, redo, undo } from 'roosterjs-content-model-core';
import { setImageSize } from 'roosterjs-content-model-api';
import { wordImageVerticalAlignmentClipboard } from './htmlTemplates/wordImageVerticalAlignmentClipboard';
import type { ContentModelImage, IEditor } from 'roosterjs-content-model-types';

describe('Word image vertical alignment paste', () => {
    const id = 'word-image-vertical-alignment';
    const legacy = [
        'absmiddle',
        'middle',
        'top',
        'texttop',
        'absbottom',
        'bottom',
        'baseline',
    ] as const;
    const css = ['baseline', 'text-top', 'text-bottom', 'middle', '3px', '25%', 'super', 'top'];
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    function checkAlignment() {
        const model = editor.getContentModelCopy('clean');
        const images: ContentModelImage[] = [];

        model.blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                block.segments.forEach(segment => {
                    if (segment.segmentType == 'Image') {
                        images.push(segment);
                    }
                });
            }
        });
        expect(images.length).toBe(19);
        expect(images.slice(0, 7).map(image => image.format.imageAlign)).toEqual(legacy);
        expect(images.slice(9, 17).map(image => image.format.verticalAlign)).toEqual(css);

        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());

        [document.getElementById(id)!, exported].forEach(root => {
            const elements = Array.from(root.querySelectorAll('img'));
            expect(elements.slice(0, 7).map(image => image.getAttribute('align'))).toEqual(legacy);
            expect(elements.slice(0, 7).map(image => image.style.verticalAlign)).toEqual(
                legacy.map(() => '')
            );
            expect(elements.slice(9, 17).map(image => image.style.verticalAlign)).toEqual(css);
            expect(elements[7].style.cssFloat).toBe('left');
            expect(elements[8].style.cssFloat).toBe('right');
            expect(elements[17].style.verticalAlign).toBe('');
            expect(elements[18].style.verticalAlign).toBe('bottom');
        });
    }

    it('preserves image alignment through Word paste, model and clean export', () => {
        paste(editor, wordImageVerticalAlignmentClipboard);
        checkAlignment();
    });

    it('preserves standard image alignment outside Word input', () => {
        paste(editor, {
            ...wordImageVerticalAlignmentClipboard,
            rawHtml: wordImageVerticalAlignmentClipboard.rawHtml.replace(/<meta[^>]+>/g, ''),
        });
        checkAlignment();
    });

    it('retains alignment through resize, undo and redo', () => {
        paste(editor, wordImageVerticalAlignmentClipboard);
        const root = document.getElementById(id)!;
        editor.setDOMSelection({ type: 'image', image: root.querySelector('img')! });
        setImageSize(editor, '120px', '60px');
        expect(root.querySelector('img')!.width).toBe(120);
        checkAlignment();
        undo(editor);
        expect(root.querySelector('img')!.width).toBe(80);
        checkAlignment();
        redo(editor);
        expect(root.querySelector('img')!.width).toBe(120);
        checkAlignment();
    });

    it('gives stylesheet CSS precedence over the native image attribute', () => {
        const source = new DOMParser().parseFromString(
            wordImageVerticalAlignmentClipboard.rawHtml,
            'text/html'
        );
        paste(editor, {
            ...wordImageVerticalAlignmentClipboard,
            rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
                <style>img.aligned { vertical-align: text-bottom }</style></head>
                <body><!--StartFragment--><p>Before<img class="aligned" align="middle"
                src="${source.querySelector('img')!.src}" width="80" height="40">After</p>
                <!--EndFragment--></body></html>`,
        });
        const image = document.getElementById(id)!.querySelector('img')!;

        expect(image.style.verticalAlign).toBe('text-bottom');
        expect(image.getAttribute('align')).toBeNull();
    });
});
