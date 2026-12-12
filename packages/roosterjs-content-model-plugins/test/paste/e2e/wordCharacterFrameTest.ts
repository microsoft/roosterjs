import { applySegmentFormat, clearFormat, getFormatState } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    createTextFrame,
    getSegmentTextFormat,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordCharacterFrameClipboard } from './htmlTemplates/wordCharacterFrameClipboard';
import type { IEditor, ValueSanitizer } from 'roosterjs-content-model-types';

describe('Word native character frame', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-character-frame');
        root = document.getElementById('word-character-frame') as HTMLDivElement;
        root.style.width = '2000px';
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string) {
        paste(editor, {
            ...wordCharacterFrameClipboard,
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document"></head><body>' +
                '<!--StartFragment--><p style="font:32px Calibri;margin:0">' +
                html +
                '</p><p>End guard</p><!--EndFragment--></body></html>',
        });
    }

    function frames(container: HTMLElement = root): HTMLElement[] {
        return Array.from(container.querySelectorAll<HTMLElement>('*')).filter(
            element => getComputedStyle(element).borderTopStyle == 'solid'
        );
    }

    function select(text: string) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            const start = node.textContent!.indexOf(text);
            if (start >= 0) {
                const range = document.createRange();
                range.setStart(node, start);
                range.setEnd(node, start + text.length);
                editor.setDOMSelection({ type: 'range', range, isReverted: false });
                editor.triggerEvent('mouseUp', { rawEvent: new MouseEvent('mouseup') });
                return;
            }
        }
        throw new Error('Missing selection text: ' + text);
    }

    function configure(
        styles: Record<string, ValueSanitizer>,
        attributes: Record<string, ValueSanitizer> = {}
    ) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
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

    it('keeps one native frame across plain and bold runs with source geometry', () => {
        paste(editor, wordCharacterFrameClipboard);
        const boxes = frames();
        expect(boxes.length).toBe(2);
        expect(boxes[0]?.tagName).toBe('SPAN');
        expect(boxes[0]?.textContent).toBe('Native box bold');
        expect(boxes[0]?.querySelector('b')).not.toBeNull();
        expect(boxes[0]?.getBoundingClientRect().width).toBeCloseTo(214.375, 1);
        expect(boxes[0]?.getBoundingClientRect().height).toBe(49);
        if (boxes[0]) {
            expect(getComputedStyle(boxes[0]).paddingTop).toBe('4px');
            expect(getComputedStyle(boxes[0]).borderTopColor).toBe('rgb(23, 41, 74)');
        }
        const paragraphs = root.querySelectorAll('p');
        expect(
            paragraphs[2].getBoundingClientRect().top - paragraphs[1].getBoundingClientRect().top
        ).toBe(39);
    });

    it('does not coalesce adjacent independent identical frames', () => {
        run(
            '<span style="border:1px solid navy;padding:4px">First</span><span style="border:1px solid navy;padding:4px">Second</span>'
        );
        expect(frames().map(e => e.textContent)).toEqual(['First', 'Second']);
        select('First');
        applySegmentFormat(editor, { italic: true });
        expect(frames().map(e => e.textContent)).toEqual(['First', 'Second']);
    });

    it('retains nested ownership and does not let child none cancel its enclosing border', () => {
        run(
            '<span style="border:1px solid navy;padding:4px">Outer <b>Bold</b><span style="border:none;padding:0">None</span><span style="border:1px solid red;padding:2px">Inner</span></span>'
        );
        expect(frames().map(e => e.textContent)).toEqual(['Outer BoldNoneInner', 'Inner']);
        expect(frames()[1]?.parentElement?.closest('[style*="border"]')).toBe(frames()[0]);
    });

    it('preserves a frame through mixed fonts highlight underline link ruby bidi and offset', () => {
        run(
            '<span style="border:1px solid navy;padding:4px">Outer <span style="font:20px Arial;background:yellow;text-decoration:underline">Mixed</span> <a href="https://example.com/">Link</a> <ruby>基<rt>ki</rt></ruby> <span dir="rtl">אב <b>גד</b></span> <span style="position:relative;top:-2pt">Raised</span></span>'
        );
        expect(frames().length).toBe(1);
        expect(frames()[0]?.querySelector('ruby')).not.toBeNull();
        expect(frames()[0]?.querySelector('a')?.getAttribute('href')).toBe('https://example.com/');
        expect(frames()[0]?.textContent).toContain('Mixed');
    });

    it('clones exports and freshly generically repastes scopes', () => {
        paste(editor, wordCharacterFrameClipboard);
        const exported = document.createElement('div');
        contentModelToDom(
            document,
            exported,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        configure({});
        paste(editor, { ...wordCharacterFrameClipboard, rawHtml: exported.innerHTML });
        expect(frames().map(e => e.textContent)).toEqual([
            'Native box bold',
            'Stylesheet box bold',
        ]);
    });

    it('supports undo redo and formatting a strict subset without splitting the frame', () => {
        run('<span style="border:1px solid navy;padding:4px">First Middle Last</span>');
        select('Middle');
        applySegmentFormat(editor, { fontWeight: 'bold' });
        expect(frames().map(e => e.textContent)).toEqual(['First Middle Last']);
        undo(editor);
        expect(frames().length).toBe(1);
        redo(editor);
        expect(frames().length).toBe(1);
    });

    it('paints the selected scope through actual get and apply format state', () => {
        run('<span style="border:1px solid navy;padding:4px">Source</span> Target');
        select('Source');
        const state = getFormatState(editor);
        select('Target');
        applySegmentFormat(editor, state);
        expect(frames().map(e => e.textContent)).toEqual(['Source', 'Target']);
        clearFormat(editor);
        expect(frames().map(e => e.textContent)).toEqual(['Source']);
    });

    it('respects removal of style attributes on frame source', () => {
        configure({}, { style: false });
        run('<span style="border:1px solid navy;padding:4px">Removed</span>');
        expect(frames().length).toBe(0);
    });

    it('honors configured border transforms and target span policy', () => {
        configure({ 'border-top-color': () => 'red' });
        run('<span style="border:1px solid navy;padding:4px">Changed</span>');
        expect(frames().length).toBe(1);
        if (frames()[0]) {
            expect(getComputedStyle(frames()[0]).borderTopColor).toBe('rgb(255, 0, 0)');
        }
    });

    it('does not manufacture frames from explicit none or highlight alone', () => {
        run(
            '<span style="border:none;padding:0">None</span><span style="background:yellow">Highlight</span>'
        );
        expect(frames().length).toBe(0);
        expect(root.textContent).toContain('NoneHighlight');
    });

    it('sets and resets pending frame formatting without dropping other pending attributes', () => {
        editor.focus();
        const frame = createTextFrame({ borderTop: '1px solid navy', paddingTop: '4px' });
        applySegmentFormat(editor, { textFrames: [frame], textColor: 'blue' });
        expect(editor.getPendingFormat()?.textFrames?.[0].format.borderTop).toBe('1px solid navy');
        applySegmentFormat(editor, { textFrames: [] });
        expect(editor.getPendingFormat()?.textFrames).toEqual([]);
        expect(editor.getPendingFormat()?.textColor).toBe('blue');
    });

    it('retrieves shared scopes and preserves them when applying omitted frame fields', () => {
        run('<span style="border:1px solid navy;padding:4px">First <b>Middle</b> Last</span>');
        const paragraph = editor.getContentModelCopy('clean').blocks[0];
        if (paragraph.blockType != 'Paragraph') {
            throw new Error('Expected paragraph');
        }
        const segments = paragraph.segments.filter(segment => segment.segmentType == 'Text');
        const first = getSegmentTextFormat(segments[0], true);
        const middle = getSegmentTextFormat(segments[1], true);
        expect(first.textFrames?.length).toBe(1);
        expect(first.textFrames?.[0].id).toBe(middle.textFrames?.[0].id);
        select('Middle');
        applySegmentFormat(editor, { textColor: 'red' });
        expect(frames().map(e => e.textContent)).toEqual(['First Middle Last']);
    });

    it('does not join a newly painted scope with its adjacent source scope', () => {
        run('<span style="border:1px solid navy;padding:4px">Source</span>Target');
        select('Source');
        const source = getFormatState(editor);
        select('Target');
        applySegmentFormat(editor, source);
        expect(frames().map(e => e.textContent)).toEqual(['Source', 'Target']);
    });

    it('honors source and target tag style-attribute transformations', () => {
        configure({}, { style: (value, tag) => (tag == 'span' ? '' : value) });
        run('<b style="border:1px solid navy;padding:4px">Source</b>');
        expect(frames().length).toBe(0);
        expect(root.querySelector('b')?.textContent).toBe('Source');
    });

    it('honors configured parser removal without changing unrelated bold formatting', () => {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            defaultDomToModelOptions: { formatParserOverride: { textFrame: null } },
            plugins: [new PastePlugin()],
        });
        run('<span style="border:1px solid navy;padding:4px"><b>Source</b></span>');
        expect(frames().length).toBe(0);
        expect(root.querySelector('b')?.textContent).toBe('Source');
    });

    it('keeps independently specified sides rather than flattening them to one border style', () => {
        run(
            '<span style="border-top:1px solid navy;border-right:2px dotted red;border-bottom:3px double green;border-left:none;padding:1px 2px 3px 4px">Sides</span>'
        );
        expect(frames().length).toBe(1);
        const style = getComputedStyle(frames()[0]);
        expect([
            style.borderTopStyle,
            style.borderRightStyle,
            style.borderBottomStyle,
            style.borderLeftStyle,
        ]).toEqual(['solid', 'dotted', 'double', 'none']);
        expect([
            style.paddingTop,
            style.paddingRight,
            style.paddingBottom,
            style.paddingLeft,
        ]).toEqual(['1px', '2px', '3px', '4px']);
    });

    it('uses the source scope font metrics rather than the first or largest descendant font', () => {
        run(
            '<span style="border:1px solid navy;padding:4px"><span style="font:12px Arial">Small</span><span style="font:48px Arial">Large</span></span>'
        );
        expect(frames().length).toBe(1);
        expect(getComputedStyle(frames()[0]).fontSize).toBe('32px');
        expect(frames()[0].getBoundingClientRect().height).toBe(49);
        select('Small');
        applySegmentFormat(editor, { italic: true });
        expect(frames().length).toBe(1);
        expect(frames()[0].getBoundingClientRect().height).toBe(49);
    });

    it('uses the configured frame applier for the shared scope', () => {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            defaultModelToDomOptions: {
                formatApplierOverride: {
                    textFrame: (format, element) => {
                        if (format.textFrames?.length) {
                            element.style.border = '2px solid red';
                        }
                    },
                },
            },
            plugins: [new PastePlugin()],
        });
        run('<span style="border:1px solid navy;padding:4px">First <b>Middle</b> Last</span>');
        expect(frames().map(e => e.textContent)).toEqual(['First Middle Last']);
        expect(getComputedStyle(frames()[0]).borderTopWidth).toBe('2px');
        expect(getComputedStyle(frames()[0]).borderTopColor).toBe('rgb(255, 0, 0)');
    });

    it('applies declared longhand transforms once rather than sanitizing the same value twice', () => {
        configure({ 'padding-top': value => parseFloat(value) + 1 + 'px' });
        run('<span style="border:1px solid navy;padding-top:4px">Source</span>');
        expect(frames().length).toBe(1);
        expect(getComputedStyle(frames()[0]).paddingTop).toBe('5px');
    });

    it('resets nested frame and descendant font metrics to the paragraph font', () => {
        run(
            '<span style="font-size:48px;border:1px solid navy;padding:4px">Outer<span style="font-size:32px;border:1px solid navy;padding:4px">Inner</span><span style="font-size:32px">Reset</span></span>'
        );
        expect(frames().length).toBe(2);
        expect(getComputedStyle(frames()[0]).fontSize).toBe('48px');
        expect(getComputedStyle(frames()[1]).fontSize).toBe('32px');
        select('Reset');
        const selected = editor.getDOMSelection();
        if (selected?.type != 'range') {
            throw new Error('Missing native selection');
        }
        expect(getComputedStyle(selected.range.startContainer.parentElement!).fontSize).toBe(
            '32px'
        );
        applySegmentFormat(editor, { textColor: 'red' });
        expect(frames().length).toBe(2);
        expect(getComputedStyle(frames()[1]).fontSize).toBe('32px');
    });
});
