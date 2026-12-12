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
import { wordOpenTypeContextualAlternatesClipboard } from './htmlTemplates/wordOpenTypeContextualAlternatesClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelText,
    DomToModelOption,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word OpenType contextual alternates', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const lig = (on: boolean) => ({
        liga: on ? 1 : 0,
        clig: on ? 1 : 0,
        hlig: on ? 1 : 0,
        dlig: on ? 1 : 0,
    });
    const numeric = { lnum: 0, onum: 1, pnum: 1, tnum: 0 };
    beforeEach(() => {
        editor = initEditor('opentype-alternates');
        root = document.getElementById('opentype-alternates') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, head = '') {
        paste(editor, {
            ...wordOpenTypeContextualAlternatesClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body><!--StartFragment--><p>Guard</p>' +
                body +
                '<p>End</p><!--EndFragment--></body></html>',
        });
    }
    function span(style: string, text = 'affinity', extra = '') {
        return (
            '<span ' + extra + ' style="' + style.replace(/"/g, '&quot;') + '">' + text + '</span>'
        );
    }
    function element(text = 'affinity'): HTMLElement {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent?.includes(text)) {
                return node.parentElement!;
            }
        }
        throw new Error('Missing run ' + text);
    }
    function features(target = element()) {
        const result: Record<string, number> = {};
        getComputedStyle(target).fontFeatureSettings.replace(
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
    function select(start = 0, end = 8) {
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
    for (const value of ['yes', 'no']) {
        it('preserves explicit ' + value + ' independently of font defaults', () => {
            run(span('font:36pt Gabriola;mso-contextual-alternates:' + value));
            expect(features()).toEqual({ calt: value == 'yes' ? 1 : 0 });
            select();
            applySegmentFormat(editor, { fontFamily: 'Calibri', letterSpacing: '1px' });
            expect(features()).toEqual({ calt: value == 'yes' ? 1 : 0 });
        });
    }
    it('resets inherited alternates without erasing any other group or axes', () => {
        run(
            '<div style="mso-contextual-alternates:yes;mso-ligatures:all;mso-number-form:oldstyle;mso-number-spacing:proportional;' +
                'font-feature-settings:&quot;frac&quot; 1,&quot;ordn&quot; 1,&quot;zero&quot; 1,&quot;ABCD&quot; 2;font-variation-settings:&quot;wght&quot; 530">' +
                span('mso-contextual-alternates:no') +
                span('', 'sibling') +
                '</div>'
        );
        const independent = { ...lig(true), ...numeric, frac: 1, ordn: 1, zero: 1, ABCD: 2 };
        expect(features()).toEqual({ ...independent, calt: 0 });
        expect(features(element('sibling'))).toEqual({ ...independent, calt: 1 });
        expect(getComputedStyle(element()).fontVariationSettings).toBe('"wght" 530');
    });
    it('honors inline class and scoped declarations', () => {
        run(
            '<div class="scope">' +
                span('', 'scoped', 'class="native"') +
                '</div>' +
                span('mso-contextual-alternates:no', 'affinity', 'class="native"'),
            true,
            '<style>.native{mso-contextual-alternates:no}.scope .native{mso-contextual-alternates:yes}</style>'
        );
        expect(features(element('scoped'))).toEqual({ calt: 1 });
        expect(features()).toEqual({ calt: 0 });
    });
    it('rejects malformed values without erasing inherited intent', () => {
        run(
            '<div style="mso-contextual-alternates:no">' +
                ['normal', 'true', '1', 'yes no', 'inherit', 'bogus']
                    .map((v, i) => span('mso-contextual-alternates:' + v, 'bad' + i))
                    .join('') +
                '</div>' +
                span('mso-contextual-alternates:invalid')
        );
        for (let i = 0; i < 6; i++) {
            expect(features(element('bad' + i))).toEqual({ calt: 0 });
        }
        expect(features()).toEqual({});
    });
    it('does not translate non-Word declarations or native stylistic sets', () => {
        run(span('mso-contextual-alternates:no;mso-stylistic-set:1'), false);
        expect(features()).toEqual({});
    });
    for (const value of ['contextual', 'no-contextual', 'normal', 'none']) {
        it('honors explicit canonical ligature ' + value, () => {
            run(
                span(
                    'mso-contextual-alternates:yes;mso-ligatures:all;font-variant-ligatures:' +
                        value
                )
            );
            expect(features()).toEqual(value == 'normal' || value == 'none' ? {} : lig(true));
            expect(getComputedStyle(element()).fontVariantLigatures).toBe(value);
        });
    }
    for (const value of [
        'no-common-ligatures',
        'historical-ligatures',
        'no-discretionary-ligatures',
    ]) {
        it('keeps alternates independent of canonical ' + value, () => {
            run(span('mso-contextual-alternates:no;font-variant-ligatures:' + value));
            expect(features()).toEqual({ calt: 0 });
        });
    }
    it('lets supplied calt override native and high-level canonical authority', () => {
        run(
            span(
                'mso-contextual-alternates:no;mso-ligatures:all;font-variant-ligatures:none;font-feature-settings:"calt" 1,"cv01" 3'
            )
        );
        expect(features()).toEqual({ calt: 1, cv01: 3 });
    });
    it('preserves inherited canonical resets and independent low-level resets', () => {
        run(
            '<div style="font-variant-ligatures:normal">' +
                span('mso-contextual-alternates:no', 'canonical') +
                span('mso-contextual-alternates:no;mso-ligatures:all', 'combined') +
                '</div>' +
                '<div style="font-feature-settings:&quot;zero&quot; 1">' +
                span('mso-contextual-alternates:no;font-feature-settings:normal') +
                '</div>'
        );
        expect(features(element('canonical'))).toEqual({});
        expect(features(element('combined'))).toEqual({});
        expect(features()).toEqual({ calt: 0 });
    });
    for (const caps of ['small-caps', 'normal']) {
        it('keeps legacy caps ' + caps + ' and spacing gates independent', () => {
            run(
                span(
                    'font-variant:' +
                        caps +
                        ';mso-contextual-alternates:yes;mso-ligatures:all;letter-spacing:1px'
                )
            );
            expect(features()).toEqual({ ...lig(false), calt: 1 });
            expect(getComputedStyle(element()).fontVariantCaps).toBe(caps);
            select();
            applySegmentFormat(editor, { letterSpacing: '0px' });
            expect(features()).toEqual({ ...lig(true), calt: 1 });
            undo(editor);
            expect(features()).toEqual({ ...lig(false), calt: 1 });
            redo(editor);
            expect(features()).toEqual({ ...lig(true), calt: 1 });
        });
    }
    it('does not broaden the caps bridge to modern shorthands', () => {
        run(
            span(
                'font-variant:small-caps no-contextual;mso-contextual-alternates:yes;mso-ligatures:all'
            )
        );
        expect(features()).toEqual(lig(true));
        expect(getComputedStyle(element()).fontVariantLigatures).toBe('no-contextual');
    });
    it('retains false through collapsed selection typing format and clean reconstruction', () => {
        run(span('mso-contextual-alternates:no'));
        select(3, 3);
        applySegmentFormat(editor, { fontWeight: 'bold' });
        const model = editor.getContentModelCopy('clean');
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(model, { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(output.textContent).toContain('affinity');
        expect(output.innerHTML).toContain('&quot;calt&quot; 0');
        expect(
            texts(domToContentModel(output, createDomToModelContext())).find(t =>
                t.text.includes('aff')
            )!.format
        ).toEqual(jasmine.objectContaining({ nativeContextualAlternates: false }));
    });
    it('clears only selected General text without resurrecting native requests', () => {
        run('<ruby style="mso-contextual-alternates:no">affinity<rt>annotation</rt></ruby>');
        select(2, 5);
        applySegmentFormat(editor, { letterSpacing: '1px' });
        expect(features(element('fin'))).toEqual({ calt: 0 });
        clearFormat(editor);
        expect(features(element('fin'))).toEqual({});
        expect(features(element('ity'))).toEqual({ calt: 0 });
        undo(editor);
        expect(features(element('fin'))).toEqual({ calt: 0 });
    });
    it('repastes canonical presented intent after stripping editing metadata', () => {
        run(span('mso-contextual-alternates:no;mso-ligatures:all;letter-spacing:1px'));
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
        expect(features()).toEqual({ ...lig(false), calt: 0 });
        select();
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual({ ...lig(false), calt: 0 });
    });
    for (const property of ['mso-contextual-alternates', 'font-feature-settings']) {
        it('honors rejection of ' + property + ' without resurrection', () => {
            configure({ [property]: false });
            run(span('mso-contextual-alternates:no'));
            expect(features()).toEqual({});
            select();
            applySegmentFormat(editor, { fontFamily: 'Calibri' });
            expect(features()).toEqual({});
        });
    }
    it('honors whole style rejection', () => {
        configure({}, { style: false });
        run(span('mso-contextual-alternates:no'));
        expect(features()).toEqual({});
    });
    for (const parser of [
        null,
        (format: { fontFeatureSettings?: string }) => {
            format.fontFeatureSettings = '"calt" 1';
        },
    ]) {
        it('honors parser ' + (parser ? 'replacement' : 'disablement'), () => {
            configure({}, {}, { formatParserOverride: { openType: parser } });
            run(span('mso-contextual-alternates:no'));
            expect(features()).toEqual(parser ? { calt: 1 } : {});
        });
    }
    it('honors native transforms', () => {
        configure({ 'mso-contextual-alternates': () => 'yes' });
        run(span('mso-contextual-alternates:no'));
        expect(features()).toEqual({ calt: 1 });
    });
    it('honors projection transforms without hidden request resurrection', () => {
        configure({ 'font-feature-settings': () => '"calt" 1' });
        run(span('mso-contextual-alternates:no'));
        select();
        applySegmentFormat(editor, { letterSpacing: '1px' });
        expect(features()).toEqual({ calt: 1 });
    });
    for (const bodyStyle of [
        '',
        'mso-contextual-alternates:yes',
        'font-variant-ligatures:contextual',
    ]) {
        it('isolates false marker requests from body ' + bodyStyle, () => {
            run(
                '<p style="mso-list:l0 level1 lfo1"><span style="mso-contextual-alternates:no"><span style="mso-list:Ignore">3.<span>&nbsp;</span></span></span>' +
                    span(bodyStyle) +
                    '</p>',
                true,
                '<style>@list l0:level1{mso-level-number-format:decimal;mso-level-start-at:3}</style>'
            );
            expect(features(root.querySelector('li')!)).toEqual({ calt: 0 });
            const expected = bodyStyle == 'mso-contextual-alternates:yes' ? { calt: 1 } : {};
            expect(features()).toEqual(expected);
            select(2, 5);
            applySegmentFormat(editor, { letterSpacing: '1px' });
            expect(features(element('fin'))).toEqual(expected);
            clearFormat(editor);
            expect(features(element('fin'))).toEqual({});
            expect(features(root.querySelector('li')!)).toEqual({ calt: 0 });
            undo(editor);
            expect(features(element('fin'))).toEqual(expected);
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
            expect(features(root.querySelector('li')!)).toEqual({ calt: 0 });
            expect(features(element('fin'))).toEqual(expected);
        });
    }
    it('preserves the typed six-field fixture', () => {
        expect(Object.keys(wordOpenTypeContextualAlternatesClipboard).sort()).toEqual([
            'customValues',
            'files',
            'image',
            'rawHtml',
            'text',
            'types',
        ]);
        paste(editor, wordOpenTypeContextualAlternatesClipboard);
        expect(features()).toEqual({ calt: 0 });
        expect(root.textContent).toContain('Probe end guard');
    });
});
