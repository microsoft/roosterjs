import { Editor, paste } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { DomToModelOptionForSanitizing, IEditor } from 'roosterjs-content-model-types';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';

describe('Word Desktop legacy image spacing', () => {
    const src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

    let root: HTMLDivElement;
    let editor: IEditor;

    beforeEach(() => {
        root = document.createElement('div');
        document.body.appendChild(root);
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function pasteImage(
        attributes: string,
        options: Partial<DomToModelOptionForSanitizing> = {},
        word = true
    ) {
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    additionalAllowedTags: options.additionalAllowedTags ?? [],
                    additionalDisallowedTags: options.additionalDisallowedTags ?? [],
                    attributeSanitizers: options.attributeSanitizers ?? {},
                    styleSanitizers: options.styleSanitizers ?? {},
                }),
            ],
        });
        paste(editor, {
            types: ['text/html'],
            text: '',
            image: null,
            customValues: {},
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }</head><body>
                    <!--StartFragment--><p><img width="80" height="60" src="${src}" align="left" ${attributes}>Text around a floating picture.</p>
                    <!--EndFragment--></body></html>`,
        });
    }

    function margins() {
        const style = getComputedStyle(root.querySelector('img')!);
        return [style.marginLeft, style.marginRight, style.marginTop, style.marginBottom];
    }

    it('retains the supplied spacing through actual paste and an uncached rerender', () => {
        pasteImage('hspace="9" vspace="6"');
        expect(margins()).toEqual(['9px', '9px', '6px', '6px']);
        contentModelToDom(
            document,
            root,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(margins()).toEqual(['9px', '9px', '6px', '6px']);
    });

    it('preserves explicit source CSS margins including zero', () => {
        pasteImage('hspace="9" vspace="6" style="margin:0 3px 4px 5px"');
        expect(margins()).toEqual(['5px', '3px', '0px', '4px']);
    });

    it('retains the legacy fallback on sides not overridden by logical CSS', () => {
        pasteImage('hspace="9" vspace="6" style="margin-inline-start:0"');
        expect(margins()).toEqual(['0px', '9px', '6px', '6px']);
    });

    it('honors live plugin attribute and CSS rejection policies', () => {
        pasteImage('hspace="9" vspace="6"', {
            attributeSanitizers: { hspace: false },
            styleSanitizers: { 'margin-bottom': false },
        });
        expect(margins()).toEqual(['0px', '0px', '6px', '0px']);
    });

    it('honors live policy transformations of the source and projected CSS', () => {
        pasteImage('hspace="9" vspace="6"', {
            attributeSanitizers: { hspace: () => '12' },
            styleSanitizers: { 'margin-left': () => '3pt' },
        });
        expect(margins()).toEqual(['4px', '12px', '6px', '6px']);
    });

    it('leaves non-Word legacy image handling unchanged', () => {
        pasteImage('hspace="9" vspace="6"', {}, false);
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
    });

    it('does not introduce spacing on ordinary Word pictures', () => {
        pasteImage('');
        expect(margins()).toEqual(['0px', '0px', '0px', '0px']);
    });
});
