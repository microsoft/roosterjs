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
import { wordOpenTypeNumberSpacingClipboard } from './htmlTemplates/wordOpenTypeNumberSpacingClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelText,
    DomToModelOption,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word OpenType number spacing', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const pair = (value: string) => ({
        pnum: value == 'proportional' ? 1 : 0,
        tnum: value == 'tabular' ? 1 : 0,
    });
    const form = { lnum: 0, onum: 1 };
    const lig = (on: boolean) => ({
        liga: on ? 1 : 0,
        clig: on ? 1 : 0,
        hlig: on ? 1 : 0,
        dlig: on ? 1 : 0,
    });
    beforeEach(() => {
        editor = initEditor('opentype-number-spacing');
        root = document.getElementById('opentype-number-spacing') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, head = '') {
        paste(editor, {
            ...wordOpenTypeNumberSpacingClipboard,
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
        for (const value of ['default', 'proportional', 'tabular']) {
            it('preserves ' + value + ' independently of ' + font + ' defaults', () => {
                run(span('font:36pt ' + font + ';mso-number-spacing:' + value));
                expect(features()).toEqual(pair(value));
                expect(getComputedStyle(element()).letterSpacing).toBe('normal');
                expect(element().textContent).toBe('0123456789');
            });
        }
    }
    it('resets only inherited spacing, preserving form ligatures and supplied tags', () => {
        run(
            '<div style="mso-number-spacing:tabular;mso-number-form:oldstyle;mso-ligatures:all;' +
                'font-feature-settings:&quot;frac&quot; 1,&quot;ordn&quot; 1,&quot;zero&quot; 1,&quot;calt&quot; 1,&quot;ABCD&quot; 2">' +
                span('mso-number-spacing:default') +
                span('', 'sibling') +
                '</div>'
        );
        const independent = { ...form, ...lig(true), frac: 1, ordn: 1, zero: 1, calt: 1, ABCD: 2 };
        expect(features()).toEqual({ ...pair('default'), ...independent });
        expect(features('sibling')).toEqual({ ...pair('tabular'), ...independent });
    });
    it('respects inline class and scoped source precedence', () => {
        run(
            '<div class="scope">' +
                span('', 'scoped', 'class="native"') +
                '</div>' +
                span('mso-number-spacing:default', '0123456789', 'class="native"'),
            true,
            '<style>.native{mso-number-spacing:proportional}.scope .native{mso-number-spacing:tabular}</style>'
        );
        expect(features('scoped')).toEqual(pair('tabular'));
        expect(features()).toEqual(pair('default'));
    });
    it('rejects malformed native values without erasing inherited intent', () => {
        run(
            '<div style="mso-number-spacing:tabular">' +
                ['normal', 'proportional-nums', '1', 'tabular proportional', 'inherit', 'bogus']
                    .map((value, i) => span('mso-number-spacing:' + value, 'bad' + i))
                    .join('') +
                '</div>' +
                span('mso-number-spacing:bogus')
        );
        for (let i = 0; i < 6; i++) {
            expect(features('bad' + i)).toEqual(pair('tabular'));
        }
        expect(features()).toEqual({});
    });
    it('composes independent alternates and stylistic sets', () => {
        run(span('mso-contextual-alternates:no;mso-stylistic-set:8;mso-number-spacing:default'));
        const expected: Record<string, number> = { ...pair('default'), calt: 0 };
        for (let i = 1; i <= 20; i++) {
            expected['ss' + ('0' + i).slice(-2)] = i == 4 ? 1 : 0;
        }
        expect(features()).toEqual(expected);
    });
    for (const numeric of ['proportional-nums', 'tabular-nums', 'normal']) {
        it('honors explicit canonical numeric ' + numeric, () => {
            run(span('mso-number-spacing:proportional;font-variant-numeric:' + numeric));
            expect(features()).toEqual({});
            expect(getComputedStyle(element()).fontVariantNumeric).toBe(numeric);
        });
    }
    it('composes high-level independent numeric groups', () => {
        run(
            span(
                'mso-number-spacing:default;font-variant-numeric:oldstyle-nums diagonal-fractions ordinal slashed-zero'
            )
        );
        expect(features()).toEqual(pair('default'));
        expect(getComputedStyle(element()).fontVariantNumeric).toBe(
            'oldstyle-nums diagonal-fractions ordinal slashed-zero'
        );
    });
    it('gives low-level supplied tags priority and inherits explicit canonical resets', () => {
        run(
            '<div style="font-variant-numeric:normal">' +
                span(
                    'mso-number-spacing:tabular;font-feature-settings:"pnum" 1,"tnum" 0,"cv01" 3'
                ) +
                span('mso-number-spacing:tabular', 'reset') +
                '</div>'
        );
        expect(features()).toEqual({ pnum: 1, tnum: 0, cv01: 3 });
        expect(features('reset')).toEqual({});
    });
    it('keeps canonical list reset independent of native groups', () => {
        run(
            '<div style="font-feature-settings:&quot;zero&quot; 1">' +
                span(
                    'mso-number-spacing:tabular;mso-number-form:oldstyle;font-feature-settings:normal'
                ) +
                span('mso-number-spacing:default;font-feature-settings:"bad" 1', 'malformed') +
                '</div>'
        );
        expect(features()).toEqual({ ...pair('tabular'), ...form });
        expect(features('malformed')).toEqual({ ...pair('default'), zero: 1 });
    });
    for (const caps of ['small-caps', 'normal']) {
        it('composes legacy caps ' + caps + ' without freezing gated ligatures', () => {
            run(
                span(
                    'font-variant:' +
                        caps +
                        ';mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all;letter-spacing:1px;font-feature-settings:"calt" 1'
                )
            );
            expect(getComputedStyle(element()).fontVariantCaps).toBe(caps);
            expect(features()).toEqual({
                ...pair('proportional'),
                ...form,
                ...lig(false),
                calt: 1,
            });
            select();
            applySegmentFormat(editor, { letterSpacing: '0px', fontFamily: 'Constantia' });
            expect(features()).toEqual({ ...pair('proportional'), ...form, ...lig(true), calt: 1 });
            undo(editor);
            expect(features()).toEqual({
                ...pair('proportional'),
                ...form,
                ...lig(false),
                calt: 1,
            });
            redo(editor);
            expect(features()).toEqual({ ...pair('proportional'), ...form, ...lig(true), calt: 1 });
            const model = domToContentModel(root, createDomToModelContext());
            const segment = texts(model).find(t => t.text == '0123456789')!;
            expect(segment.format.fontFeatureSettings).toBe('"calt"');
            expect(segment.format.nativeLigatures).toBe(15);
            segment.format.letterSpacing = '1px';
            const output = document.createElement('div');
            contentModelToDom(
                document,
                output,
                cloneModel(model, { includeCachedElement: false }),
                createModelToDomContext()
            );
            expect(output.textContent).toBe(root.textContent);
            expect(output.innerHTML).toContain('&quot;pnum&quot;');
            expect(output.innerHTML).toContain('&quot;liga&quot; 0');
        });
    }
    it('retains requested groups across partial General edits clear clone and rebuild', () => {
        run(
            '<ruby style="mso-number-spacing:tabular;mso-number-form:oldstyle;mso-ligatures:all">0123456789<rt>annotation</rt></ruby>'
        );
        select(2, 5);
        applySegmentFormat(editor, { letterSpacing: '1px', fontFamily: 'Constantia' });
        expect(features('234')).toEqual({ ...pair('tabular'), ...form, ...lig(false) });
        expect(features('56789')).toEqual({ ...pair('tabular'), ...form, ...lig(true) });
        clearFormat(editor);
        expect(features('234')).toEqual({});
        expect(features('56789')).toEqual({ ...pair('tabular'), ...form, ...lig(true) });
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
    it('repastes only canonical presented intent without fictional request recovery', () => {
        run(
            span(
                'mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all;letter-spacing:1px'
            )
        );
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
        expect(features()).toEqual({ ...pair('proportional'), ...form, ...lig(false) });
        select();
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual({ ...pair('proportional'), ...form, ...lig(false) });
    });
    for (const property of ['mso-number-spacing', 'font-feature-settings']) {
        it('honors rejection of ' + property + ' without resurrection', () => {
            configure({ [property]: false });
            run(span('mso-number-spacing:proportional'));
            expect(features()).toEqual({});
            select();
            applySegmentFormat(editor, { fontFamily: 'Constantia' });
            expect(features()).toEqual({});
        });
    }
    it('honors whole style rejection', () => {
        configure({}, { style: false });
        run(span('mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all'));
        expect(features()).toEqual({});
    });
    for (const parser of [
        null,
        (format: { fontFeatureSettings?: string }) => {
            format.fontFeatureSettings = '"pnum" 0';
        },
    ]) {
        it('honors canonical parser ' + (parser ? 'replacement' : 'disablement'), () => {
            configure({}, {}, { formatParserOverride: { openType: parser } });
            run(span('mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all'));
            expect(features()).toEqual(parser ? { pnum: 0 } : {});
        });
    }
    it('honors native transforms without changing other groups', () => {
        configure({ 'mso-number-spacing': () => 'tabular' });
        run(span('mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all'));
        expect(features()).toEqual({ ...pair('tabular'), ...form, ...lig(true) });
    });
    it('honors canonical projection transforms without hidden request resurrection', () => {
        configure({ 'font-feature-settings': () => '"pnum" 0, "tnum" 1' });
        run(span('mso-number-spacing:proportional;mso-number-form:oldstyle;mso-ligatures:all'));
        expect(features()).toEqual(pair('tabular'));
        select();
        applySegmentFormat(editor, { letterSpacing: '1px' });
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual(pair('tabular'));
    });
    it('preserves typed fixture digits and independent canonical controls', () => {
        paste(editor, wordOpenTypeNumberSpacingClipboard);
        expect(features('111111')).toEqual(pair('proportional'));
        expect(root.textContent).toContain('111111 888888 0123456789');
        expect(root.textContent).toContain('Probe end guard');
    });
});
