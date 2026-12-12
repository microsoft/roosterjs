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
import { wordOpenTypeStylisticSetsClipboard } from './htmlTemplates/wordOpenTypeStylisticSetsClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelText,
    DomToModelOption,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word OpenType stylistic sets', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const sets = (mask: number) => {
        const result: Record<string, number> = {};
        for (let i = 1; i <= 20; i++) {
            result['ss' + ('0' + i).slice(-2)] = mask & (1 << (i - 1)) ? 1 : 0;
        }
        return result;
    };
    beforeEach(() => {
        editor = initEditor('opentype-sets');
        root = document.getElementById('opentype-sets') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, head = '') {
        paste(editor, {
            ...wordOpenTypeStylisticSetsClipboard,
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
    function exportClean(metadata = true) {
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        if (!metadata) {
            output
                .querySelectorAll('[data-editing-info]')
                .forEach(e => e.removeAttribute('data-editing-info'));
        }
        return output;
    }
    for (const mask of [0, 1, 4, 8, 524288]) {
        it('preserves numeric mask ' + mask + ' across font and spacing edits', () => {
            run(span('font:36pt Gabriola;mso-stylistic-set:' + mask));
            expect(features()).toEqual(sets(mask));
            select();
            applySegmentFormat(editor, { fontFamily: 'Calibri', letterSpacing: '1px' });
            expect(features()).toEqual(sets(mask));
        });
    }
    it('supports the legacy multi-bit diagnostic without ordinal interpretation', () => {
        run(span('mso-stylistic-set:3'));
        expect(features()).toEqual(sets(3));
    });
    it('resets inherited sets without erasing any other independent group', () => {
        run(
            '<div style="mso-stylistic-set:1;mso-ligatures:all;mso-contextual-alternates:yes;mso-number-form:oldstyle;mso-number-spacing:proportional;' +
                'font-feature-settings:&quot;frac&quot; 1,&quot;ordn&quot; 1,&quot;zero&quot; 1,&quot;ABCD&quot; 2;font-variation-settings:&quot;wght&quot; 530">' +
                span('mso-stylistic-set:0') +
                span('', 'sibling') +
                '</div>'
        );
        const independent = {
            liga: 1,
            clig: 1,
            hlig: 1,
            dlig: 1,
            calt: 1,
            lnum: 0,
            onum: 1,
            pnum: 1,
            tnum: 0,
            frac: 1,
            ordn: 1,
            zero: 1,
            ABCD: 2,
        };
        expect(features()).toEqual({ ...independent, ...sets(0) });
        expect(features(element('sibling'))).toEqual({ ...independent, ...sets(1) });
        expect(getComputedStyle(element()).fontVariationSettings).toBe('"wght" 530');
    });
    it('honors inline class and scoped declarations', () => {
        run(
            '<div class="scope">' +
                span('', 'scoped', 'class="native"') +
                '</div>' +
                span('mso-stylistic-set:0', 'affinity', 'class="native"'),
            true,
            '<style>.native{mso-stylistic-set:4}.scope .native{mso-stylistic-set:8}</style>'
        );
        expect(features(element('scoped'))).toEqual(sets(8));
        expect(features()).toEqual(sets(0));
    });
    it('rejects unqualified numeric forms and reserved bits without erasing inheritance', () => {
        const invalid = ['-1', '1048576', '1.5', '1,4', '0x1', '1e0', 'bogus', 'inherit'];
        run(
            '<div style="mso-stylistic-set:4">' +
                invalid.map((v, i) => span('mso-stylistic-set:' + v, 'bad' + i)).join('') +
                '</div>' +
                span('mso-stylistic-set:invalid')
        );
        invalid.forEach((_, i) => expect(features(element('bad' + i))).toEqual(sets(4)));
        expect(features()).toEqual({});
    });
    it('does not translate non-Word declarations', () => {
        run(span('mso-stylistic-set:1'), false);
        expect(features()).toEqual({});
    });
    for (const value of ['normal', 'styleset(author)']) {
        it('honors canonical alternate authority ' + value, () => {
            run(span('mso-stylistic-set:1;font-variant-alternates:' + value));
            expect(features()).toEqual({});
            expect(getComputedStyle(element()).fontVariantAlternates).toBe(value);
        });
    }
    for (const value of ['historical-forms', 'swash(author)']) {
        it('retains independent canonical alternates ' + value, () => {
            run(span('mso-stylistic-set:1;font-variant-alternates:' + value));
            expect(features()).toEqual(sets(1));
            expect(getComputedStyle(element()).fontVariantAlternates).toBe(value);
        });
    }
    it('honors supplied set overrides without erasing unrelated tags or axes', () => {
        run(
            span(
                'mso-stylistic-set:1;font-feature-settings:"ss01" 0,"ss03" 1,"cv01" 3;' +
                    'font-variation-settings:"wght" 530'
            )
        );
        expect(features()).toEqual({ ...sets(4), cv01: 3 });
        expect(getComputedStyle(element()).fontVariationSettings).toBe('"wght" 530');
    });
    it('keeps canonical inherited resets and low-level list resets independent', () => {
        run(
            '<div style="font-variant-alternates:normal">' +
                span('mso-stylistic-set:1;mso-contextual-alternates:no', 'canonical') +
                '</div><div style="font-feature-settings:&quot;zero&quot; 1">' +
                span('mso-stylistic-set:0;font-feature-settings:normal') +
                '</div>'
        );
        expect(features(element('canonical'))).toEqual({ calt: 0 });
        expect(features()).toEqual(sets(0));
    });
    for (const caps of ['small-caps', 'normal']) {
        it('keeps legacy caps ' + caps + ' and spacing gates independent', () => {
            run(
                span(
                    'font-variant:' +
                        caps +
                        ';mso-stylistic-set:1;' +
                        'mso-contextual-alternates:yes;mso-ligatures:all;letter-spacing:1px'
                )
            );
            expect(features()).toEqual({ ...sets(1), calt: 1, liga: 0, clig: 0, hlig: 0, dlig: 0 });
            expect(getComputedStyle(element()).fontVariantCaps).toBe(caps);
            select();
            applySegmentFormat(editor, { letterSpacing: '0px' });
            expect(features()).toEqual({ ...sets(1), calt: 1, liga: 1, clig: 1, hlig: 1, dlig: 1 });
        });
    }
    it('does not broaden the caps bridge to modern shorthands', () => {
        run(span('font-variant:small-caps no-contextual;mso-stylistic-set:1'));
        expect(features()).toEqual({});
        expect(getComputedStyle(element()).fontVariantLigatures).toBe('no-contextual');
    });
    it('retains explicit zero through collapsed selection and clean reconstruction', () => {
        run(span('mso-stylistic-set:0'));
        select(3, 3);
        applySegmentFormat(editor, { fontWeight: 'bold' });
        const model = domToContentModel(exportClean(), createDomToModelContext());
        expect(texts(model).find(t => t.text.includes('aff'))!.format).toEqual(
            jasmine.objectContaining({ nativeStylisticSets: 0 })
        );
        expect(features()).toEqual(sets(0));
    });
    it('clears only selected General text without resurrecting native requests', () => {
        run('<ruby style="mso-stylistic-set:1">affinity<rt>annotation</rt></ruby>');
        select(2, 5);
        applySegmentFormat(editor, { letterSpacing: '1px' });
        expect(features(element('fin'))).toEqual(sets(1));
        clearFormat(editor);
        expect(features(element('fin'))).toEqual({});
        expect(features(element('ity'))).toEqual(sets(1));
        undo(editor);
        expect(features(element('fin'))).toEqual(sets(1));
        redo(editor);
        expect(features(element('fin'))).toEqual({});
    });
    it('repastes canonical presented intent after stripping editing metadata', () => {
        run(span('mso-stylistic-set:0;mso-contextual-alternates:yes'));
        const html = exportClean(false).innerHTML;
        configure();
        run(html, false);
        expect(features()).toEqual({ ...sets(0), calt: 1 });
        select();
        applySegmentFormat(editor, { fontFamily: 'Calibri' });
        expect(features()).toEqual({ ...sets(0), calt: 1 });
    });
    for (const property of ['mso-stylistic-set', 'font-feature-settings']) {
        it('honors rejection of ' + property + ' without resurrection', () => {
            configure({ [property]: false });
            run(span('mso-stylistic-set:1'));
            expect(features()).toEqual({});
            select();
            applySegmentFormat(editor, { fontFamily: 'Calibri' });
            expect(features()).toEqual({});
        });
    }
    it('honors whole style rejection', () => {
        configure({}, { style: false });
        run(span('mso-stylistic-set:1'));
        expect(features()).toEqual({});
    });
    for (const parser of [
        null,
        (format: { fontFeatureSettings?: string }) => {
            format.fontFeatureSettings = '"ss01" 0';
        },
    ]) {
        it('honors parser ' + (parser ? 'replacement' : 'disablement'), () => {
            configure({}, {}, { formatParserOverride: { openType: parser } });
            run(span('mso-stylistic-set:1'));
            expect(features()).toEqual(parser ? { ss01: 0 } : {});
        });
    }
    it('honors native transforms', () => {
        configure({ 'mso-stylistic-set': () => '8' });
        run(span('mso-stylistic-set:1'));
        expect(features()).toEqual(sets(8));
    });
    it('honors projection transforms without hidden request resurrection', () => {
        configure({ 'font-feature-settings': () => '"ss01" 0' });
        run(span('mso-stylistic-set:1'));
        select();
        applySegmentFormat(editor, { letterSpacing: '1px' });
        expect(features()).toEqual({ ss01: 0 });
    });
    for (const bodyStyle of [
        '',
        'mso-stylistic-set:4',
        'font-variant-alternates:historical-forms',
    ]) {
        it('isolates explicit zero marker requests from body ' + bodyStyle, () => {
            run(
                '<p style="mso-list:l0 level1 lfo1"><span style="mso-stylistic-set:0">' +
                    '<span style="mso-list:Ignore">3.<span>&nbsp;</span></span></span>' +
                    span(bodyStyle) +
                    '</p>',
                true,
                '<style>@list l0:level1{mso-level-number-format:decimal;mso-level-start-at:3}</style>'
            );
            expect(features(root.querySelector('li')!)).toEqual(sets(0));
            const expected = bodyStyle == 'mso-stylistic-set:4' ? sets(4) : {};
            expect(features()).toEqual(expected);
            select(2, 5);
            applySegmentFormat(editor, { letterSpacing: '1px' });
            expect(features(element('fin'))).toEqual(expected);
            clearFormat(editor);
            expect(features(element('fin'))).toEqual({});
            expect(features(root.querySelector('li')!)).toEqual(sets(0));
            undo(editor);
            expect(features(element('fin'))).toEqual(expected);
            const html = exportClean(false).innerHTML;
            configure();
            run(html, false);
            expect(features(root.querySelector('li')!)).toEqual(sets(0));
            expect(features(element('fin'))).toEqual(expected);
        });
    }
    it('preserves the typed six-field fixture', () => {
        expect(Object.keys(wordOpenTypeStylisticSetsClipboard).sort()).toEqual([
            'customValues',
            'files',
            'image',
            'rawHtml',
            'text',
            'types',
        ]);
        paste(editor, wordOpenTypeStylisticSetsClipboard);
        expect(features()).toEqual(sets(1));
        expect(root.textContent).toContain('Probe end guard');
    });
});
