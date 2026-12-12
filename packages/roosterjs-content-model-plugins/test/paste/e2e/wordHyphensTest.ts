import { applySegmentFormat, clearFormat, getFormatState } from 'roosterjs-content-model-api';
import { Editor, paste, undo, redo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    getSegmentTextFormat,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordHyphensClipboard } from './htmlTemplates/wordHyphensClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelSegmentFormat,
    ContentModelText,
    EditorOptions,
    IEditor,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

// Structural types allow these identical regressions to run on exact063.
interface Hyphens {
    hyphens?: 'none' | 'manual' | 'auto';
}

describe('Supplied hyphenation policy', () => {
    const text = 'abc\u00addef\u00adghi';
    let editor: IEditor;
    let root: HTMLDivElement;
    beforeEach(() => {
        editor = initEditor('hyphens-probe');
        root = document.getElementById('hyphens-probe') as HTMLDivElement;
        root.style.hyphens = 'none';
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });
    function run(body: string, word = true, bodyStyle = '', head = '') {
        paste(editor, {
            ...wordHyphensClipboard,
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
    function format(value = text): ContentModelSegmentFormat & Hyphens {
        return texts(editor.getContentModelCopy('clean')).find(t => t.text.includes(value))!.format;
    }
    function node(value = text): Text {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let current: Node | null;
        while ((current = walker.nextNode())) {
            if (current.textContent?.includes(value)) {
                return current as Text;
            }
        }
        throw new Error('Missing ' + value);
    }
    function select(start = 0, end = text.length, value = text) {
        const range = document.createRange();
        range.setStart(node(value), start);
        range.setEnd(node(value), end);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }
    function policy(value = text) {
        return getComputedStyle(node(value).parentElement!).hyphens;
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
            .forEach(element => element.removeAttribute('data-editing-info'));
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
    it('projects paragraph native none to manual without changing optional hyphens', () => {
        run('<p style="mso-hyphenate:none">' + text + '</p>');
        expect(format().hyphens).toBe('manual');
        expect(policy()).toBe('manual');
        expect(node().data).toBe(text);
    });
    for (const value of ['none', 'manual', 'auto'] as const) {
        it('roundtrips literal ' + value + ' through clone and generic transport', () => {
            run('<p style="hyphens:' + value + ';mso-hyphenate:none">' + text + '</p>');
            expect(format().hyphens).toBe(value);
            expect(policy()).toBe(value);
            const html = exported();
            expect(html).toContain('hyphens: ' + value);
            root.textContent = '';
            run(html, false);
            expect(format().hyphens).toBe(value);
            expect(policy()).toBe(value);
            expect(node().data).toBe(text);
        });
    }
    for (const keyword of ['inherit', 'unset', 'initial']) {
        it('uses actual source ancestry for ' + keyword, () => {
            run(
                '<div style="hyphens:none"><p style="hyphens:' +
                    keyword +
                    ';mso-hyphenate:none">' +
                    text +
                    '</p></div>'
            );
            expect(format().hyphens).toBe(keyword == 'initial' ? 'manual' : 'none');
        });
    }
    it('suppresses fallback for inherited canonical authority', () => {
        run('<p style="mso-hyphenate:none">' + text + '</p>', true, 'hyphens:none');
        expect(format().hyphens).toBe('none');
        expect((editor.getContentModelCopy('clean').format as Hyphens)?.hyphens).toBeUndefined();
    });
    it('keeps canonical explicit absent ancestry authoritative', () => {
        run('<p style="hyphens:inherit;mso-hyphenate:none">' + text + '</p>');
        expect(format().hyphens).toBeUndefined();
        expect(policy()).toBe('none');
    });
    for (const style of ['', 'mso-hyphenate:auto', 'mso-hyphenate:unknown']) {
        it('keeps unqualified native input ambient: ' + style, () => {
            run('<p style="' + style + '">' + text + '</p>');
            expect(format().hyphens).toBeUndefined();
            expect(policy()).toBe('none');
        });
    }
    it('does not project native metadata on nonparagraph owners', () => {
        run(
            '<div style="mso-hyphenate:none"><p><span style="mso-hyphenate:none">' +
                text +
                '</span></p></div>'
        );
        expect(format().hyphens).toBeUndefined();
    });
    it('recovers inlined paragraph native rules', () => {
        run(
            '<p class="native">' + text + '</p>',
            true,
            '',
            '<style>.native{mso-hyphenate:none}</style>'
        );
        expect(format().hyphens).toBe('manual');
    });
    it('keeps canonical class inheritance ahead of paragraph native fallback', () => {
        run(
            '<div class="canonical"><p style="hyphens:unset;mso-hyphenate:none">' +
                text +
                '</p></div>',
            true,
            '',
            '<style>.canonical{hyphens:none}</style>'
        );
        expect(format().hyphens).toBe('none');
    });
    it('does not retransform class policy inherited through explicit inherit', () => {
        configure({
            hyphens: value => (value == 'none' ? 'manual' : value == 'manual' ? 'auto' : value),
        });
        run(
            '<div class="canonical"><p style="hyphens:inherit;mso-hyphenate:none">' +
                text +
                '</p></div>',
            true,
            '',
            '<style>.canonical{hyphens:none}</style>'
        );
        expect(format().hyphens).toBe('auto');
    });
    it('keeps denied canonical class ancestry authoritative', () => {
        configure({}, { style: (value, tag) => (tag == 'div' ? '' : value) });
        run(
            '<div class="canonical"><p style="mso-hyphenate:none">' + text + '</p></div>',
            true,
            '',
            '<style>.canonical{hyphens:none}</style>'
        );
        expect(format().hyphens).toBeUndefined();
    });
    it('keeps original list siblings separate from prior native policy and markers', () => {
        run(
            '<p style="mso-list:l0 level1 lfo1;mso-hyphenate:none"><span style="mso-list:Ignore;hyphens:none">1. </span>First</p>' +
                '<p style="mso-list:l0 level2 lfo1;mso-hyphenate:auto"><span style="mso-list:Ignore;hyphens:manual">1. </span>' +
                text +
                '</p>',
            true,
            '',
            '<style>@list l0:level1{mso-level-number-format:decimal}@list l0:level2{mso-level-number-format:decimal}</style>'
        );
        expect(format('First').hyphens).toBe('manual');
        expect(format().hyphens).toBeUndefined();
        expect(policy()).toBe('none');
        const html = exported();
        root.textContent = '';
        run(html, false);
        expect(policy()).toBe('none');
    });
    it('get/state/bulk/omission preserve supplied scalar intent', () => {
        run('<p style="hyphens:manual">' + text + '</p>');
        select();
        expect((getFormatState(editor) as Hyphens).hyphens).toBe('manual');
        expect(
            (getSegmentTextFormat({ segmentType: 'Text', text, format: format() }) as Hyphens)
                .hyphens
        ).toBe('manual');
        applySegmentFormat(editor, { hyphens: 'none' } as ContentModelSegmentFormat & Hyphens);
        applySegmentFormat(editor, { italic: true });
        expect(format().hyphens).toBe('none');
        expect(policy()).toBe('none');
    });
    for (const absentFirst of [true, false]) {
        it('distinguishes mixed from absent, absent first ' + absentFirst, () => {
            run(
                '<p><span' +
                    (absentFirst ? '' : ' style="hyphens:manual"') +
                    '>First</span><span' +
                    (absentFirst ? ' style="hyphens:manual"' : '') +
                    '>Second</span></p>'
            );
            const range = document.createRange();
            range.setStart(node('First'), 0);
            range.setEnd(node('Second'), 6);
            editor.setDOMSelection({ type: 'range', range, isReverted: false });
            expect((getFormatState(editor) as { isHyphensMixed?: boolean }).isHyphensMixed).toBe(
                true
            );
        });
    }
    for (const [source, destination] of [
        ['manual', 'none'],
        ['none', 'manual'],
    ]) {
        it(
            'partially clears ' +
                source +
                ' to fresh ' +
                destination +
                ' and preserves undo/export',
            () => {
                root.style.hyphens = destination;
                run(
                    '<div style="hyphens:' +
                        source +
                        ';border:1px solid"><p><abbr>' +
                        text +
                        '</abbr></p><p>Sibling</p></div>'
                );
                select(0, 3);
                expect(clearFormat(editor)).toBe(true);
                expect(format('abc').hyphens).toBe(destination);
                expect(format('def').hyphens).toBe(source);
                expect(policy('abc')).toBe(destination);
                expect(policy('def')).toBe(source);
                expect(format('Sibling').hyphens).toBe(source);
                undo(editor);
                expect(format().hyphens).toBe(source);
                redo(editor);
                const html = exported();
                root.textContent = '';
                run(html, false);
                expect(format('abc').hyphens).toBe(destination);
                expect(format('def').hyphens).toBe(source);
                expect(root.textContent).toContain(text);
            }
        );
    }
    it('takes a fresh host snapshot on each clear even with a cached model', () => {
        run('<p style="hyphens:manual">' + text + '</p>');
        select();
        expect(clearFormat(editor)).toBe(true);
        expect(format().hyphens).toBe('none');
        root.style.hyphens = 'auto';
        select();
        expect(clearFormat(editor)).toBe(true);
        expect(format().hyphens).toBe('auto');
    });
    it('preserves pending policy through plain text typing', () => {
        run('<p style="hyphens:manual">' + text + '</p>');
        select(2, 2);
        applySegmentFormat(editor, { hyphens: 'none' } as ContentModelSegmentFormat & Hyphens);
        paste(editor, { ...wordHyphensClipboard, types: ['text/plain'], rawHtml: '', text: 'X' });
        expect(format('X').hyphens).toBe('none');
    });
    for (const property of ['hyphens', 'mso-hyphenate']) {
        it('honors source ' + property + ' denial', () => {
            configure({ [property]: false });
            run('<p style="mso-hyphenate:none">' + text + '</p>');
            expect(format().hyphens).toBeUndefined();
            expect(policy()).toBe('none');
        });
    }
    it('does not recover denied inherited canonical policy through native fallback', () => {
        configure({ hyphens: false });
        run('<div style="hyphens:none"><p style="mso-hyphenate:none">' + text + '</p></div>');
        expect(format().hyphens).toBeUndefined();
        expect(policy()).toBe('none');
    });
    it('honors generated-owner denial', () => {
        configure({ hyphens: (value, tag) => (tag == 'span' ? null : value) });
        run('<p style="mso-hyphenate:none">' + text + '</p>');
        expect(format().hyphens).toBeUndefined();
    });
    it('uses accepted canonical transformations rather than native originals', () => {
        configure({ hyphens: () => 'auto' });
        run('<p style="hyphens:none;mso-hyphenate:none">' + text + '</p>');
        expect(format().hyphens).toBe('auto');
    });
    for (const transformed of ['MANUAL', ' manual ']) {
        it('normalizes accepted transformed CSS spelling: ' + transformed, () => {
            configure({ hyphens: () => transformed });
            run('<p style="mso-hyphenate:none">' + text + '</p>');
            expect(format().hyphens).toBe('manual');
            expect(policy()).toBe('manual');
            expect(node().data).toBe(text);
        });
    }
    it('does not chain non-idempotent output transforms between generated owners', () => {
        configure({
            hyphens: value => (value == 'none' ? 'manual' : value == 'manual' ? 'auto' : 'none'),
        });
        run('<p style="hyphens:none">' + text + '</p>');
        expect(format().hyphens).toBe('auto');
    });
    for (const parser of [
        null,
        (format: Hyphens) => {
            format.hyphens = 'auto';
        },
    ]) {
        it('keeps canonical parser override authoritative: ' + !!parser, () => {
            const options: EditorOptions & {
                defaultDomToModelOptions: { formatParserOverride: { hyphens: typeof parser } };
            } = { defaultDomToModelOptions: { formatParserOverride: { hyphens: parser } } };
            configure({}, {}, options);
            run('<p style="mso-hyphenate:none">' + text + '</p>');
            expect(format().hyphens).toBe(parser ? 'auto' : undefined);
        });
    }
    it('rejects unknown nested-owner reset before changing content', () => {
        run('<div style="hyphens:manual;border:1px solid"><p>' + text + '</p><p>Sibling</p></div>');
        editor.setLogicalRoot(node().parentElement!.closest('div') as HTMLDivElement);
        select(0, 3);
        const html = root.innerHTML;
        expect(clearFormat(editor)).toBe(false);
        expect(root.innerHTML).toBe(html);
    });
    it('does not retransform inherited canonical policy through General or table owners', () => {
        configure({
            hyphens: value => (value == 'none' ? 'manual' : value == 'manual' ? 'auto' : 'none'),
        });
        run(
            '<table style="hyphens:none"><tr><td><p><abbr>' + text + '</abbr></p></td></tr></table>'
        );
        expect(format().hyphens).toBe('auto');
        expect(policy()).toBe('auto');
    });
    it('honors source whole-style denial without native recovery', () => {
        configure({}, { style: (value, tag) => (tag == 'p' ? null : value) });
        run('<p style="mso-hyphenate:none">' + text + '</p>');
        expect(format().hyphens).toBeUndefined();
    });
    it('honors transformed native metadata instead of the original none', () => {
        configure({ 'mso-hyphenate': () => 'auto' });
        run('<p style="mso-hyphenate:none">' + text + '</p>');
        expect(format().hyphens).toBeUndefined();
    });
    it('does not treat a native policy as standard CSS auto', () => {
        run('<p style="mso-hyphenate:auto">' + text + '</p>');
        select();
        expect((getFormatState(editor) as Hyphens).hyphens).toBeUndefined();
        expect(exported()).not.toContain('hyphens:');
    });
    it('does not resurrect owned inline General styles on a cache-free clone', () => {
        run('<p><abbr title="retained" style="hyphens:manual;color:red">' + text + '</abbr></p>');
        select(0, 3);
        applySegmentFormat(editor, { hyphens: 'none' });
        const html = exported();
        expect(html).toContain('title="retained"');
        root.textContent = '';
        run(html, false);
        expect(policy('abc')).toBe('none');
        expect(policy('def')).toBe('manual');
    });
    it('keeps undefined bulk input as omission and expands a selected word', () => {
        run('<p style="hyphens:manual">Word rest</p>');
        select(2, 2, 'Word');
        applySegmentFormat(editor, { hyphens: 'none' });
        expect(format('Word').hyphens).toBe('none');
        expect(format('rest').hyphens).toBe('manual');
        select(0, 4, 'Word');
        applySegmentFormat(editor, { hyphens: undefined, italic: true });
        expect(format('Word').hyphens).toBe('none');
    });
    it('resets uniformly absent painter source at application time rather than capture time', () => {
        run('<p>Ambient</p><p style="hyphens:manual">' + text + '</p>');
        select(0, 7, 'Ambient');
        const state = getFormatState(editor);
        expect(state.hyphens).toBeUndefined();
        expect(state.isHyphensMixed).toBeUndefined();
        root.style.hyphens = 'auto';
        select(0, 3);
        expect(applySegmentFormat(editor, {}, { resetHyphens: true })).toBe(true);
        expect(format('abc').hyphens).toBe('auto');
        expect(format('def').hyphens).toBe('manual');
    });
    for (const applier of [
        null,
        (_format: Hyphens, element: HTMLElement) => {
            element.style.hyphens = 'manual';
        },
    ]) {
        it('refuses reset under authoritative output override ' + !!applier, () => {
            configure(
                {},
                {},
                { defaultModelToDomOptions: { formatApplierOverride: { hyphens: applier } } }
            );
            run('<p style="hyphens:manual">' + text + '</p>');
            select(0, 3);
            const html = root.innerHTML;
            expect(clearFormat(editor)).toBe(false);
            expect(applySegmentFormat(editor, { italic: true }, { resetHyphens: true })).toBe(
                false
            );
            expect(root.innerHTML).toBe(html);
        });
    }
    it('uses explicit consumer owner evidence and refuses unavailable evidence atomically', () => {
        let value: Hyphens['hyphens'] = 'none';
        configure({}, {}, { hyphensDefault: () => value });
        run('<div style="hyphens:manual;border:1px solid"><p>' + text + '</p><p>Sibling</p></div>');
        editor.setLogicalRoot(node().parentElement!.closest('div') as HTMLDivElement);
        select(0, 3);
        expect(clearFormat(editor)).toBe(true);
        expect(policy('abc')).toBe('none');
        expect(policy('def')).toBe('manual');
        value = undefined;
        select(0, 3, 'def');
        const html = root.innerHTML;
        expect(applySegmentFormat(editor, { italic: true }, { resetHyphens: true })).toBe(false);
        expect(root.innerHTML).toBe(html);
    });
    it('revalidates owner scope after the provider callback', () => {
        configure(
            {},
            {},
            {
                hyphensDefault: () => {
                    editor.setLogicalRoot(node().parentElement!.closest('div') as HTMLDivElement);
                    return 'none';
                },
            }
        );
        run('<div style="hyphens:manual;border:1px solid"><p>' + text + '</p><p>Sibling</p></div>');
        select(0, 3);
        const content = root.textContent;
        expect(clearFormat(editor)).toBe(false);
        expect(root.textContent).toBe(content);
        expect(policy()).toBe('manual');
        expect(format().hyphens).toBe('manual');
    });
    it('refuses unresolved owner stylesheet rules without a default guess', () => {
        run('<p style="hyphens:manual">' + text + '</p>');
        const style = document.createElement('style');
        style.textContent = '#hyphens-probe span { hyphens:manual }';
        document.head.appendChild(style);
        try {
            select(0, 3);
            const html = root.innerHTML;
            expect(clearFormat(editor)).toBe(false);
            expect(root.innerHTML).toBe(html);
        } finally {
            style.remove();
        }
    });
    it('refuses a disconnected destination', () => {
        run('<p style="hyphens:manual">' + text + '</p>');
        root.remove();
        expect(editor.getHyphensReset?.()).toBeUndefined();
    });
    it('recovers generic BODY ancestry outside StartFragment through canonical policy', () => {
        run('<p>' + text + '</p>', false, 'hyphens:manual');
        expect(format().hyphens).toBe('manual');
        expect(policy()).toBe('manual');
    });
    it('does not use selected destination policy as an explicit absent source parent', () => {
        run('<p style="hyphens:manual">Previous</p>');
        select(0, 8, 'Previous');
        run('<p style="hyphens:inherit;mso-hyphenate:none">' + text + '</p>');
        expect(format().hyphens).toBeUndefined();
        expect(policy()).toBe('none');
    });
    it('summarizes mixed policy across selected table cells', () => {
        run(
            '<table><tr><td><p style="hyphens:none">First</p></td></tr><tr><td><p>Second</p></td></tr></table>'
        );
        editor.setDOMSelection({
            type: 'table',
            table: root.querySelector('table')!,
            firstRow: 0,
            lastRow: 1,
            firstColumn: 0,
            lastColumn: 0,
        });
        const state = getFormatState(editor);
        expect(state.hyphens).toBeUndefined();
        expect(state.isHyphensMixed).toBe(true);
    });
});
