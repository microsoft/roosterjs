import {
    applySegmentFormat,
    clearFormat,
    getFormatState,
    setFontSize,
} from 'roosterjs-content-model-api';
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
import { wordKerningClipboard } from './htmlTemplates/wordKerningClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelSegmentFormat,
    ContentModelText,
    DomToModelOption,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

interface KerningRequest {
    nativeKerningThresholdPt?: number;
    fontKerning?: 'auto' | 'normal' | 'none';
}

describe('Word native kerning threshold', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    beforeEach(() => {
        editor = initEditor('kerning-probe');
        root = document.getElementById('kerning-probe') as HTMLDivElement;
        root.style.fontSize = '12pt';
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, head = '', bodyStyle = '') {
        paste(editor, {
            ...wordKerningClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body style="' +
                bodyStyle +
                '"><!--StartFragment--><p>Guard</p>' +
                body +
                '<p>End</p><!--EndFragment--></body></html>',
        });
    }
    function span(style: string, text = 'AVATAR', extra = '') {
        return (
            '<span ' + extra + ' style="' + style.replace(/"/g, '&quot;') + '">' + text + '</span>'
        );
    }
    function element(text = 'AVATAR'): HTMLElement {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent?.includes(text)) {
                return node.parentElement!;
            }
        }
        throw new Error('Missing run ' + text);
    }
    function projected(text = 'AVATAR') {
        return getComputedStyle(element(text)).fontKerning;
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
            } else if (block.blockType == 'Table') {
                block.rows.forEach(row => row.cells.forEach(cell => result.push(...texts(cell))));
            }
        });
        return result;
    }
    function request(text = 'AVATAR'): ContentModelSegmentFormat & KerningRequest {
        return texts(editor.getContentModelCopy('clean')).find(t => t.text.includes(text))!.format;
    }
    function select(start = 0, end = 6) {
        const range = document.createRange();
        range.setStart(element().firstChild!, start);
        range.setEnd(element().firstChild!, end);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }
    function apply(format: ContentModelSegmentFormat & KerningRequest) {
        applySegmentFormat(editor, format);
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
    for (const [threshold, size, expected] of [
        [0, 24, 'none'],
        [24, 23.5, 'none'],
        [24, 24, 'normal'],
        [24, 24.5, 'normal'],
        [0.5, 24, 'normal'],
        [1638.5, 24, 'none'],
        [32767.5, 24, 'none'],
    ] as const) {
        it('retains exporter threshold ' + threshold + ' at size ' + size, () => {
            run(span('font-size:' + size + 'pt;mso-font-kerning:' + threshold + 'pt'));
            expect(projected()).toBe(expected);
            expect(request().nativeKerningThresholdPt).toBe(threshold);
        });
    }
    it('uses continuous browser point comparisons without rounding or epsilon', () => {
        run(span('font-size:24pt;mso-font-kerning:24pt'));
        select();
        for (const [size, expected] of [
            ['23.999999pt', 'none'],
            ['24pt', 'normal'],
            ['24.000001pt', 'normal'],
            ['31.999999px', 'none'],
            ['32px', 'normal'],
        ]) {
            apply({ fontSize: size });
            expect(projected()).withContext(size).toBe(expected);
            expect(request().nativeKerningThresholdPt).toBe(24);
        }
    });
    it('preserves the request through actual font-size commands in both directions', () => {
        run(span('font-size:12pt;mso-font-kerning:24pt'));
        select();
        setFontSize(editor, '24pt');
        expect(projected()).toBe('normal');
        setFontSize(editor, '12pt');
        expect(projected()).toBe('none');
        expect(request().nativeKerningThresholdPt).toBe(24);
    });
    it('resolves source inheritance and child zero independently', () => {
        run(
            '<div style="font-size:24pt;mso-font-kerning:24pt">' +
                span('font-size:50%', 'AVATAR') +
                span('mso-font-kerning:0pt', 'zero') +
                span('', 'inherited') +
                '</div>'
        );
        expect(projected()).toBe('none');
        expect(projected('zero')).toBe('none');
        expect(projected('inherited')).toBe('normal');
        expect(request().nativeKerningThresholdPt).toBe(24);
    });
    for (const keyword of ['inherit', 'unset']) {
        for (const threshold of [0, 30]) {
            for (const competing of [false, true]) {
                it(
                    'retains native parent ' +
                        threshold +
                        ' through ' +
                        keyword +
                        ' with competing child ' +
                        competing,
                    () => {
                        run(
                            '<p>' +
                                span(
                                    'font-size:24pt;mso-font-kerning:' + threshold + 'pt',
                                    span(
                                        (competing
                                            ? 'mso-font-kerning:' + (threshold ? 0 : 24) + 'pt;'
                                            : '') +
                                            'font-kerning:' +
                                            keyword
                                    )
                                ) +
                                '</p>'
                        );
                        expect(request().nativeKerningThresholdPt).toBe(threshold);
                        expect(request().fontKerning).toBeUndefined();
                        expect(projected()).toBe('none');
                        select();
                        setFontSize(editor, '36pt');
                        expect(request().nativeKerningThresholdPt).toBe(threshold);
                        expect(projected()).toBe(threshold ? 'normal' : 'none');
                        setFontSize(editor, '24pt');
                        expect(projected()).toBe('none');
                    }
                );
            }
        }
        it('restores canonical parent authority through ' + keyword, () => {
            run(
                '<p>' +
                    span(
                        'font-size:24pt;font-kerning:none',
                        span('mso-font-kerning:1pt;font-kerning:' + keyword)
                    ) +
                    '</p>'
            );
            expect(request().nativeKerningThresholdPt).toBeUndefined();
            expect(request().fontKerning).toBe('none');
            select();
            setFontSize(editor, '36pt');
            expect(projected()).toBe('none');
        });
    }
    it('recovers stylesheet and BODY requests', () => {
        run(
            span('', 'AVATAR', 'class="native"') + span('', 'body'),
            true,
            '<style>.native{mso-font-kerning:0pt}</style>',
            'font-size:24pt;mso-font-kerning:24pt'
        );
        expect(projected()).toBe('none');
        expect(projected('body')).toBe('normal');
        expect(request('body').nativeKerningThresholdPt).toBe(24);
    });
    it('rejects malformed or out-of-export-domain requests without destroying inheritance', () => {
        const invalid = ['-1pt', '32768pt', '24.1pt', '24', '2em', '1e1pt', 'none', 'NaNpt'];
        run(
            '<div style="mso-font-kerning:0pt">' +
                invalid.map((v, i) => span('mso-font-kerning:' + v, 'bad' + i)).join('') +
                '</div>'
        );
        invalid.forEach((_, i) => {
            expect(projected('bad' + i)).toBe('none');
            expect(request('bad' + i).nativeKerningThresholdPt).toBe(0);
        });
    });
    for (const value of ['auto', 'normal', 'none'] as const) {
        it('gives canonical CSS authority to ' + value, () => {
            run(span('font-size:24pt;mso-font-kerning:30pt;font-kerning:' + value));
            expect(projected()).toBe(value);
            expect(request().nativeKerningThresholdPt).toBeUndefined();
            expect(request().fontKerning).toBe(value);
        });
    }
    it('honors canonical initial and inherited resets', () => {
        run(
            '<div style="font-kerning:none">' +
                span('mso-font-kerning:1pt;font-kerning:inherit') +
                span('mso-font-kerning:1pt;font-kerning:initial', 'initial') +
                '</div>'
        );
        expect(projected()).toBe('none');
        expect(projected('initial')).toBe('auto');
        expect(request().nativeKerningThresholdPt).toBeUndefined();
    });
    it('keeps low-level kern and all previous independent fields unchanged', () => {
        run(
            span(
                'font-size:24pt;mso-font-kerning:30pt;mso-ligatures:all;' +
                    'mso-number-form:oldstyle;mso-number-spacing:tabular;mso-contextual-alternates:yes;' +
                    'mso-stylistic-set:1;font-feature-settings:"kern" 1,"cv01" 3;' +
                    'font-variation-settings:"wght" 530'
            )
        );
        expect(projected()).toBe('none');
        const format = request();
        expect(format).toEqual(
            jasmine.objectContaining({
                nativeLigatures: 15,
                nativeNumberForm: 'oldstyle',
                nativeNumberSpacing: 'tabular',
                nativeContextualAlternates: true,
                nativeStylisticSets: 1,
            })
        );
        expect(getComputedStyle(element()).fontFeatureSettings).toMatch(/"kern"(?: 1)?(?:,|$)/);
        expect(getComputedStyle(element()).fontFeatureSettings).toContain('"cv01" 3');
        expect(getComputedStyle(element()).fontVariationSettings).toBe('"wght" 530');
    });
    it('applies explicit authority changes while omitted fields preserve requests', () => {
        run(span('font-size:12pt;mso-font-kerning:24pt'));
        select();
        apply({ fontWeight: 'bold' });
        expect(request().nativeKerningThresholdPt).toBe(24);
        apply({ fontKerning: 'none' });
        expect(request().nativeKerningThresholdPt).toBeUndefined();
        apply({ nativeKerningThresholdPt: 0 });
        expect(request().fontKerning).toBeUndefined();
        expect(request().nativeKerningThresholdPt).toBe(0);
        apply({ nativeKerningThresholdPt: undefined, fontKerning: 'auto' });
        expect(projected()).toBe('auto');
        expect(request().nativeKerningThresholdPt).toBeUndefined();
    });
    it('preserves collapsed pending formatting and clean clone reconstruction', () => {
        run(span('font-size:12pt;mso-font-kerning:24pt'));
        select(3, 3);
        apply({ fontSize: '24pt' });
        const model = domToContentModel(exportClean(), createDomToModelContext());
        expect(texts(model).filter(t => t.text.includes('AVA'))[0].format).toEqual(
            jasmine.objectContaining({ nativeKerningThresholdPt: 24 })
        );
    });
    it('authenticates last projection rather than recomputing it at the newly edited size', () => {
        run(span('font-size:12pt;mso-font-kerning:24pt'));
        element().style.fontSize = '24pt';
        const model = domToContentModel(root, createDomToModelContext());
        const target = texts(model).find(t => t.text == 'AVATAR')!;
        expect(target.format).toEqual(jasmine.objectContaining({ nativeKerningThresholdPt: 24 }));
        const output = document.createElement('div');
        contentModelToDom(document, output, cloneModel(model), createModelToDomContext());
        expect(output.querySelector('[data-editing-info]')?.getAttribute('style')).toContain(
            'font-kerning: normal'
        );
    });
    it('drops native authority when trusted presentation is explicitly changed', () => {
        run(span('font-size:12pt;mso-font-kerning:24pt'));
        element().style.fontKerning = 'normal';
        const target = texts(domToContentModel(root, createDomToModelContext())).find(
            t => t.text == 'AVATAR'
        )!;
        expect((target.format as KerningRequest).nativeKerningThresholdPt).toBeUndefined();
        expect((target.format as KerningRequest).fontKerning).toBe('normal');
    });
    it('preserves unresolved detached requests without manufacturing a size', () => {
        run(span('font-size:12pt;mso-font-kerning:24pt'));
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const stripSizes = (group: ContentModelBlockGroup) => {
            group.blocks.forEach(block => {
                if (block.blockType == 'Paragraph') {
                    delete block.segmentFormat?.fontSize;
                    block.segments.forEach(s => delete s.format.fontSize);
                } else if ('blocks' in block) {
                    stripSizes(block);
                }
            });
        };
        stripSizes(model);
        delete model.format?.fontSize;
        const output = document.createElement('div');
        contentModelToDom(document, output, model, createModelToDomContext());
        const reparsed = texts(domToContentModel(output, createDomToModelContext())).find(
            t => t.text == 'AVATAR'
        )!;
        expect((reparsed.format as KerningRequest).nativeKerningThresholdPt).toBe(24);
        const meta = Array.from(output.querySelectorAll('[data-editing-info]'))
            .map(e => e.getAttribute('data-editing-info'))
            .join('');
        expect(meta).toContain('"unresolved"');
        expect(output.innerHTML).not.toContain('font-kerning: none');
        expect(output.innerHTML).not.toContain('font-kerning: normal');
    });
    it('ignores forged metadata and vendor CSS on generic paste', () => {
        run(span('font-size:12pt;mso-font-kerning:24pt'));
        const html = exportClean().innerHTML;
        configure();
        run(html + span('mso-font-kerning:0pt', 'vendor'), false);
        expect(request().nativeKerningThresholdPt).toBeUndefined();
        expect(projected()).toBe('none');
        expect(projected('vendor')).toBe('auto');
        select();
        apply({ fontSize: '48pt' });
        expect(projected()).toBe('none');
    });
    it('clears selected General text and survives undo redo without resurrecting state', () => {
        run('<ruby style="font-size:24pt;mso-font-kerning:0pt">AVATAR<rt>annotation</rt></ruby>');
        select(1, 4);
        clearFormat(editor);
        expect(projected('VAT')).toBe('auto');
        expect(projected('AR')).toBe('none');
        undo(editor);
        expect(projected()).toBe('none');
        redo(editor);
        expect(projected('VAT')).toBe('auto');
    });
    for (const property of ['mso-font-kerning', 'font-kerning']) {
        it('honors rejection of ' + property + ' across edits', () => {
            configure({ [property]: false });
            run(span('font-size:12pt;mso-font-kerning:24pt'));
            expect(request().nativeKerningThresholdPt).toBeUndefined();
            select();
            apply({ fontSize: '48pt' });
            expect(projected()).toBe('auto');
        });
    }
    for (const blocked of ['none', 'normal']) {
        it('validates future projection branch ' + blocked + ' before preserving a request', () => {
            configure({ 'font-kerning': value => (value == blocked ? undefined : value) });
            run(span('font-size:12pt;mso-font-kerning:24pt'));
            expect(request().nativeKerningThresholdPt).toBeUndefined();
            select();
            apply({ fontSize: '48pt' });
            expect(projected()).not.toBe(blocked);
        });
    }
    it('honors whole style rejection and transformed vendor input', () => {
        configure({}, { style: false });
        run(span('font-size:24pt;mso-font-kerning:0pt'));
        expect(request().nativeKerningThresholdPt).toBeUndefined();
        configure({ 'mso-font-kerning': () => '0pt' });
        run(span('font-size:24pt;mso-font-kerning:24pt'));
        expect(request().nativeKerningThresholdPt).toBe(0);
        expect(projected()).toBe('none');
    });
    for (const bodyStyle of ['', 'font-size:12pt;mso-font-kerning:24pt', 'font-kerning:normal']) {
        it('isolates marker and body thresholds ' + bodyStyle, () => {
            run(
                '<p style="mso-list:l0 level1 lfo1"><span style="font-size:24pt;mso-font-kerning:24pt">' +
                    '<span style="mso-list:Ignore">3.<span>&nbsp;</span></span></span>' +
                    span(bodyStyle) +
                    '</p>',
                true,
                '<style>@list l0:level1{mso-level-number-format:decimal;mso-level-start-at:3}</style>'
            );
            expect(getComputedStyle(root.querySelector('li')!).fontKerning).toBe('normal');
            expect(projected()).toBe(
                bodyStyle ? (bodyStyle.includes('mso-') ? 'none' : 'normal') : 'auto'
            );
            if (bodyStyle.includes('mso-')) {
                select();
                apply({ fontSize: '24pt' });
                expect(projected()).toBe('normal');
                apply({ fontSize: '12pt' });
                expect(projected()).toBe('none');
            }
        });
    }
    it('recomputes unselected cached paragraphs after host-size changes', () => {
        run(span('mso-font-kerning:24pt'));
        expect(projected()).toBe('none');
        root.style.fontSize = '36pt';
        const model = editor.getContentModelCopy('clean');
        texts(model).forEach(t => delete t.format.fontSize);
        model.blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                delete block.segmentFormat?.fontSize;
            }
        });
        delete model.format?.fontSize;
        editor.formatContentModel(current => {
            Object.assign(current, model);
            return true;
        });
        expect(projected()).toBe('normal');
        root.style.fontSize = '12pt';
        editor.formatContentModel(() => true);
        expect(projected()).toBe('none');
    });
    it('preserves all six typed clipboard fields and the three threshold branches', () => {
        expect(Object.keys(wordKerningClipboard).sort()).toEqual([
            'customValues',
            'files',
            'image',
            'rawHtml',
            'text',
            'types',
        ]);
        paste(editor, { ...wordKerningClipboard });
        const runs = texts(editor.getContentModelCopy('clean')).filter(
            t => t.text == 'AVATAR To Wa'
        );
        expect(runs.map(t => (t.format as KerningRequest).nativeKerningThresholdPt)).toEqual([
            0,
            30,
            24,
        ]);
        expect(root.textContent).toContain('Probe end guard');
    });
    for (const parser of [
        null,
        (format: KerningRequest) => {
            format.fontKerning = 'normal';
        },
    ]) {
        it('honors editor parser ' + (parser ? 'replacement' : 'disablement'), () => {
            configure({}, {}, { formatParserOverride: { kerning: parser } });
            run(span('font-size:12pt;mso-font-kerning:24pt'));
            expect(projected()).toBe(parser ? 'normal' : 'auto');
            expect(request().nativeKerningThresholdPt).toBeUndefined();
        });
    }
    it('transfers the painter request rather than the current projection and supports an absent source reset', () => {
        run(span('font-size:12pt;mso-font-kerning:24pt'));
        select();
        const state = getFormatState(editor) as KerningRequest;
        expect(state.nativeKerningThresholdPt).toBe(24);
        configure();
        run(span('font-size:48pt;mso-font-kerning:0pt'));
        select();
        apply({ nativeKerningThresholdPt: state.nativeKerningThresholdPt });
        expect(projected()).toBe('normal');
        apply({ fontSize: '12pt' });
        expect(projected()).toBe('none');
        apply({ nativeKerningThresholdPt: undefined, fontKerning: 'auto' });
        expect(projected()).toBe('auto');
        expect(request().nativeKerningThresholdPt).toBeUndefined();
    });
    it('does not fabricate a single painter threshold from a mixed selection', () => {
        run(span('mso-font-kerning:0pt', 'AVA') + span('mso-font-kerning:24pt', 'TAR'));
        const range = document.createRange();
        range.setStart(element('AVA').firstChild!, 0);
        range.setEnd(element('TAR').firstChild!, 3);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        expect((getFormatState(editor) as KerningRequest).nativeKerningThresholdPt).toBeUndefined();
        expect(
            texts(editor.getContentModelCopy('clean')).filter(
                t => t.text == 'AVA' || t.text == 'TAR'
            ).length
        ).toBe(2);
    });
    it('resolves table-cell sizes independently from neighbouring cells', () => {
        run(
            '<table><tr><td style="font-size:12pt;mso-font-kerning:24pt">' +
                span('', 'AVATAR') +
                '</td><td style="font-size:24pt;mso-font-kerning:24pt">' +
                span('', 'other') +
                '</td></tr></table>'
        );
        expect(projected()).toBe('none');
        expect(projected('other')).toBe('normal');
        expect(request().nativeKerningThresholdPt).toBe(24);
    });
    it('retains unresolved expression and superscript requests without claiming native size equivalence', () => {
        run(span('font-size:24pt;mso-font-kerning:24pt'));
        select();
        apply({ fontSize: 'var(--unknown-size)' });
        expect(projected()).toBe('auto');
        expect(request().nativeKerningThresholdPt).toBe(24);
        apply({ fontSize: '24pt', superOrSubScriptSequence: 'super' });
        expect(projected()).toBe('auto');
        expect(request().nativeKerningThresholdPt).toBe(24);
        apply({ superOrSubScriptSequence: '' });
        expect(projected()).toBe('normal');
    });
    it('resolves API-relative sizes using their paragraph base rather than a guessed default', () => {
        run('<p style="font-size:24pt">' + span('mso-font-kerning:24pt') + '</p>');
        select();
        apply({ fontSize: '50%' });
        expect(projected()).toBe('none');
        apply({ fontSize: '100%' });
        expect(projected()).toBe('normal');
    });
    it('resolves relative child sizes inside retained General scopes', () => {
        run(
            '<ruby style="font-size:24pt;mso-font-kerning:24pt">' +
                span('font-size:50%') +
                '<rt>annotation</rt></ruby>'
        );
        expect(projected()).toBe('none');
        expect(getComputedStyle(element()).fontSize).toBe('16px');
        expect(request().nativeKerningThresholdPt).toBe(24);
    });
});
