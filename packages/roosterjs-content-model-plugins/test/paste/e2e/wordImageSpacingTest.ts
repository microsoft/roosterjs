import { clearFormat, toggleBold } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    copyFormat,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordImageSpacingClipboard } from './htmlTemplates/wordImageSpacingClipboard';
import type {
    ContentModelImage,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word legacy image spacing', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-image-spacing');
        root = document.getElementById('word-image-spacing') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function pasteImage(attributes = 'hspace="12" vspace="8"', word = true) {
        const image = document.createElement('div');
        image.innerHTML = wordImageSpacingClipboard.rawHtml;
        const src = image.querySelector('img')!.getAttribute('src');
        paste(editor, {
            ...wordImageSpacingClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }</head><body><!--StartFragment--><p><img src="${src}" alt="Picture" title="Title" width="80" height="40" ${attributes}>Following text</p><p>End guard</p><!--EndFragment--></body></html>`,
        });
    }

    function margins(image = root.querySelector('img')!) {
        const style = getComputedStyle(image);
        return [style.marginLeft, style.marginRight, style.marginTop, style.marginBottom];
    }

    function configure(
        styles: Record<string, ValueSanitizer> = {},
        attributes: Record<string, ValueSanitizer> = {},
        later?: (event: PluginEvent) => void
    ) {
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Live spacing policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('retains both axes and canonical CSS controls without paragraph bleed', () => {
        paste(editor, wordImageSpacingClipboard);
        expect(Array.from(root.querySelectorAll('img')).map(margins)).toEqual([
            ['12px', '12px', '8px', '8px'],
            ['0px', '0px', '0px', '0px'],
            ['5px', '5px', '3px', '3px'],
        ]);
        expect(root.querySelector('p')!.style.marginLeft).not.toBe('12px');
        expect(root.querySelector('p')!.style.marginTop).not.toBe('8px');
    });

    [
        ['hspace="12"', ['12px', '12px', '0px', '0px']],
        ['vspace="8"', ['0px', '0px', '8px', '8px']],
        ['hspace="0" vspace="0"', ['0px', '0px', '0px', '0px']],
        ['hspace="9px" vspace="2.5"', ['9px', '9px', '2px', '2px']],
        ['hspace="+12" vspace=" 6text"', ['12px', '12px', '6px', '6px']],
        ['hspace="-1" vspace="2147483648"', ['0px', '0px', '0px', '0px']],
        ['hspace="4294967296" vspace="Infinity"', ['0px', '0px', '0px', '0px']],
        ['style="margin:0" hspace="12" vspace="8"', ['0px', '0px', '0px', '0px']],
        [
            'style="margin-left:0;margin-bottom:3px" hspace="12" vspace="8"',
            ['0px', '12px', '8px', '3px'],
        ],
        ['style="margin-inline-start:0" hspace="12" vspace="8"', ['0px', '12px', '8px', '8px']],
        [
            'style="margin-left:50px;margin-right:-50px" hspace="12"',
            ['50px', '-50px', '0px', '0px'],
        ],
    ].forEach(([attributes, expected]) => {
        it('respects native integer attributes and explicit CSS: ' + attributes, () => {
            pasteImage(attributes as string);
            expect(margins()).toEqual(expected as string[]);
        });
    });

    it('does not infer spacing from absent attributes or VML metadata', () => {
        pasteImage('style="mso-wrap-distance-left:12pt"');
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
    });

    it('leaves non-Word legacy attributes unchanged', () => {
        pasteImage(undefined, false);
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
    });

    it('does not restore attributes rejected by the editor DOMCreator from raw HTML', () => {
        const creator = editor.getDOMCreator();
        const original = creator.htmlToDOM;
        spyOn(creator, 'htmlToDOM').and.callFake((html: string) => {
            const parsed = original(html);
            parsed.querySelectorAll('img').forEach(image => {
                image.removeAttribute('hspace');
                image.removeAttribute('vspace');
            });
            return parsed;
        });
        pasteImage();
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
    });

    it('honors source rejection independently on both axes', () => {
        configure({}, { hspace: false, vspace: () => null });
        pasteImage();
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
    });

    it('honors destination shorthand rejection', () => {
        configure({ margin: false });
        pasteImage();
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
    });

    it('honors destination side rejection without removing the other sides', () => {
        configure({ 'margin-left': false, 'margin-bottom': () => null });
        pasteImage();
        expect(margins()).toEqual(['0px', '12px', '8px', '0px']);
    });

    it('expands transformed shorthand before applying side policy', () => {
        configure({ margin: () => '1px 2px 3px 4px', 'margin-left': () => '6px' });
        pasteImage();
        expect(margins()).toEqual(['6px', '2px', '1px', '3px']);
    });

    it('reads source and side transformations installed after Word setup', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.attributeSanitizers.hspace = () => '16';
                event.domToModelOption.styleSanitizers['margin-top'] = () => '3pt';
            }
        });
        pasteImage();
        expect(margins()).toEqual(['16px', '16px', '4px', '8px']);
    });

    it('rejects invalid transformed CSS without restoring the legacy value', () => {
        configure({ margin: () => 'not-a-margin' });
        pasteImage();
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
    });

    it('retains margins and metadata through uncached clone, export and repaste', () => {
        pasteImage('hspace="12" vspace="8" align="left"');
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        const image = exported.querySelector('img')!;
        expect(image.style.marginLeft).toBe('12px');
        expect(image.style.marginTop).toBe('8px');
        expect(image.alt).toBe('Picture');
        expect(image.title).toBe('Title');
        expect(image.style.float).toBe('left');
        editor.dispose();
        root.innerHTML = '<p><br></p>';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        paste(editor, { ...wordImageSpacingClipboard, rawHtml: exported.innerHTML });
        const images = root.querySelectorAll('img');
        expect(images.length).toBe(1);
        expect(margins(images[0])).toEqual(['12px', '12px', '8px', '8px']);
    });

    it('retains image spacing across editing and paste undo redo', () => {
        editor.focus();
        pasteImage();
        expect(margins()).toEqual(['12px', '12px', '8px', '8px']);
        undo(editor);
        expect(root.querySelector('img')).toBeNull();
        redo(editor);
        expect(margins()).toEqual(['12px', '12px', '8px', '8px']);
        toggleBold(editor);
        expect(margins()).toEqual(['12px', '12px', '8px', '8px']);
    });

    it('transfers imported physical margins using existing format copying', () => {
        paste(editor, wordImageSpacingClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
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
        copyFormat(images[1].format, images[0].format, [
            'marginLeft',
            'marginRight',
            'marginTop',
            'marginBottom',
        ]);
        contentModelToDom(document, root, model, createModelToDomContext());
        expect(margins(root.querySelectorAll('img')[1])).toEqual(['12px', '12px', '8px', '8px']);
    });

    it('clears selected image formatting without legacy resurrection and supports undo', () => {
        pasteImage();
        const image = root.querySelector('img')!;
        editor.setDOMSelection({ type: 'image', image });
        clearFormat(editor);
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
        expect(root.querySelector('img')!.hasAttribute('hspace')).toBeFalse();
        undo(editor);
        expect(margins()).toEqual(['12px', '12px', '8px', '8px']);
    });

    it('retains spacing with merge formatting but not plain text paste', () => {
        paste(editor, wordImageSpacingClipboard, 'mergeFormat');
        expect(margins()).toEqual(['12px', '12px', '8px', '8px']);
        undo(editor);
        paste(editor, wordImageSpacingClipboard, 'asPlainText');
        expect(root.querySelector('img')).toBeNull();
    });

    it('leaves unsupported logical block conversion qualified, not replaced by fallback', () => {
        pasteImage('hspace="12" vspace="8" style="margin-block-start:5px"');
        // Existing image parsing does not retain margin-block-start. The fallback must
        // not hide that limitation by replacing its source authority with vspace.
        expect(margins()).toEqual(['12px', '12px', '0px', '8px']);
    });
});
