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
import { wordOpenTypeLigaturesClipboard } from './htmlTemplates/wordOpenTypeLigaturesClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelText,
    DomToModelOption,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word OpenType ligatures', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    const keywords = [
        'none',
        'standard',
        'contextual',
        'standardcontextual',
        'historical',
        'standardhistorical',
        'contextualhistorical',
        'standardcontextualhistorical',
        'discretionary',
        'standarddiscretionary',
        'contextualdiscretionary',
        'standardcontextualdiscretionary',
        'historicaldiscretionary',
        'standardhistoricaldiscretionary',
        'contextualhistoricaldiscretionary',
        'all',
    ];
    beforeEach(() => {
        editor = initEditor('opentype-ligatures');
        root = document.getElementById('opentype-ligatures') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, head = '') {
        paste(editor, {
            ...wordOpenTypeLigaturesClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body><!--StartFragment--><p>Guard</p>' +
                body +
                '<p>End</p><!--EndFragment--></body></html>',
        });
    }
    function span(style: string, text = 'office', extra = '') {
        return (
            '<span ' + extra + ' style="' + style.replace(/"/g, '&quot;') + '">' + text + '</span>'
        );
    }
    function element(text = 'office'): HTMLElement {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent?.includes(text)) {
                return node.parentElement!;
            }
        }
        throw new Error('Missing run ' + text);
    }
    function features(text = 'office') {
        const value = getComputedStyle(element(text)).fontFeatureSettings;
        const result: Record<string, number> = {};
        value.replace(/"([^"]{4})"(?:\s+(\d+))?/g, (_, tag, n) => {
            result[tag] = n === undefined ? 1 : Number(n);
            return '';
        });
        return result;
    }
    function expected(mask: number) {
        return {
            liga: mask & 1 ? 1 : 0,
            clig: mask & 2 ? 1 : 0,
            hlig: mask & 4 ? 1 : 0,
            dlig: mask & 8 ? 1 : 0,
        };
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
    function select(start = 0, end = 6) {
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
    keywords.forEach((keyword, mask) => {
        it('preserves exact native enum ' + keyword, () => {
            run(span('mso-ligatures:' + keyword));
            expect(features()).toEqual(expected(mask));
            expect(element().textContent).toBe('office');
        });
    });
    it('keeps alternates and sets independent of malformed ligature spellings', () => {
        run(
            ['standard contextual', 'standard-discretionary', '15', 'normal', 'bogus']
                .map((value, i) => span('mso-ligatures:' + value, 'bad' + i))
                .join('') + span('mso-contextual-alternates:no;mso-stylistic-set:8', 'other')
        );
        ['bad0', 'bad1', 'bad2', 'bad3', 'bad4'].forEach(text => {
            expect(features(text)).toEqual({});
        });
        const expected: Record<string, number> = { calt: 0 };
        for (let i = 1; i <= 20; i++) {
            expected['ss' + ('0' + i).slice(-2)] = i == 4 ? 1 : 0;
        }
        expect(features('other')).toEqual(expected);
    });
    it('composes inherited none reset without resetting calt other tags or axes', () => {
        run(
            '<div style="mso-ligatures:all;font-feature-settings:&quot;calt&quot; 1,' +
                '&quot;ss04&quot; 1;font-variation-settings:&quot;wght&quot; 530">' +
                span('mso-ligatures:none') +
                span('', 'sibling') +
                '</div>'
        );
        expect(features()).toEqual({ ...expected(0), calt: 1, ss04: 1 });
        expect(features('sibling')).toEqual({ ...expected(15), calt: 1, ss04: 1 });
        expect(getComputedStyle(element()).fontVariationSettings).toBe('"wght" 530');
    });
    it('respects inline class and scoped source precedence', () => {
        run(
            '<div class="scope">' +
                span('', 'scoped', 'class="native"') +
                '</div>' +
                span('mso-ligatures:none', 'office', 'class="native"'),
            true,
            '<style>.native{mso-ligatures:all}.scope .native{mso-ligatures:contextual}</style>'
        );
        expect(features('scoped')).toEqual(expected(2));
        expect(features()).toEqual(expected(0));
    });
    it('preserves independent CSS contextual alternates and low level tag authority', () => {
        run(
            span(
                'mso-ligatures:standard;font-variant-ligatures:no-contextual;' +
                    'font-feature-settings:"liga" 0,"dlig" 1,"ss01" 2'
            )
        );
        expect(features()).toEqual({ ...expected(0), dlig: 1, ss01: 2 });
        expect(getComputedStyle(element()).fontVariantLigatures).toBe('no-contextual');
    });
    it('lets supplied CSS common-ligatures own both common tags, not calt', () => {
        run(span('mso-ligatures:none;font-variant-ligatures:common-ligatures contextual'));
        expect(features()).toEqual({ hlig: 0, dlig: 0 });
        expect(getComputedStyle(element()).fontVariantLigatures).toContain('common-ligatures');
    });
    it('distinguishes CSS none from native none and honors low-level calt override', () => {
        run(span('mso-ligatures:all;font-variant-ligatures:none;font-feature-settings:"calt" 1'));
        expect(features()).toEqual({ calt: 1 });
        expect(getComputedStyle(element()).fontVariantLigatures).toBe('none');
    });
    it('preserves canonical generic settings and explicit normal field resets', () => {
        run(
            '<div style="font-feature-settings:&quot;calt&quot; 0,&quot;ss01&quot; 1;' +
                'font-variant-numeric:oldstyle-nums tabular-nums">' +
                span('font-feature-settings:normal') +
                span('', 'sibling') +
                '</div>',
            false
        );
        expect(features()).toEqual({});
        expect(features('sibling')).toEqual({ calt: 0, ss01: 1 });
        expect(getComputedStyle(element()).fontVariantNumeric).toBe('oldstyle-nums tabular-nums');
    });
    it('retains the requested mask across spacing font edits undo redo and clone rebuild', () => {
        run(span('mso-ligatures:all;font-feature-settings:"calt" 1;letter-spacing:1px'));
        expect(features()).toEqual({ ...expected(0), calt: 1 });
        select();
        applySegmentFormat(editor, { letterSpacing: '0px', fontFamily: 'Calibri' });
        expect(features()).toEqual({ ...expected(15), calt: 1 });
        undo(editor);
        expect(features()).toEqual({ ...expected(0), calt: 1 });
        redo(editor);
        expect(features()).toEqual({ ...expected(15), calt: 1 });
        const output = document.createElement('div');
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        texts(model)
            .filter(t => t.text == 'office')
            .forEach(t => {
                expect(t.format.letterSpacing).toBe('0px');
            });
        contentModelToDom(document, output, model, createModelToDomContext());
        expect(output.textContent).toBe(root.textContent);
        expect(output.innerHTML).toContain('&quot;liga&quot;');
    });
    it('preserves unselected ligatures during partial spacing and font formatting', () => {
        run(span('mso-ligatures:all'));
        select(1, 4);
        applySegmentFormat(editor, { letterSpacing: '1px', fontFamily: 'Gabriola' });
        expect(root.textContent).toContain('office');
        expect(features('ffi')).toEqual(expected(0));
        expect(features('o')).toEqual(expected(15));
        expect(features('ce')).toEqual(expected(15));
        applySegmentFormat(editor, { letterSpacing: 'normal' });
        expect(features('ffi')).toEqual(expected(15));
    });
    it('clears selected General content without stale source resurrection', () => {
        run(
            '<ruby style="mso-ligatures:all;font-feature-settings:&quot;calt&quot; 0">' +
                'office<rt>annotation</rt></ruby>'
        );
        const range = document.createRange();
        range.selectNode(root.querySelector('ruby')!);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const output = document.createElement('div');
        contentModelToDom(document, output, model, createModelToDomContext());
        expect(output.textContent).toContain('officeannotation');
        expect(output.innerHTML).not.toContain('font-feature-settings');
        expect(output.innerHTML).not.toContain('mso-ligatures');
    });
    it('repastes canonical presented CSS generically without retaining native requests', () => {
        run(span('mso-ligatures:all;letter-spacing:1px;font-feature-settings:"calt" 1'));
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
        expect(features()).toEqual({ ...expected(0), calt: 1 });
        select();
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual({ ...expected(0), calt: 1 });
    });
    ['mso-ligatures', 'font-feature-settings'].forEach(property => {
        it('honors rejection of ' + property + ' without native resurrection', () => {
            configure({ [property]: false });
            run(span('mso-ligatures:all'));
            expect(features()).toEqual({});
            select();
            applySegmentFormat(editor, { letterSpacing: '0px' });
            expect(features()).toEqual({});
        });
    });
    it('honors whole style rejection', () => {
        configure({}, { style: false });
        run(span('mso-ligatures:all;font-feature-settings:"calt" 0'));
        expect(features()).toEqual({});
    });
    it('honors disabled canonical parser for native and generic inputs', () => {
        configure({}, {}, { formatParserOverride: { openType: null } });
        run(span('mso-ligatures:all;font-feature-settings:"calt" 0'));
        expect(features()).toEqual({});
    });
    it('honors a custom canonical parser instead of adding native fallback', () => {
        configure(
            {},
            {},
            {
                formatParserOverride: {
                    openType: format => {
                        format.fontFeatureSettings = '"liga" 0';
                    },
                },
            }
        );
        run(span('mso-ligatures:all'));
        expect(features()).toEqual({ liga: 0 });
    });
    it('rejects malformed canonical settings without replacing inherited valid tags', () => {
        run(
            '<div style="font-feature-settings:&quot;calt&quot; 1">' +
                span('mso-ligatures:none;font-feature-settings:"bad" 1') +
                '</div>'
        );
        expect(features()).toEqual({ ...expected(0), calt: 1 });
    });
    it('honors canonical sanitizer transforms without later native resurrection', () => {
        configure({ 'font-feature-settings': () => '"liga" 0, "calt" 1' });
        run(span('mso-ligatures:all'));
        expect(features()).toEqual({ liga: 0, calt: 1 });
        select();
        applySegmentFormat(editor, { letterSpacing: '1px' });
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual({ liga: 0, calt: 1 });
    });
    it('preserves fixture text and all canonical control settings', () => {
        paste(editor, wordOpenTypeLigaturesClipboard);
        expect(features('fi fl ffi ffl st ct sp')).toEqual(expected(15));
        expect(features('the quick brown fox')).toEqual({ ...expected(0), calt: 1 });
        expect(root.textContent).toContain('Probe end guard');
    });
    it('honors explicit canonical normal instead of native optional ligatures', () => {
        run(
            span('mso-ligatures:none;font-variant-ligatures:normal;font-feature-settings:"calt" 0')
        );
        expect(features()).toEqual({ calt: 0 });
        expect(getComputedStyle(element()).fontVariantLigatures).toBe('normal');
    });
    it('replaces only the supplied low level list while retaining other canonical groups', () => {
        run(
            '<div style="font-feature-settings:&quot;calt&quot; 1,&quot;ss04&quot; 1;' +
                'font-variant-numeric:tabular-nums;font-variation-settings:&quot;wdth&quot; 80">' +
                span('mso-ligatures:none;font-feature-settings:"cv01" 3,"ABCD" 2') +
                '</div>'
        );
        expect(features()).toEqual({ ...expected(0), cv01: 3, ABCD: 2 });
        expect(getComputedStyle(element()).fontVariantNumeric).toBe('tabular-nums');
        expect(getComputedStyle(element()).fontVariationSettings).toBe('"wdth" 80');
    });
    it('restores requested ligatures from editing DOM without any cached model', () => {
        run(span('mso-ligatures:all;letter-spacing:1px;font-feature-settings:"calt" 1'));
        const model = domToContentModel(root, createDomToModelContext());
        const segment = texts(model).find(t => t.text == 'office')!;
        expect(segment.format.nativeLigatures).toBe(15);
        segment.format.letterSpacing = '0px';
        const output = document.createElement('div');
        contentModelToDom(document, output, model, createModelToDomContext());
        const outputRun = Array.from(output.querySelectorAll('span')).find(
            e => e.textContent == 'office'
        )!;
        expect(outputRun.style.fontFeatureSettings).not.toContain('"liga" 0');
        expect(outputRun.style.fontFeatureSettings).toContain('"liga"');
        expect(outputRun.style.fontFeatureSettings).toContain('"calt"');
    });
    it('ignores pasted editing requests and imports only canonical presented CSS', () => {
        run(
            span(
                'font-feature-settings:"liga" 0',
                'office',
                'data-editing-info=\'{"openType":{"nativeLigatures":15}}\''
            ),
            false
        );
        expect(features()).toEqual({ liga: 0 });
        select();
        applySegmentFormat(editor, { letterSpacing: '0px' });
        expect(features()).toEqual({ liga: 0 });
    });
    it('edits and clears only selected text inside a General feature scope', () => {
        run(
            '<ruby style="mso-ligatures:all;font-feature-settings:&quot;calt&quot; 1">' +
                'office<rt>annotation</rt></ruby>'
        );
        expect(features()).toEqual({ ...expected(15), calt: 1 });
        select(1, 4);
        applySegmentFormat(editor, { letterSpacing: '1px' });
        expect(features('ffi')).toEqual({ ...expected(0), calt: 1 });
        expect(features('ce')).toEqual({ ...expected(15), calt: 1 });
        clearFormat(editor);
        expect(features('ffi')).toEqual({});
        expect(features('ce')).toEqual({ ...expected(15), calt: 1 });
    });
});
