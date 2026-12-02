import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { IEditor } from 'roosterjs-content-model-types';
import { initEditor } from './testUtils';
import { paste } from 'roosterjs-content-model-core';

describe('Word Desktop picture image-map paste', () => {
    const id = 'CM_PASTE_IMAGE_MAP';
    const src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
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

    function pasteMap(suffix: string) {
        paste(editor, {
            types: ['text/html'],
            text: '',
            image: null,
            customValues: {},
            rawHtml: `<html><head><meta name="ProgId" content="Word.Document"></head><body>
                <!--StartFragment--><p><map name="MicrosoftOfficeMap0">
                <area shape="rect" coords="0,0,200,120" href="https://example.invalid/a${suffix}" alt="A">
                <area shape="poly" coords="200,0,400,0,400,120" href="https://example.invalid/b${suffix}" alt="B">
                <area shape="circle" coords="300,60,10" href="file:///C:/private.docx" alt="blocked">
                </map><img width="400" height="120" src="${src}" usemap="#MicrosoftOfficeMap0"></p>
                <!--EndFragment--></body></html>`,
        });
    }

    it('retains two distinct region links on repeated actual pastes and uncached rerender', () => {
        pasteMap('1');
        pasteMap('2');
        const names = Array.from(root.querySelectorAll('map')).map(map => map.name);
        expect(names.length).toBe(2);
        expect(names[0]).toBeTruthy();
        expect(names[0]).not.toBe(names[1]);

        function checkBindings() {
            const images = Array.from(root.querySelectorAll('img'));
            expect(images.length).toBe(2);
            images.forEach((image, index) => {
                const name = image.useMap.slice(1);
                const map = Array.from(root.querySelectorAll('map')).find(map => map.name == name);
                expect(map).toBeDefined();
                expect(
                    map && Array.from(map.areas).map(area => area.getAttribute('href'))
                ).toEqual([
                    'https://example.invalid/a' + (index + 1),
                    'https://example.invalid/b' + (index + 1),
                    null,
                ]);
                expect(map?.areas[1].coords).toBe('200,0,400,0,400,120');
            });
        }
        checkBindings();

        const model = editor.getContentModelCopy('clean');
        contentModelToDom(
            document,
            root,
            cloneModel(model, { includeCachedElement: false }),
            createModelToDomContext()
        );
        checkBindings();
    });

    it('exposes distinct browser hyperlink targets when the pasted content is read-only', async () => {
        pasteMap('1');
        const image = root.querySelector('img')!;
        await image.decode();
        root.contentEditable = 'false';
        const rect = image.getBoundingClientRect();
        const areas = root.querySelectorAll('area');
        expect(document.elementFromPoint(rect.left + 100, rect.top + 60)).toBe(areas[0]);
        expect(document.elementFromPoint(rect.left + 300, rect.top + 30)).toBe(areas[1]);
    });
});
