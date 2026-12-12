import { applySegmentFormat, clearFormat } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createDomToModelContext,
    createModelToDomContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordOpenTypeNumberFormClipboard } from './htmlTemplates/wordOpenTypeNumberFormClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelText,
    DomToModelOption,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word OpenType number form', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const forms = ['default', 'lining', 'oldstyle'];
    const pair = (form: string) => ({
        lnum: form == 'lining' ? 1 : 0,
        onum: form == 'oldstyle' ? 1 : 0,
    });
    const ligatures = (on: boolean) => ({
        liga: on ? 1 : 0,
        clig: on ? 1 : 0,
        hlig: on ? 1 : 0,
        dlig: on ? 1 : 0,
    });
    beforeEach(() => {
        editor = initEditor('opentype-number-form');
        root = document.getElementById('opentype-number-form') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, head = '') {
        paste(editor, {
            ...wordOpenTypeNumberFormClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body><!--StartFragment--><p>Guard</p>' +
                body +
                '<p>End</p><!--EndFragment--></body></html>',
        });
    }
    function span(style: string, text = '0123456789', extra = '') {
        return (
            '<span ' + extra + ' style="' + style.replace(/"/g, '&quot;') + '">' + text + '</span>'
        );
    }
    function element(text = '0123456789'): HTMLElement {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent?.includes(text)) {
                return node.parentElement!;
            }
        }
        throw new Error('Missing run ' + text);
    }
    function features(text = '0123456789') {
        const result: Record<string, number> = {};
        getComputedStyle(element(text)).fontFeatureSettings.replace(
            /"([^"]{4})"(?:\s+(\d+))?/g,
            (_, tag, n) => {
                result[tag] = n === undefined ? 1 : Number(n);
                return '';
            }
        );
        return result;
    }
    function texts(group: ContentModelBlockGroup): ContentModelText[] {
        const result: ContentModelText[] = [];
        group.blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                block.segments.forEach(segment => {
                    if (segment.segmentType == 'Text') {
                        result.push(segment);
                    } else if (segment.segmentType == 'General') {
                        result.push(...texts(segment));
                    }
                });
            } else if ('blocks' in block) {
                result.push(...texts(block));
            }
        });
        return result;
    }
    function select(start = 0, end = 10) {
        const range = document.createRange();
        range.setStart(element().firstChild!, start);
        range.setEnd(element().firstChild!, end);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }
    function configure(
        styles: Record<string, ValueSanitizer> = {},
        attributes: Record<string, ValueSanitizer> = {},
        defaults?: DomToModelOption
    ) {
        editor.dispose();
        root.textContent = '';
        editor = new Editor(root, {
            defaultDomToModelOptions: defaults,
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
            ],
        });
    }
    for (const font of ['Calibri', 'Constantia']) {
        forms.forEach(form => {
            it('preserves native ' + form + ' independently of ' + font + ' defaults', () => {
                run(span('font:36pt ' + font + ';mso-number-form:' + form));
                expect(features()).toEqual(pair(form));
                expect(element().textContent).toBe('0123456789');
            });
        });
    }
    it('replaces only the inherited number-form field with explicit default zero', () => {
        run(
            '<div style="mso-number-form:oldstyle;mso-ligatures:all;' +
                'font-feature-settings:&quot;pnum&quot; 1,&quot;tnum&quot; 0,&quot;frac&quot; 1,' +
                '&quot;ordn&quot; 1,&quot;zero&quot; 1,&quot;calt&quot; 1,&quot;ABCD&quot; 2">' +
                span('mso-number-form:default') +
                span('', 'sibling') +
                '</div>'
        );
        const independent = {
            ...ligatures(true),
            pnum: 1,
            tnum: 0,
            frac: 1,
            ordn: 1,
            zero: 1,
            calt: 1,
            ABCD: 2,
        };
        expect(features()).toEqual({ ...pair('default'), ...independent });
        expect(features('sibling')).toEqual({ ...pair('oldstyle'), ...independent });
    });
    it('respects inline class and scoped native source precedence', () => {
        run(
            '<div class="scope">' +
                span('', 'scoped', 'class="native"') +
                '</div>' +
                span('mso-number-form:default', '0123456789', 'class="native"'),
            true,
            '<style>.native{mso-number-form:oldstyle}.scope .native{mso-number-form:lining}</style>'
        );
        expect(features('scoped')).toEqual(pair('lining'));
        expect(features()).toEqual(pair('default'));
    });
    it('rejects malformed native values without erasing inherited intent', () => {
        run(
            '<div style="mso-number-form:lining">' +
                ['normal', 'old-style', '1', 'lining oldstyle', 'inherit', 'bogus']
                    .map((value, i) => span('mso-number-form:' + value, 'bad' + i))
                    .join('') +
                '</div>' +
                span('mso-number-form:bogus')
        );
        for (let i = 0; i < 6; i++) {
            expect(features('bad' + i)).toEqual(pair('lining'));
        }
        expect(features()).toEqual({});
    });
    it('preserves independent alternates and stylistic sets', () => {
        run(span('mso-contextual-alternates:no;mso-stylistic-set:8'));
        const expected: Record<string, number> = { calt: 0 };
        for (let i = 1; i <= 20; i++) {
            expected['ss' + ('0' + i).slice(-2)] = i == 4 ? 1 : 0;
        }
        expect(features()).toEqual(expected);
    });
    for (const numeric of ['lining-nums', 'oldstyle-nums', 'normal']) {
        it('honors explicit canonical numeric ' + numeric + ' over native form', () => {
            run(span('mso-number-form:oldstyle;font-variant-numeric:' + numeric));
            expect(features()).toEqual({});
            expect(getComputedStyle(element()).fontVariantNumeric).toBe(numeric);
        });
    }
    it('composes high-level independent numeric groups without resetting them', () => {
        run(
            span(
                'mso-number-form:default;font-variant-numeric:tabular-nums diagonal-fractions ordinal slashed-zero'
            )
        );
        expect(features()).toEqual(pair('default'));
        expect(getComputedStyle(element()).fontVariantNumeric).toBe(
            'tabular-nums diagonal-fractions ordinal slashed-zero'
        );
    });
    it('gives supplied low level tags priority over high level and native forms', () => {
        run(
            span(
                'mso-number-form:oldstyle;font-variant-numeric:lining-nums;' +
                    'font-feature-settings:"lnum" 0,"onum" 1,"pnum" 1,"cv01" 3'
            )
        );
        expect(features()).toEqual({ lnum: 0, onum: 1, pnum: 1, cv01: 3 });
    });
    it('inherits canonical authority and replaces only an explicitly supplied list', () => {
        run(
            '<div style="mso-number-form:lining;font-variant-numeric:oldstyle-nums tabular-nums;' +
                'font-feature-settings:&quot;calt&quot; 1,&quot;ss04&quot; 1">' +
                span('mso-number-form:default;font-feature-settings:"ABCD" 2') +
                '</div>'
        );
        expect(features()).toEqual({ ABCD: 2 });
        expect(getComputedStyle(element()).fontVariantNumeric).toBe('oldstyle-nums tabular-nums');
    });
    it('keeps canonical normal low-level reset independent of native number form', () => {
        run(
            '<div style="font-feature-settings:&quot;pnum&quot; 1">' +
                span('mso-number-form:oldstyle;font-feature-settings:normal') +
                '</div>'
        );
        expect(features()).toEqual(pair('oldstyle'));
    });
    it('rejects malformed canonical lists without replacing inherited valid tags', () => {
        run(
            '<div style="font-feature-settings:&quot;zero&quot; 1">' +
                span('mso-number-form:lining;font-feature-settings:"bad" 1') +
                '</div>'
        );
        expect(features()).toEqual({ ...pair('lining'), zero: 1 });
    });
    it('preserves composed requests through spacing font undo redo and clean DOM reconstruction', () => {
        run(
            span(
                'mso-number-form:oldstyle;mso-ligatures:all;letter-spacing:1px;font-feature-settings:"calt" 1'
            )
        );
        expect(features()).toEqual({ ...pair('oldstyle'), ...ligatures(false), calt: 1 });
        select();
        applySegmentFormat(editor, { letterSpacing: '0px', fontFamily: 'Constantia' });
        expect(features()).toEqual({ ...pair('oldstyle'), ...ligatures(true), calt: 1 });
        undo(editor);
        expect(features()).toEqual({ ...pair('oldstyle'), ...ligatures(false), calt: 1 });
        redo(editor);
        expect(features()).toEqual({ ...pair('oldstyle'), ...ligatures(true), calt: 1 });
        const model = domToContentModel(root, createDomToModelContext());
        const segment = texts(model).find(t => t.text == '0123456789')!;
        expect(segment.format.nativeLigatures).toBe(15);
        expect(segment.format.fontFeatureSettings).toBe('"calt"');
        segment.format.letterSpacing = '1px';
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(model, { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(output.textContent).toBe(root.textContent);
        expect(output.innerHTML).toContain('&quot;onum&quot;');
        expect(output.innerHTML).toContain('&quot;liga&quot; 0');
    });
    it('retains zero-spacing ligature requests when composing a child native default', () => {
        run(
            '<div style="mso-ligatures:all;mso-number-form:oldstyle">' +
                span('mso-number-form:default') +
                '</div>'
        );
        expect(features()).toEqual({ ...pair('default'), ...ligatures(true) });
        select();
        applySegmentFormat(editor, { letterSpacing: '1px' });
        expect(features()).toEqual({ ...pair('default'), ...ligatures(false) });
        applySegmentFormat(editor, { letterSpacing: 'normal' });
        expect(features()).toEqual({ ...pair('default'), ...ligatures(true) });
    });
    it('edits and clears only selected text inside a General numeric scope', () => {
        run(
            '<ruby style="mso-number-form:oldstyle;mso-ligatures:all">0123456789<rt>annotation</rt></ruby>'
        );
        select(2, 5);
        applySegmentFormat(editor, { letterSpacing: '1px', fontFamily: 'Constantia' });
        expect(features('234')).toEqual({ ...pair('oldstyle'), ...ligatures(false) });
        expect(features('56789')).toEqual({ ...pair('oldstyle'), ...ligatures(true) });
        clearFormat(editor);
        expect(features('234')).toEqual({});
        expect(features('56789')).toEqual({ ...pair('oldstyle'), ...ligatures(true) });
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(output.textContent).toContain('0123456789annotation');
        const cleared = texts(domToContentModel(output, createDomToModelContext())).find(
            t => t.text == '234'
        )!;
        expect(cleared.format.fontFeatureSettings).toBeUndefined();
        expect(cleared.format.nativeLigatures).toBeUndefined();
    });
    it('repastes canonical presented intent without native editing metadata', () => {
        run(span('mso-number-form:oldstyle;mso-ligatures:all;letter-spacing:1px'));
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
        configure();
        run(html, false);
        expect(features()).toEqual({ ...pair('oldstyle'), ...ligatures(false) });
        select();
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual({ ...pair('oldstyle'), ...ligatures(false) });
    });
    for (const property of ['mso-number-form', 'font-feature-settings']) {
        it('honors rejection of ' + property + ' without resurrection', () => {
            configure({ [property]: false });
            run(span('mso-number-form:oldstyle'));
            expect(features()).toEqual({});
            select();
            applySegmentFormat(editor, { fontFamily: 'Constantia' });
            expect(features()).toEqual({});
        });
    }
    it('honors whole style rejection', () => {
        configure({}, { style: false });
        run(span('mso-number-form:oldstyle;mso-ligatures:all'));
        expect(features()).toEqual({});
    });
    for (const parser of [
        null,
        (format: { fontFeatureSettings?: string }) => {
            format.fontFeatureSettings = '"onum" 0';
        },
    ]) {
        it('honors canonical parser ' + (parser ? 'replacement' : 'disablement'), () => {
            configure({}, {}, { formatParserOverride: { openType: parser } });
            run(span('mso-number-form:oldstyle;mso-ligatures:all'));
            expect(features()).toEqual(parser ? { onum: 0 } : {});
        });
    }
    it('honors native value transforms without changing other fields', () => {
        configure({ 'mso-number-form': () => 'lining' });
        run(span('mso-number-form:oldstyle;mso-ligatures:all'));
        expect(features()).toEqual({ ...pair('lining'), ...ligatures(true) });
    });
    it('honors canonical projection transforms without hidden native resurrection', () => {
        configure({ 'font-feature-settings': () => '"lnum" 0, "onum" 1' });
        run(span('mso-number-form:lining;mso-ligatures:all'));
        expect(features()).toEqual(pair('oldstyle'));
        select();
        applySegmentFormat(editor, { letterSpacing: '1px' });
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual(pair('oldstyle'));
    });
    it('preserves the fixture and does not re-credit canonical controls', () => {
        paste(editor, wordOpenTypeNumberFormClipboard);
        const rows = Array.from(root.querySelectorAll('p')).filter(
            p => getComputedStyle(p).fontSize == '48px'
        );
        expect(rows.length).toBe(8);
        expect(getComputedStyle(rows[0].querySelector('span')!).fontFeatureSettings).toContain(
            '"onum"'
        );
        expect(getComputedStyle(rows[6].querySelector('span')!).fontVariantNumeric).toBe(
            'oldstyle-nums tabular-nums'
        );
        expect(root.textContent).toContain('Probe end guard');
    });
});
