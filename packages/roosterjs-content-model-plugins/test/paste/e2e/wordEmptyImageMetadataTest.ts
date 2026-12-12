import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { paste, redo, undo } from 'roosterjs-content-model-core';
import { wordEmptyImageMetadataClipboard } from './htmlTemplates/wordEmptyImageMetadataClipboard';
import type { ContentModelImage, IEditor } from 'roosterjs-content-model-types';

describe('Word explicit empty image metadata paste', () => {
    const id = 'word-empty-image-metadata';
    const expected = [
        { alt: '', title: null },
        { alt: null, title: null },
        { alt: 'Blue & "wide" rectangle', title: '<Rectangle> & details' },
        { alt: '', title: '' },
        { alt: null, title: '' },
    ];
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    function checkMetadata() {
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
        expect(images.map(image => ({ alt: image.alt, title: image.title }))).toEqual(
            expected.map(({ alt, title }) => ({
                alt: alt ?? undefined,
                title: title ?? undefined,
            }))
        );

        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());

        [document.getElementById(id)!, exported].forEach(root => {
            expect(
                Array.from(root.querySelectorAll('img')).map(image => ({
                    alt: image.getAttribute('alt'),
                    title: image.getAttribute('title'),
                }))
            ).toEqual(expected);
        });
    }

    it('preserves absent, empty and literal metadata through paste, model and clean export', () => {
        paste(editor, wordEmptyImageMetadataClipboard);
        checkMetadata();
    });

    it('preserves the same standard image contract outside Word input', () => {
        paste(editor, {
            ...wordEmptyImageMetadataClipboard,
            rawHtml: wordEmptyImageMetadataClipboard.rawHtml.replace(
                '<meta name="ProgId" content="Word.Document">',
                ''
            ),
        });
        checkMetadata();
    });

    it('retains explicit emptiness through undo and redo', () => {
        paste(editor, wordEmptyImageMetadataClipboard);
        undo(editor);
        expect(document.getElementById(id)!.querySelectorAll('img').length).toBe(0);
        redo(editor);
        checkMetadata();
    });
});
