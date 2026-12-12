import {
    contentModelToDom,
    createDomToModelContext,
    createModelToDomContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { paste, redo, undo } from 'roosterjs-content-model-core';
import { processPastedContentFromWordDesktop } from '../../../lib/paste/WordDesktop/processPastedContentFromWordDesktop';
import { wordMarkerItalicClipboard } from './htmlTemplates/wordMarkerItalicClipboard';
import type { DomToModelOption, IEditor } from 'roosterjs-content-model-types';

describe('Word italic marker rendering', () => {
    const id = 'word-marker-italic';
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

    function expectItem(index: number, marker: string, body: string[]) {
        const item = root.querySelectorAll('li')[index];
        const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        const styles: string[] = [];
        let node: Node | null;

        while ((node = walker.nextNode())) {
            if (node.textContent!.trim()) {
                styles.push(getComputedStyle(node.parentElement!).fontStyle);
            }
        }

        expect(getComputedStyle(item, '::marker').fontStyle).toBe(marker);
        expect(styles).toEqual(body);
    }

    it('captures italic marker formatting separately from ordinary body before rendering', () => {
        const html = wordMarkerItalicClipboard.rawHtml!;
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const options: DomToModelOption = {};
        processPastedContentFromWordDesktop(options, html);
        const model = domToContentModel(doc.body, createDomToModelContext(undefined, options));
        const item = model.blocks.find(
            block => block.blockType == 'BlockGroup' && block.blockGroupType == 'ListItem'
        );

        expect(item).toBeDefined();
        if (item?.blockType == 'BlockGroup' && item.blockGroupType == 'ListItem') {
            expect(item.formatHolder.format.italic).toBeTrue();
            const paragraph = item.blocks[0];
            expect(paragraph.blockType).toBe('Paragraph');
            if (paragraph.blockType == 'Paragraph') {
                const body = paragraph.segments.find(
                    segment => segment.segmentType == 'Text' && segment.text == 'Ordinary body'
                );
                expect(body).toBeDefined();
                expect(body?.format.italic).not.toBeTrue();
            }
        }
    });

    it('renders italic markers while preserving ordinary, explicit and inherited body styles', () => {
        paste(editor, { ...wordMarkerItalicClipboard });
        expect(root.querySelectorAll('li').length).toBe(7);
        expect(root.querySelector('li')!.textContent).toBe('Ordinary body');
        expectItem(0, 'italic', ['normal']);
        expectItem(2, 'italic', ['italic']);
        expectItem(3, 'italic', ['italic']);
        expectItem(4, 'italic', ['normal']);
        expectItem(5, 'normal', ['normal']);
        expectItem(6, 'normal', ['italic']);
    });

    it('preserves mixed body runs with an inline CSS italic marker', () => {
        paste(editor, { ...wordMarkerItalicClipboard });
        expectItem(1, 'italic', ['normal', 'italic', 'normal']);
    });

    it('retains independent marker and body styles when exporting the clean model', () => {
        paste(editor, { ...wordMarkerItalicClipboard });
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        root.replaceChildren(...Array.from(output.childNodes));
        expectItem(0, 'italic', ['normal']);
        expectItem(1, 'italic', ['normal', 'italic', 'normal']);
    });

    it('retains independent marker and body styles through undo and redo', () => {
        paste(editor, { ...wordMarkerItalicClipboard });
        undo(editor);
        expect(root.querySelector('li')).toBeNull();
        redo(editor);
        expectItem(0, 'italic', ['normal']);
    });

    it('preserves non-Word list inheritance and ordinary inline italic text', () => {
        paste(editor, {
            ...wordMarkerItalicClipboard,
            rawHtml:
                '<p>Plain <i>Inline italic</i> Plain again</p><ol style="font-style:italic"><li>Inherited italic</li><li><span style="font-style:normal">Normal body</span></li></ol>',
        });
        expect(root.querySelector('i')!.textContent).toBe('Inline italic');
        expect(getComputedStyle(root.querySelector('i')!).fontStyle).toBe('italic');
        expectItem(0, 'italic', ['italic']);
        expectItem(1, 'italic', ['normal']);
    });
});
