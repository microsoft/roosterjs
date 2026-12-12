import {
    applySegmentFormat,
    clearFormat,
    getFormatState,
    setFontSize,
} from 'roosterjs-content-model-api';
import { Editor, paste, undo, redo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    getSegmentTextFormat,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordAutospaceClipboard } from './htmlTemplates/wordAutospaceClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelSegmentFormat,
    ContentModelText,
    DomToModelOption,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

interface Autospace {
    textAutospace?: 'normal' | 'no-autospace' | '';
}

describe('Word East Asian autospace', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    beforeEach(() => {
        editor = initEditor('autospace-probe');
        root = document.getElementById('autospace-probe') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, head = '', bodyStyle = '') {
        paste(editor, {
            ...wordAutospaceClipboard,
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
    function span(policy: string, text = '漢A漢1') {
        return '<span style="text-autospace:' + policy + '">' + text + '</span>';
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
    function format(text = '漢A漢1'): ContentModelSegmentFormat & Autospace {
        return texts(editor.getContentModelCopy('clean')).find(t => t.text.includes(text))!.format;
    }
    function node(text = '漢A漢1'): Text {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let current: Node | null;
        while ((current = walker.nextNode())) {
            if (current.textContent?.includes(text)) {
                return current as Text;
            }
        }
        throw new Error('Missing ' + text);
    }
    function policy(text = '漢A漢1') {
        return getComputedStyle(node(text).parentElement!).getPropertyValue('text-autospace');
    }
    function select(start = 0, end = 4) {
        const range = document.createRange();
        range.setStart(node(), start);
        range.setEnd(node(), end);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }
    function exportClean() {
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
        return output.innerHTML;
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
    for (const [source, expected] of [
        ['ideograph-numeric ideograph-other', 'normal'],
        ['ideograph-numeric   ideograph-other', 'normal'],
        ['none', 'no-autospace'],
        ['normal', 'normal'],
        ['no-autospace', 'no-autospace'],
    ]) {
        it('roundtrips ' + source + ' through clone and generic transport', () => {
            run('<p>' + span(source) + '</p>');
            expect(format().textAutospace).toBe(expected);
            expect(policy()).toBe(expected);
            const html = exportClean();
            expect(html).toContain('text-autospace: ' + expected);
            root.textContent = '';
            run(html, false);
            expect(format().textAutospace).toBe(expected);
            expect(root.textContent).toContain('漢A漢1');
        });
    }
    for (const keyword of ['inherit', 'unset']) {
        for (const word of [true, false]) {
            it('preserves canonical ' + keyword + ' inheritance, Word ' + word, () => {
                run(
                    '<p style="text-autospace:normal">' +
                        span(keyword, '漢A漢1漢') +
                        '<span style="text-autospace:no-autospace">' +
                        span(keyword, '漢B漢2') +
                        '</span></p>',
                    word
                );
                expect(policy()).toBe('normal');
                expect(format().textAutospace).toBe('normal');
                expect(policy('漢B漢2')).toBe('no-autospace');
                const html = exportClean();
                root.textContent = '';
                run(html, false);
                expect(policy()).toBe('normal');
                expect(format('漢B漢2').textAutospace).toBe('no-autospace');
            });
        }
        it('keeps canonical ' + keyword + ' authority over CSSOM-invalid native requests', () => {
            run(
                '<p style="text-autospace:normal"><span class="inherited" style="text-autospace:ideograph-numeric">漢A漢1</span></p>',
                true,
                '<style>.inherited{text-autospace:' + keyword + '}</style>'
            );
            expect(policy()).toBe('normal');
            expect(format().textAutospace).toBe('normal');
        });
    }
    for (const source of [
        'ideograph-numeric',
        'ideograph-other',
        'ideograph-alpha',
        'ideograph-other ideograph-numeric',
        'ideograph-numeric ideograph-other extra',
        'ideograph-numeric ideograph-other !msorm',
    ]) {
        it('contains unsupported child ' + source + ' without enabling either category', () => {
            run(
                '<p style="text-autospace:ideograph-numeric ideograph-other">' +
                    span(source) +
                    span('normal', '漢B漢2') +
                    '</p>'
            );
            expect(format().textAutospace).toBe('no-autospace');
            expect(policy()).toBe('no-autospace');
            expect(format('漢B漢2').textAutospace).toBe('normal');
            expect(exportClean()).toContain('text-autospace: no-autospace');
        });
    }
    it('does not recognize mso spelling or generic native aliases', () => {
        run('<p style="mso-text-autospace:ideograph-numeric ideograph-other">漢A漢1</p>');
        expect(format().textAutospace).not.toBe('normal');
        root.textContent = '';
        run('<p>' + span('ideograph-numeric ideograph-other') + '</p>', false);
        expect(format().textAutospace).not.toBe('normal');
    });
    it('preserves actual source inheritance and nested resets', () => {
        run(
            '<div style="text-autospace:ideograph-numeric ideograph-other"><p>漢A漢1' +
                span('none', '漢B漢2') +
                '</p></div>'
        );
        expect(format().textAutospace).toBe('normal');
        expect(format('漢B漢2').textAutospace).toBe('no-autospace');
    });
    it('preserves body policy without inferring an absent native default', () => {
        run('<p>漢A漢1</p>', true, '', 'text-autospace:ideograph-numeric ideograph-other');
        expect(format().textAutospace).toBe('normal');
    });
    it('keeps canonical BODY authority over a later CSSOM-invalid native alias', () => {
        run(
            '<p>漢A漢1</p>',
            true,
            '',
            'text-autospace:no-autospace;text-autospace:ideograph-numeric ideograph-other'
        );
        expect(format().textAutospace).toBe('no-autospace');
        expect(policy()).toBe('no-autospace');
    });
    it('respects inline canonical authority over raw class aliases', () => {
        run(
            '<p class="a" style="text-autospace:no-autospace">漢A漢1</p>',
            true,
            '<style>.a{text-autospace:ideograph-numeric ideograph-other}</style>'
        );
        expect(format().textAutospace).toBe('no-autospace');
    });
    it('preserves stylesheet-only native policy within shared helper precedence', () => {
        run(
            '<p class="a">漢A漢1</p>',
            true,
            '<style>.a{text-autospace:ideograph-numeric ideograph-other}</style>'
        );
        expect(format().textAutospace).toBe('normal');
    });
    for (const tag of ['mark', 'section']) {
        it('carries inherited policy through General ' + tag + ' and partial clear', () => {
            run('<div style="text-autospace:normal"><' + tag + '>漢A漢1</' + tag + '></div>');
            expect(format().textAutospace).toBe('normal');
            select(0, 2);
            clearFormat(editor);
            expect(policy('漢A')).toBe('no-autospace');
            expect(policy('漢1')).toBe('normal');
            expect(exportClean()).toContain('text-autospace: no-autospace');
        });
    }
    it('applies, reads, changes font, clears and undoes the scalar on selected text', () => {
        run('<p>漢A漢1</p>');
        select();
        const enabled: ContentModelSegmentFormat & Autospace = { textAutospace: 'normal' };
        applySegmentFormat(editor, enabled);
        expect(format().textAutospace).toBe('normal');
        expect((getFormatState(editor) as Autospace).textAutospace).toBe('normal');
        expect(
            (getSegmentTextFormat({
                segmentType: 'Text',
                text: '漢A漢1',
                format: format(),
            }) as Autospace).textAutospace
        ).toBe('normal');
        setFontSize(editor, '24pt');
        expect(format().textAutospace).toBe('normal');
        clearFormat(editor);
        expect(policy()).toBe('no-autospace');
        undo(editor);
        expect(policy()).toBe('normal');
        redo(editor);
        expect(policy()).toBe('no-autospace');
    });
    it('retains explicit disabled pending typing and split text', () => {
        run('<p style="text-autospace:normal">漢A漢1</p>');
        select(2, 2);
        const disabled: ContentModelSegmentFormat & Autospace = { textAutospace: 'no-autospace' };
        applySegmentFormat(editor, disabled);
        expect((getFormatState(editor) as Autospace).textAutospace).toBe('no-autospace');
        paste(editor, { ...wordAutospaceClipboard, types: ['text/plain'], rawHtml: '', text: 'X' });
        expect(format('X').textAutospace).toBe('no-autospace');
        expect(root.textContent).toContain('漢AX漢1');
    });
    for (const owner of ['p', 'span']) {
        it('rejects source/output property for ' + owner, () => {
            configure({ 'text-autospace': (value, tag) => (tag == owner ? null : value) });
            run('<p style="text-autospace:ideograph-numeric ideograph-other">漢A漢1</p>');
            expect(format().textAutospace).not.toBe('normal');
        });
        it('rejects source/output style for ' + owner, () => {
            configure({}, { style: (value, tag) => (tag == owner ? null : value) });
            run('<p style="text-autospace:ideograph-numeric ideograph-other">漢A漢1</p>');
            expect(format().textAutospace).not.toBe('normal');
        });
    }
    it('honors policy-authored canonical transformation', () => {
        configure({ 'text-autospace': () => 'no-autospace' });
        run('<p style="text-autospace:ideograph-numeric ideograph-other">漢A漢1</p>');
        expect(format().textAutospace).toBe('no-autospace');
    });
    for (const parser of [
        null,
        (format: Autospace) => {
            format.textAutospace = 'no-autospace';
        },
    ]) {
        it('honors default parser ' + (parser ? 'replacement' : 'disablement'), () => {
            const options: DomToModelOption & {
                formatParserOverride: { textAutospace: typeof parser };
            } = { formatParserOverride: { textAutospace: parser } };
            configure({}, {}, options);
            run('<p style="text-autospace:ideograph-numeric ideograph-other">漢A漢1</p>');
            expect(format().textAutospace).toBe(parser ? 'no-autospace' : undefined);
        });
    }
    it('does not infer a mixed format and can paint an explicit disabled reset', () => {
        run('<p>' + span('normal', '漢A') + span('no-autospace', '漢1') + '</p>');
        const range = document.createRange();
        range.setStart(node('漢A'), 0);
        range.setEnd(node('漢1'), 2);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        expect((getFormatState(editor) as Autospace).textAutospace).toBeUndefined();
        const disabled: ContentModelSegmentFormat & Autospace = { textAutospace: 'no-autospace' };
        applySegmentFormat(editor, disabled);
        expect(format().textAutospace).toBe('no-autospace');
        expect(policy()).toBe('no-autospace');
    });
    it('preserves canonical disabled barriers through genuine nested lists and cloning', () => {
        run(
            '<ul style="text-autospace:normal"><li>漢B漢2<ul><li style="text-autospace:ideograph-numeric">漢A漢1</li></ul></li></ul>'
        );
        expect(policy()).toBe('no-autospace');
        const html = exportClean();
        root.textContent = '';
        run(html, false);
        expect(policy()).toBe('no-autospace');
    });
    it('imports the typed six-field fixture without changing original characters', () => {
        paste(editor, { ...wordAutospaceClipboard });
        const runs = texts(editor.getContentModelCopy('clean')).filter(
            t => t.text == '漢A漢1漢A漢1漢'
        );
        expect(runs.map(t => (t.format as Autospace).textAutospace)).toEqual([
            'normal',
            'no-autospace',
            'normal',
            'no-autospace',
        ]);
        expect(root.textContent).toBe('Start' + '漢A漢1漢A漢1漢'.repeat(4) + 'End');
    });
    it('withholds conversion-owned normal when containment is denied', () => {
        configure({ 'text-autospace': value => (value == 'no-autospace' ? null : value) });
        run(
            '<p style="text-autospace:ideograph-numeric ideograph-other">' +
                span('ideograph-numeric') +
                '</p>'
        );
        expect(policy()).not.toBe('normal');
        expect(format().textAutospace).not.toBe('normal');
    });
    it('does not broaden a source-policy-erased child when containment is also denied', () => {
        configure({
            'text-autospace': value =>
                value == 'ideograph-numeric' || value == 'no-autospace' ? null : value,
        });
        run(
            '<p style="text-autospace:ideograph-numeric ideograph-other">' +
                span('ideograph-numeric') +
                '</p>'
        );
        expect(policy()).not.toBe('normal');
        expect(format().textAutospace).not.toBe('normal');
    });
    it('withholds unsafe native body inheritance when child containment is denied', () => {
        configure({ 'text-autospace': value => (value == 'no-autospace' ? null : value) });
        run(
            '<p>' + span('ideograph-numeric') + '</p>',
            true,
            '',
            'text-autospace:ideograph-numeric ideograph-other'
        );
        expect(policy()).not.toBe('normal');
    });
    it('contains absent independent list bodies when markers inherit class policy', () => {
        run(
            '<p style="mso-list:l0 level1 lfo1;text-autospace:ideograph-numeric ideograph-other"><span style="mso-list:Ignore">1. </span>漢B漢2</p>' +
                '<p style="mso-list:l0 level2 lfo1"><span class="marker" style="mso-list:Ignore">1. </span>漢A漢1</p>',
            true,
            '<style>.marker{text-autospace:normal}@list l0:level1{mso-level-number-format:decimal}@list l0:level2{mso-level-number-format:decimal}</style>'
        );
        expect(policy()).toBe('no-autospace');
        expect(format().textAutospace).toBe('no-autospace');
    });
    it('clears full paragraph defaults without restoring normal on later edits', () => {
        run('<p style="text-autospace:normal">漢A漢1</p>');
        select();
        clearFormat(editor);
        const html = exportClean();
        expect(html).not.toContain('text-autospace: normal');
        setFontSize(editor, '18pt');
        expect(policy()).toBe('no-autospace');
    });
    it('does not counterfeit containment when authoritative modern normal forbids resets', () => {
        configure({ 'text-autospace': value => (value == 'no-autospace' ? null : value) });
        run('<p style="text-autospace:normal">' + span('ideograph-numeric') + '</p>');
        expect(exportClean()).not.toContain('text-autospace: no-autospace');
    });
    it('preserves all earlier native fields while applying autospace', () => {
        run(
            '<p style="text-autospace:ideograph-numeric ideograph-other">' +
                '<span style="font-size:24pt;mso-font-kerning:0pt;mso-font-width:100%;mso-ligatures:standardcontextual;' +
                'mso-number-form:lining;mso-number-spacing:tabular;mso-contextual-alternates:yes;mso-stylistic-set:1">漢A漢1</span></p>'
        );
        expect(format().textAutospace).toBe('normal');
        expect(format().nativeKerningThresholdPt).toBe(0);
        expect(getComputedStyle(node().parentElement!).fontKerning).toBe('none');
    });
    it('keeps independent reconstructed list bodies separate from marker and prior item', () => {
        const head =
            '<style>@list l0:level1{mso-level-number-format:decimal;mso-level-text:"%1."}' +
            '@list l0:level2{mso-level-number-format:decimal;mso-level-text:"%2."}</style>';
        run(
            '<p style="mso-list:l0 level1 lfo1;text-autospace:ideograph-numeric ideograph-other">' +
                '<span style="mso-list:Ignore">1. </span>漢B漢2</p>' +
                '<p style="mso-list:l0 level2 lfo1;text-autospace:ideograph-numeric">' +
                '<span style="mso-list:Ignore;text-autospace:normal">1. </span>漢A漢1</p>' +
                '<p style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore;text-autospace:normal">2. </span>漢C漢3</p>',
            true,
            head
        );
        expect(root.querySelectorAll('li').length).toBe(3);
        expect(format('漢B漢2').textAutospace).toBe('normal');
        expect(policy()).toBe('no-autospace');
        expect(policy('漢C漢3')).not.toBe('normal');
        const html = exportClean();
        root.textContent = '';
        run(html, false);
        expect(policy()).toBe('no-autospace');
        expect(policy('漢C漢3')).not.toBe('normal');
    });
    for (const transform of [false, true]) {
        it('honors actual generated LI output policy, transform ' + transform, () => {
            configure({
                'text-autospace': (value, tag) =>
                    tag == 'li' ? (transform ? 'no-autospace' : null) : value,
            });
            run(
                '<p style="mso-list:l0 level1 lfo1;text-autospace:normal"><span style="mso-list:Ignore;text-autospace:normal">1. </span>漢A漢1</p>',
                true,
                '<style>@list l0:level1{mso-level-number-format:decimal}</style>'
            );
            expect(policy()).toBe('normal');
            expect(root.querySelector('li')!.style.getPropertyValue('text-autospace')).toBe(
                transform ? 'no-autospace' : ''
            );
        });
    }
});
