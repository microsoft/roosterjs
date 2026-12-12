import { applySegmentFormat } from 'roosterjs-content-model-api';
import { Editor, paste } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordOpenTypeNumberFormClipboard } from './htmlTemplates/wordOpenTypeNumberFormClipboard';
import type { IEditor, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word OpenType caps composition', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const ligatures = { liga: 1, clig: 1, hlig: 1, dlig: 1 };
    const oldstyle = { lnum: 0, onum: 1 };
    beforeEach(() => {
        editor = initEditor('opentype-caps-composition');
        root = document.getElementById('opentype-caps-composition') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(style: string, word = true, parentStyle = '') {
        paste(editor, {
            ...wordOpenTypeNumberFormClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                '</head><body><!--StartFragment--><p>Guard</p><p style="' +
                parentStyle +
                '"><span style="' +
                style.replace(/"/g, '&quot;') +
                '">Mixed fi 012345</span></p><p>End</p><!--EndFragment--></body></html>',
        });
    }
    function element() {
        return Array.from(root.querySelectorAll('span')).find(
            e => e.textContent == 'Mixed fi 012345'
        )!;
    }
    function features() {
        const result: Record<string, number> = {};
        getComputedStyle(element()).fontFeatureSettings.replace(
            /"([^"]{4})"(?:\s+(\d+))?/g,
            (_, tag, n) => {
                result[tag] = n === undefined ? 1 : Number(n);
                return '';
            }
        );
        return result;
    }
    function configure(styles: Record<string, ValueSanitizer>) {
        editor.dispose();
        root.textContent = '';
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: {},
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
    }
    for (const caps of ['small-caps', 'normal']) {
        for (const form of ['default', 'lining', 'oldstyle']) {
            it('composes producer caps ' + caps + ' with native ' + form + ' and ligatures', () => {
                run(
                    'font:36pt Calibri;font-variant:' +
                        caps +
                        ';mso-number-form:' +
                        form +
                        ';mso-ligatures:all'
                );
                expect(features()).toEqual({
                    ...ligatures,
                    lnum: form == 'lining' ? 1 : 0,
                    onum: form == 'oldstyle' ? 1 : 0,
                });
                expect(getComputedStyle(element()).fontVariantCaps).toBe(caps);
                expect(element().textContent).toBe('Mixed fi 012345');
            });
        }
    }
    for (const canonical of ['font-variant-numeric:normal', 'font-variant-ligatures:normal']) {
        it('retains explicit canonical authority for ' + canonical, () => {
            run('font-variant:small-caps;mso-number-form:oldstyle;mso-ligatures:all;' + canonical);
            expect(features()).toEqual(canonical.includes('numeric') ? ligatures : oldstyle);
            expect(getComputedStyle(element()).fontVariantCaps).toBe('small-caps');
        });
    }
    it('does not reinterpret arbitrary modern shorthand groups', () => {
        run(
            'font-variant:small-caps oldstyle-nums no-common-ligatures;mso-number-form:lining;mso-ligatures:all'
        );
        expect(features()).toEqual({ hlig: 1, dlig: 1 });
        expect(getComputedStyle(element()).fontVariantNumeric).toBe('oldstyle-nums');
        expect(getComputedStyle(element()).fontVariantLigatures).toBe('no-common-ligatures');
    });
    it('retains inherited explicit canonical resets through a child producer caps reset', () => {
        run(
            'font-variant:normal;mso-number-form:oldstyle;mso-ligatures:all',
            true,
            'font-variant-numeric:normal;font-variant-ligatures:normal'
        );
        expect(features()).toEqual({});
        expect(getComputedStyle(element()).fontVariantCaps).toBe('normal');
    });
    it('does not reinterpret generic shorthand resets', () => {
        run('font-variant:normal;mso-number-form:oldstyle;mso-ligatures:all', false);
        expect(features()).toEqual({});
        expect(getComputedStyle(element()).fontVariantNumeric).toBe('normal');
    });
    it('keeps canonical caps longhand independent without a compatibility rewrite', () => {
        run('font-variant-caps:small-caps;mso-number-form:oldstyle;mso-ligatures:all');
        expect(features()).toEqual({ ...oldstyle, ...ligatures });
    });
    for (const policy of [false, () => 'normal'] as const) {
        it('honors source caps policy ' + (policy ? 'transform' : 'rejection'), () => {
            configure({ 'font-variant': policy });
            run('font-variant:small-caps;mso-number-form:oldstyle;mso-ligatures:all');
            expect(getComputedStyle(element()).fontVariantCaps).toBe('normal');
            expect(features()).toEqual({ ...oldstyle, ...ligatures });
        });
    }
    it('does not resurrect native fallback after canonical policy rejection', () => {
        configure({ 'font-feature-settings': false });
        run('font-variant:small-caps;mso-number-form:oldstyle;mso-ligatures:all');
        expect(features()).toEqual({});
    });
    it('honors canonical longhand sanitizer transforms', () => {
        configure({
            'font-variant-numeric': () => 'normal',
            'font-variant-ligatures': () => 'normal',
        });
        run(
            'font-variant:small-caps;font-variant-numeric:lining-nums;font-variant-ligatures:common-ligatures;mso-number-form:oldstyle;mso-ligatures:all'
        );
        expect(features()).toEqual({});
    });
    it('keeps requested ligatures spacing-sensitive alongside producer caps and numeric form', () => {
        run('font-variant:small-caps;mso-number-form:oldstyle;mso-ligatures:all');
        const range = document.createRange();
        range.selectNodeContents(element());
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        applySegmentFormat(editor, { letterSpacing: '1px' });
        expect(features()).toEqual({ ...oldstyle, liga: 0, clig: 0, hlig: 0, dlig: 0 });
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual({ ...oldstyle, ...ligatures });
        expect(getComputedStyle(element()).fontVariantCaps).toBe('small-caps');
    });
});
