import { applySegmentFormat, clearFormat } from 'roosterjs-content-model-api';
import { paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { wordOpenTypeNumberSpacingClipboard } from './htmlTemplates/wordOpenTypeNumberSpacingClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word OpenType visible marker scope', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const marker = { pnum: 1, tnum: 0, lnum: 0, onum: 1, liga: 1, clig: 1, hlig: 1, dlig: 1 };
    beforeEach(() => {
        editor = initEditor('opentype-marker-scope');
        root = document.getElementById('opentype-marker-scope') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(
        bodyStyle = '',
        markerStyle = 'mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all'
    ) {
        paste(editor, {
            ...wordOpenTypeNumberSpacingClipboard,
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document"><style>@list l0:level1{mso-level-number-format:decimal;mso-level-start-at:3}</style></head>' +
                '<body><!--StartFragment--><p>Guard</p><p style="mso-list:l0 level1 lfo1;' +
                bodyStyle.replace(/"/g, '&quot;') +
                '"><span style="' +
                markerStyle.replace(/"/g, '&quot;') +
                '"><span style="mso-list:Ignore">3.<span>&nbsp;</span></span></span>Body 012345 fi</p>' +
                '<p>End</p><!--EndFragment--></body></html>',
        });
    }
    function body(text = '012'): HTMLElement {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent?.includes(text)) {
                return node.parentElement!;
            }
        }
        throw new Error('Missing list body');
    }
    function features(element: HTMLElement) {
        const result: Record<string, number> = {};
        getComputedStyle(element).fontFeatureSettings.replace(
            /"([^"]{4})"(?:\s+(\d+))?/g,
            (_, tag, n) => {
                result[tag] = n === undefined ? 1 : Number(n);
                return '';
            }
        );
        return result;
    }
    function select() {
        const range = document.createRange();
        range.setStart(body().firstChild!, 5);
        range.setEnd(body().firstChild!, 8);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }
    it('preserves marker requests without leaking them into ordinary body', () => {
        run();
        expect(features(root.querySelector('li')!)).toEqual(marker);
        expect(features(body())).toEqual({});
        expect(root.querySelector('ol')!.getAttribute('start')).toBe('3');
        expect(root.textContent).toContain('Body 012345 fi');
    });
    it('preserves independent native body requests rather than replacing them with marker requests', () => {
        run('mso-number-spacing:tabular;mso-number-form:lining;mso-ligatures:none');
        expect(features(root.querySelector('li')!)).toEqual(marker);
        expect(features(body())).toEqual({
            pnum: 0,
            tnum: 1,
            lnum: 1,
            onum: 0,
            liga: 0,
            clig: 0,
            hlig: 0,
            dlig: 0,
        });
    });
    it('keeps canonical body numeric authority independent of marker low-level tags', () => {
        run('font-variant-numeric:tabular-nums');
        expect(features(root.querySelector('li')!)).toEqual({
            lnum: 0,
            onum: 1,
            liga: 1,
            clig: 1,
            hlig: 1,
            dlig: 1,
        });
        expect(features(body())).toEqual({});
        expect(getComputedStyle(body()).fontVariantNumeric).toBe('tabular-nums');
    });
    it('keeps marker-only features out of partial edits undo clone and generic repaste', () => {
        run();
        select();
        applySegmentFormat(editor, { letterSpacing: '1px' });
        expect(features(body('012'))).toEqual({});
        undo(editor);
        expect(features(body())).toEqual({});
        redo(editor);
        expect(features(body('012'))).toEqual({});
        clearFormat(editor);
        expect(features(body('012'))).toEqual({});
        expect(features(root.querySelector('li')!)).toEqual(marker);
        undo(editor);
        expect(features(root.querySelector('li')!)).toEqual(marker);
        expect(features(body('012'))).toEqual({});
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        output
            .querySelectorAll('[data-editing-info]')
            .forEach(e => e.removeAttribute('data-editing-info'));
        const html = output.innerHTML;
        editor.dispose();
        root.textContent = '';
        editor = initEditor('opentype-marker-scope-repaste');
        root.remove();
        root = document.getElementById('opentype-marker-scope-repaste') as HTMLDivElement;
        paste(editor, { ...wordOpenTypeNumberSpacingClipboard, rawHtml: html });
        expect(features(root.querySelector('li')!)).toEqual(marker);
        expect(features(body('012'))).toEqual({});
        expect(root.textContent).toContain('Body 012345 fi');
    });
});
