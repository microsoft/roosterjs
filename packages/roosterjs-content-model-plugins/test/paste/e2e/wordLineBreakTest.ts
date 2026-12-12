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
import { wordLineBreakClipboard } from './htmlTemplates/wordLineBreakClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelSegmentFormat,
    ContentModelText,
    EditorOptions,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

// Structural test types let the identical tests execute against the immediate parent.
type Policy = 'auto' | 'normal' | 'loose' | 'strict' | 'anywhere' | 'after-white-space';
interface LineBreak {
    lineBreak?: Policy;
}

describe('Supplied line-breaking policy', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    beforeEach(() => {
        editor = initEditor('line-break-probe');
        root = document.getElementById('line-break-probe') as HTMLDivElement;
        root.style.setProperty('-webkit-line-break', 'after-white-space');
        root.lang = 'ja';
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, bodyStyle = '', head = '') {
        paste(editor, {
            ...wordLineBreakClipboard,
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
    function format(text = 'あああぁああ'): ContentModelSegmentFormat & LineBreak {
        return texts(editor.getContentModelCopy('clean')).find(t => t.text.includes(text))!.format;
    }
    function node(text = 'あああぁああ'): Text {
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let current: Node | null;
        while ((current = walk.nextNode())) {
            if (current.textContent?.includes(text)) {
                return current as Text;
            }
        }
        throw new Error('Missing ' + text);
    }
    function policy(text = 'あああぁああ') {
        return getComputedStyle(node(text).parentElement!).lineBreak;
    }
    function select(start = 0, end = 6, text = 'あああぁああ') {
        const range = document.createRange();
        range.setStart(node(text), start);
        range.setEnd(node(text), end);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }
    function exported() {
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
        options: EditorOptions = {}
    ) {
        editor.dispose();
        root.textContent = '';
        editor = new Editor(root, {
            ...options,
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
    for (const value of [
        'auto',
        'normal',
        'loose',
        'strict',
        'anywhere',
        'after-white-space',
    ] as Policy[]) {
        it('roundtrips supplied ' + value + ' as a scalar through clone and generic paste', () => {
            const property = value == 'after-white-space' ? '-webkit-line-break' : 'line-break';
            run('<p style="' + property + ':' + value + '">あああぁああ</p>');
            expect(format().lineBreak).toBe(value);
            expect(policy()).toBe(value);
            const html = exported();
            expect(html).toContain(property + ': ' + value);
            root.textContent = '';
            run(html, false);
            expect(format().lineBreak).toBe(value);
            expect(policy()).toBe(value);
        });
    }
    it('recovers BODY outside the fragment without populating document defaults', () => {
        run('<p>あああぁああ</p>', true, 'line-break:strict');
        expect(format().lineBreak).toBe('strict');
        expect(policy()).toBe('strict');
        expect(
            (editor.getContentModelCopy('clean').format as LineBreak)?.lineBreak
        ).toBeUndefined();
    });
    it('keeps absent and unsupported native policies ambient', () => {
        run('<p style="mso-line-break-override:restrictions">あああぁああ</p>');
        expect(format().lineBreak).toBeUndefined();
        expect(policy()).toBe('after-white-space');
    });
    for (const keyword of ['inherit', 'unset', 'initial']) {
        it('resolves ' + keyword + ' without an unsupported barrier', () => {
            run(
                '<div style="line-break:strict"><p><span style="line-break:' +
                    keyword +
                    '">あああぁああ</span></p><p>Sibling</p></div>'
            );
            expect(format().lineBreak).toBe(keyword == 'initial' ? 'auto' : 'strict');
            expect(format('Sibling').lineBreak).toBe('strict');
        });
    }
    for (const [style, expected] of [
        ['line-break:strict;-webkit-line-break:after-white-space', 'after-white-space'],
        ['-webkit-line-break:after-white-space;line-break:strict', 'strict'],
        ['line-break:strict!important;-webkit-line-break:after-white-space', 'strict'],
        ['-webkit-line-break:after-white-space!important;line-break:strict', 'after-white-space'],
        ['line-break:normal;-webkit-line-break:strict', 'strict'],
        ['-webkit-line-break:normal;line-break:strict', 'strict'],
    ]) {
        it('honors actual declaration priority/order: ' + style, () => {
            run('<p style="' + style + '">あああぁああ</p>');
            expect(format().lineBreak).toBe(expected);
            expect(policy()).toBe(expected);
        });
    }
    it('preserves inlined class and explicit local authority', () => {
        run(
            '<p class="strict"><span style="line-break:normal">あああぁああ</span></p>',
            true,
            '',
            '<style>.strict{line-break:strict}</style>'
        );
        expect(format().lineBreak).toBe('normal');
    });
    for (const [style, expected] of [
        ['line-break:strict!important;-webkit-line-break:after-white-space', 'strict'],
        ['-webkit-line-break:after-white-space;line-break:strict', 'strict'],
        ['line-break:strict;-webkit-line-break:after-white-space', undefined],
        ['-webkit-line-break:after-white-space!important;line-break:strict', undefined],
    ]) {
        it('applies alias denial only to the winning source declaration: ' + style, () => {
            configure({ '-webkit-line-break': false });
            run('<p style="' + style + '">あああぁああ</p>');
            expect(format().lineBreak).toBe(expected);
            expect(policy()).toBe(expected || 'after-white-space');
        });
    }
    it('does not let a losing generated-owner alias deny the standard winner', () => {
        configure(
            { '-webkit-line-break': false },
            {
                style: (value, tag) =>
                    tag == 'span' && value.includes('line-break:')
                        ? 'line-break:strict!important;-webkit-line-break:after-white-space'
                        : value,
            }
        );
        run('<p style="line-break:strict">あああぁああ</p>');
        expect(format().lineBreak).toBe('strict');
        expect(policy()).toBe('strict');
    });
    it('inherits through table row and General content without stale clone CSS', () => {
        run(
            '<table style="line-break:strict"><tbody><tr><td><p><abbr style="-webkit-line-break:normal">あああぁああ</abbr></p><p>Sibling</p></td></tr></tbody></table>'
        );
        expect(format().lineBreak).toBe('normal');
        expect(format('Sibling').lineBreak).toBe('strict');
        select();
        applySegmentFormat(editor, { lineBreak: 'loose' } as ContentModelSegmentFormat & LineBreak);
        expect(policy()).toBe('loose');
        expect(exported()).not.toContain('-webkit-line-break: normal');
    });
    it('keeps rebuilt list body separate from marker and source sibling scopes', () => {
        run(
            '<p style="mso-list:l0 level1 lfo1;line-break:strict"><span style="mso-list:Ignore;line-break:normal">1. </span>あああぁああ</p>' +
                '<p style="mso-list:l0 level2 lfo1;line-break:normal"><span style="mso-list:Ignore;line-break:strict">1. </span>Child</p>',
            true,
            '',
            '<style>@list l0:level1{mso-level-number-format:decimal}@list l0:level2{mso-level-number-format:decimal}</style>'
        );
        expect(format().lineBreak).toBe('strict');
        expect(format('Child').lineBreak).toBe('normal');
        expect(policy('Child')).toBe('normal');
    });
    it('get, state, bulk, omitted attributes and font edits preserve scalar intent', () => {
        run('<p style="line-break:strict">あああぁああ</p>');
        select();
        expect((getFormatState(editor) as LineBreak).lineBreak).toBe('strict');
        expect(
            (getSegmentTextFormat({
                segmentType: 'Text',
                text: 'x',
                format: format(),
            }) as LineBreak).lineBreak
        ).toBe('strict');
        applySegmentFormat(editor, { lineBreak: 'normal' } as ContentModelSegmentFormat &
            LineBreak);
        setFontSize(editor, '18pt');
        expect(format().lineBreak).toBe('normal');
        applySegmentFormat(editor, { italic: true });
        expect(policy()).toBe('normal');
    });
    it('partial clear samples fresh destination, preserves unselected strict and undo/redo', () => {
        run('<p style="line-break:strict">あああぁああ</p>');
        select(0, 2);
        clearFormat(editor);
        let runs = texts(editor.getContentModelCopy('clean')).filter(t => /あ/.test(t.text));
        expect((runs[0].format as LineBreak).lineBreak).toBe('after-white-space');
        expect((runs[1].format as LineBreak).lineBreak).toBe('strict');
        expect(getComputedStyle(node('ああ').parentElement!).lineBreak).toBe('after-white-space');
        undo(editor);
        expect(format().lineBreak).toBe('strict');
        redo(editor);
        expect(
            (texts(editor.getContentModelCopy('clean')).find(t => t.text == 'ああ')!
                .format as LineBreak).lineBreak
        ).toBe('after-white-space');
        const html = exported();
        root.textContent = '';
        run(html, false);
        expect(
            (texts(editor.getContentModelCopy('clean')).find(t => t.text == 'ああ')!
                .format as LineBreak).lineBreak
        ).toBe('after-white-space');
    });
    it('does not cache ambient defaults across reset operations', () => {
        run('<p style="line-break:strict">あああぁああ</p>');
        select();
        clearFormat(editor);
        expect(format().lineBreak).toBe('after-white-space');
        root.style.setProperty('line-break', 'loose');
        select();
        clearFormat(editor);
        expect(format().lineBreak).toBe('loose');
    });
    for (const flags of [[], ['WordLikeStyles'], ['ShadowDom'], ['feature1', 'feature2']]) {
        it('honors canonical denial for both encodings and BODY: ' + flags.join(), () => {
            configure({ 'line-break': false }, {}, { experimentalFeatures: flags });
            run('<p style="-webkit-line-break:strict">あああぁああ</p>', true, 'line-break:strict');
            expect(format().lineBreak).toBeUndefined();
            expect(policy()).toBe('after-white-space');
        });
    }
    it('honors source attribute denial without vendor bypass', () => {
        configure({}, { style: (_, tag) => (tag == 'body' ? null : _) });
        run('<p>あああぁああ</p>', true, '-webkit-line-break:strict');
        expect(format().lineBreak).toBeUndefined();
    });
    it('honors generated span denial', () => {
        configure({ 'line-break': (v, tag) => (tag == 'span' ? null : v) });
        run('<p>あああぁああ</p>', true, 'line-break:strict');
        expect(format().lineBreak).toBeUndefined();
        expect(policy()).toBe('after-white-space');
    });
    it('preserves accepted transformations', () => {
        configure({ 'line-break': () => 'loose' });
        run('<p style="line-break:strict">あああぁああ</p>');
        expect(format().lineBreak).toBe('loose');
        expect(policy()).toBe('loose');
    });
    it('does not chain non-idempotent output transforms across hypothetical owners', () => {
        configure({
            'line-break': v => (v == 'strict' ? 'normal' : v == 'normal' ? 'loose' : 'auto'),
        });
        run('<p style="line-break:strict">あああぁああ</p>');
        expect(format().lineBreak).toBe('loose');
        expect(policy()).toBe('loose');
    });
    for (const parser of [
        null,
        (f: LineBreak) => {
            f.lineBreak = 'normal';
        },
    ]) {
        it('keeps canonical parser override authoritative: ' + !!parser, () => {
            const options: EditorOptions & {
                defaultDomToModelOptions: { formatParserOverride: { lineBreak: typeof parser } };
            } = { defaultDomToModelOptions: { formatParserOverride: { lineBreak: parser } } };
            configure({}, {}, options);
            run('<p style="-webkit-line-break:strict">あああぁああ</p>', true, 'line-break:strict');
            expect(format().lineBreak).toBe(parser ? 'normal' : undefined);
        });
    }
    it('canonical output override replaces the alias applier', () => {
        const model = editor.getContentModelCopy('clean');
        run('<p style="-webkit-line-break:strict">あああぁああ</p>');
        const output = document.createElement('div');
        const options = {
            formatApplierOverride: {
                lineBreak: (f: LineBreak, e: HTMLElement) => {
                    e.style.setProperty('line-break', 'normal');
                },
            },
        };
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean')),
            createModelToDomContext(undefined, options)
        );
        expect(output.innerHTML).toContain('line-break: normal');
        expect((model.format as LineBreak)?.lineBreak).toBeUndefined();
    });
    it('does not report clear success through a null canonical output applier', () => {
        const options: EditorOptions & {
            defaultModelToDomOptions: { formatApplierOverride: { lineBreak: null } };
        } = { defaultModelToDomOptions: { formatApplierOverride: { lineBreak: null } } };
        configure({}, {}, options);
        run('<p style="line-break:strict">あああぁああ</p>');
        select();
        const html = root.innerHTML;
        clearFormat(editor);
        expect(root.innerHTML).toBe(html);
    });
    it('refuses an unknown nested logical-root reset baseline', () => {
        run(
            '<div style="line-break:strict;border:1px solid black"><p>あああぁああ</p><p>Sibling</p></div>'
        );
        const nested = node().parentElement!.closest('div') as HTMLDivElement;
        expect(nested).not.toBe(root);
        editor.setLogicalRoot(nested);
        select(0, 2);
        const html = root.innerHTML;
        clearFormat(editor);
        expect(root.innerHTML).toBe(html);
    });
    it('can paint absence as a typed destination reset, not an omitted bulk field', () => {
        run('<p style="line-break:strict">あああぁああ</p>');
        select(0, 2);
        applySegmentFormat(editor, {}, { resetLineBreak: true });
        const runs = texts(editor.getContentModelCopy('clean')).filter(t => /あ/.test(t.text));
        expect((runs[0].format as LineBreak).lineBreak).toBe('after-white-space');
        expect((runs[1].format as LineBreak).lineBreak).toBe('strict');
    });
    it('retains explicit policy through pending plain-text insertion', () => {
        run('<p style="line-break:strict">あああぁああ</p>');
        select(2, 2);
        applySegmentFormat(editor, { lineBreak: 'normal' } as ContentModelSegmentFormat &
            LineBreak);
        paste(editor, { ...wordLineBreakClipboard, types: ['text/plain'], rawHtml: '', text: 'X' });
        expect(format('X').lineBreak).toBe('normal');
        expect(root.textContent).toContain('ああXあぁああ');
    });
    for (const absentFirst of [true, false]) {
        it('distinguishes mixed from uniformly absent source, absent first ' + absentFirst, () => {
            run(
                '<p><span' +
                    (absentFirst ? '' : ' style="line-break:strict"') +
                    '>First</span>' +
                    '<span' +
                    (absentFirst ? ' style="line-break:strict"' : '') +
                    '>Second</span></p>'
            );
            const range = document.createRange();
            range.setStart(node('First'), 0);
            range.setEnd(node('Second'), 6);
            editor.setDOMSelection({ type: 'range', range, isReverted: false });
            expect(
                (getFormatState(editor) as { isLineBreakMixed?: boolean }).isLineBreakMixed
            ).toBe(true);
        });
    }
    it('applies alias and canonical policies together on a General owner', () => {
        configure({ 'line-break': false });
        run('<p><abbr style="-webkit-line-break:strict">あああぁああ</abbr></p>');
        expect(format().lineBreak).toBeUndefined();
        expect(policy()).toBe('after-white-space');
    });
    it('does not turn a rebuilt source sibling into an inheritor of marker strict', () => {
        run(
            '<p style="mso-list:l0 level1 lfo1;line-break:strict"><span style="mso-list:Ignore;line-break:strict">1. </span>First</p>' +
                '<p style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore;line-break:strict">1. </span>あああぁああ</p>',
            true,
            '',
            '<style>@list l0:level1{mso-level-number-format:decimal}@list l0:level2{mso-level-number-format:decimal}</style>'
        );
        expect(policy()).toBe('after-white-space');
        expect(format('First').lineBreak).toBe('strict');
        const html = exported();
        root.textContent = '';
        run(html, false);
        expect(policy()).toBe('after-white-space');
    });
    it('refuses a reset with unresolved adopted owner rules', () => {
        run('<p style="line-break:strict">あああぁああ</p>');
        const adoptedDocument = document as Document & { adoptedStyleSheets: CSSStyleSheet[] };
        const previous = [...adoptedDocument.adoptedStyleSheets];
        const sheet = new CSSStyleSheet() as CSSStyleSheet & { replaceSync: (css: string) => void };
        sheet.replaceSync('#line-break-probe span { line-break: strict }');
        adoptedDocument.adoptedStyleSheets = [...previous, sheet];
        try {
            select(0, 2);
            const html = root.innerHTML;
            expect(clearFormat(editor)).toBe(false);
            expect(root.innerHTML).toBe(html);
        } finally {
            adoptedDocument.adoptedStyleSheets = previous;
        }
    });
    it('uses an explicit generated-owner provider in a nested logical root', () => {
        configure({}, {}, { lineBreakDefault: () => 'after-white-space' });
        run(
            '<div style="line-break:strict;border:1px solid black"><p>あああぁああ</p><p>Sibling</p></div>'
        );
        const nested = node().parentElement!.closest('div') as HTMLDivElement;
        editor.setLogicalRoot(nested);
        select(0, 2);
        expect(clearFormat(editor)).toBe(true);
        expect(policy('ああ')).toBe('after-white-space');
        expect(format('Sibling').lineBreak).toBe('strict');
    });
});
