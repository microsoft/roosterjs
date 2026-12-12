import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordMixedImageHtmlClipboard } from './htmlTemplates/wordMixedImageHtmlClipboard';
import type { ClipboardData, IEditor, PasteType } from 'roosterjs-content-model-types';

describe('Word selected-picture no-text metadata route', () => {
    const alt = 'Blue & "wide" rectangle — emitted description';
    const id = 'word-mixed-image-html';
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        root = document.createElement('div');
        root.id = id;
        document.body.appendChild(root);
        editor = new Editor(root, { plugins: [new PastePlugin()] });
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(data: Partial<ClipboardData> = {}, type: PasteType = 'normal') {
        paste(editor, { ...wordMixedImageHtmlClipboard, ...data }, type);
        return root.querySelector('img')!;
    }

    function html(body: string) {
        return `<html><head><meta name="ProgId" content="Word.Document"></head><body>${body}</body></html>`;
    }

    function checkExport() {
        const model = editor.getContentModelCopy('clean');
        const paragraph = model.blocks[0];
        expect(paragraph.blockType).toBe('Paragraph');
        if (paragraph.blockType == 'Paragraph') {
            const image = paragraph.segments.find(segment => segment.segmentType == 'Image');
            expect(image?.segmentType).toBe('Image');
            if (image?.segmentType == 'Image') {
                expect(image.alt).toBe(alt);
                expect(image.src).toBe(wordMixedImageHtmlClipboard.imageDataUri!);
            }
        }
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        expect(exported.querySelector('img')?.getAttribute('alt')).toBe(alt);
        return exported.innerHTML;
    }

    it('retains emitted alt through model and export without taking HTML geometry or source', () => {
        const image = run({
            rawHtml: html(
                `<p><img src="file:///C:/Word/image001.png" alt='${alt}' width="160"
                height="80" title="Unqualified tooltip" onerror="alert(1)" style="float:right"></p>`
            ),
        });
        expect(image.getAttribute('alt')).toBe(alt);
        expect(image.src).toBe(wordMixedImageHtmlClipboard.imageDataUri!);
        expect(image.getAttribute('width')).toBeNull();
        expect(image.getAttribute('height')).toBeNull();
        expect(image.style.width).toBe('');
        expect(image.style.height).toBe('');
        expect(image.style.cssFloat).toBe('');
        expect(image.getAttribute('title')).toBeNull();
        expect(image.getAttribute('onerror')).toBeNull();
        checkExport();
    });

    it('preserves metadata through undo, redo and generic HTML export/repaste', () => {
        run();
        undo(editor);
        expect(root.querySelector('img')).toBeNull();
        redo(editor);
        const exported = checkExport();
        undo(editor);
        run({ rawHtml: exported, imageDataUri: null, types: ['text/html'] });
        checkExport();
    });

    it('preserves alt when merging format', () => {
        expect(run({}, 'mergeFormat').getAttribute('alt')).toBe(alt);
    });

    it('keeps the existing explicit image and plain-text paste choices', () => {
        expect(run({}, 'asImage').getAttribute('alt')).toBeNull();
        undo(editor);
        run({}, 'asPlainText');
        expect(root.querySelector('img')).toBeNull();
        expect(root.textContent).toBe('');
    });

    it('keeps HTML-only and SPACE-text routes unchanged', () => {
        expect(run({ imageDataUri: null }).getAttribute('alt')).toBe(alt);
        undo(editor);
        expect(run({ text: ' ' }).getAttribute('alt')).toBe(alt);
        expect(root.querySelector('img')?.style.width).toBe('160px');
    });

    it('leaves generic and unadvertised cross-flavor associations alone', () => {
        const rawHtml = wordMixedImageHtmlClipboard.rawHtml!.replace(
            '<meta name="ProgId" content="Word.Document">',
            ''
        );
        expect(run({ rawHtml }).getAttribute('alt')).toBeNull();
        undo(editor);
        expect(run({ types: ['text/html'] }).getAttribute('alt')).toBeNull();
        undo(editor);
        expect(run({ types: ['image/png'] }).getAttribute('alt')).toBeNull();
        undo(editor);
        expect(
            run({ types: ['text/html', 'text/plain', 'image/png'] }).getAttribute('alt')
        ).toBeNull();
    });

    [
        '<img src="file:///a.png" alt="First"><img src="file:///b.png" alt="Second">',
        '<p><img src="file:///a.png" alt="Picture">Additional selected content</p>',
        '<a href="https://example.com"><img src="file:///a.png" alt="Linked picture"></a>',
        '<table><tr><td><img src="file:///a.png" alt="Cell picture"></td></tr></table>',
        '<p><img src="file:///a.png" alt="Picture"><svg></svg></p>',
        '<p hidden><img src="file:///a.png" alt="Hidden picture"></p>',
        '<p><img alt="Missing source"></p>',
    ].forEach(body => {
        it('declines ambiguous or nonordinary selected content: ' + body, () => {
            const image = run({ rawHtml: html(body) });
            expect(image.src).toBe(wordMixedImageHtmlClipboard.imageDataUri!);
            expect(image.getAttribute('alt')).toBeNull();
        });
    });

    it('preserves absent and explicitly empty alt using existing metadata presence semantics', () => {
        expect(run({ rawHtml: html('<img src="file:///a.png">') }).hasAttribute('alt')).toBe(false);
        undo(editor);
        expect(run({ rawHtml: html('<img src="file:///a.png" alt="">') }).getAttribute('alt')).toBe(
            ''
        );
    });

    it('does not invent metadata without HTML', () => {
        expect(run({ rawHtml: '' }).hasAttribute('alt')).toBe(false);
    });

    it('runs transferred alt through the normal attribute sanitizer', () => {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: { alt: () => null },
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
        expect(run().getAttribute('alt')).toBeNull();
        expect(root.querySelector('img')?.src).toBe(wordMixedImageHtmlClipboard.imageDataUri!);
    });

    it('honors a sanitizer replacement without interpreting it as HTML', () => {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: { alt: () => '<policy> & description' },
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
        expect(run().getAttribute('alt')).toBe('<policy> & description');
        expect(root.querySelector('policy')).toBeNull();
    });

    it('evaluates the final policy supplied by a later beforePaste handler', () => {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(),
                {
                    getName: () => 'Late alt policy',
                    initialize: jasmine.createSpy('initialize'),
                    dispose: jasmine.createSpy('dispose'),
                    onPluginEvent: event => {
                        if (event.eventType == 'beforePaste') {
                            event.domToModelOption.attributeSanitizers.alt = false;
                        }
                    },
                },
            ],
        });
        expect(run().getAttribute('alt')).toBeNull();
    });

    it('treats an empty sanitizer result as removal rather than decorative alt', () => {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: { alt: () => '' },
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
        expect(run().hasAttribute('alt')).toBe(false);
    });
});
