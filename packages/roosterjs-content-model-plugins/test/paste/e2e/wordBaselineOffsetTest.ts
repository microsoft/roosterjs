import { applySegmentFormat, clearFormat, getFormatState } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    getSegmentTextFormat,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordBaselineOffsetClipboard } from './htmlTemplates/wordBaselineOffsetClipboard';
import type {
    DomToModelOption,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word native character baseline displacement', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-baseline-offset');
        root = document.getElementById('word-baseline-offset') as HTMLDivElement;
        root.style.width = '2000px';
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, head = '') {
        paste(editor, {
            ...wordBaselineOffsetClipboard,
            rawHtml:
                '<html><head><meta name="ProgId" content="Word.Document">' +
                head +
                '</head><body><!--StartFragment--><p style="margin:0;font:32px Arial;line-height:normal">' +
                html +
                '</p><p>End guard</p><!--EndFragment--></body></html>',
        });
    }

    function node(text: string): Text {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let current: Node | null;
        while ((current = walker.nextNode())) {
            if (current.textContent?.includes(text)) {
                return current as Text;
            }
        }
        throw new Error('Missing pasted text: ' + text);
    }

    function top(text: string) {
        const textNode = node(text);
        const range = document.createRange();
        const offset = textNode.data.indexOf(text);
        range.setStart(textNode, offset);
        range.setEnd(textNode, offset + text.length);
        return range.getBoundingClientRect().top;
    }

    function offsets(texts: string[]) {
        return texts.map(text => Math.round((top(text) - top('AnchorH')) * 100) / 100);
    }

    function select(text: string) {
        const range = document.createRange();
        range.setStart(node(text), node(text).data.indexOf(text));
        range.setEnd(node(text), node(text).data.indexOf(text) + text.length);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        editor.triggerEvent('mouseUp', { rawEvent: new MouseEvent('mouseup') });
    }

    function configure(
        styles: Record<string, ValueSanitizer> = {},
        attributes: Record<string, ValueSanitizer> = {},
        later?: (event: PluginEvent) => void,
        defaultDomToModelOptions?: DomToModelOption
    ) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            defaultDomToModelOptions,
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Baseline policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('keeps signed native paint displacement with unchanged font and line advance', () => {
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH', 'LoweredH', 'ZeroH', 'TailH', 'NextH'])).toEqual([
            -8,
            8,
            0,
            0,
            37,
        ]);
        for (const text of ['AnchorH', 'RaisedH', 'LoweredH', 'ZeroH']) {
            expect(getComputedStyle(node(text).parentElement!).fontSize).toBe('32px');
        }
        expect(root.textContent).toContain('AnchorH RaisedH LoweredH ZeroH TailH');
        expect(root.querySelector('sup,sub')).toBeNull();
    });

    it('composes nested offsets without interpreting zero or static as ancestor resets', () => {
        run(
            'AnchorH <span style="position:relative;top:-6pt">OuterH ' +
                '<span>InheritedH</span> <span style="position:relative;top:0pt">ZeroH</span> ' +
                '<span style="position:static;top:20pt">StaticH</span> ' +
                '<span style="position:relative;top:6pt">CancelH</span></span> SiblingH'
        );
        expect(
            offsets(['OuterH', 'InheritedH', 'ZeroH', 'StaticH', 'CancelH', 'SiblingH'])
        ).toEqual([-8, -8, -8, -8, 0, 0]);
    });

    it('resolves stylesheet offsets and local static precedence', () => {
        run(
            'AnchorH <span class="raise">ClassH</span> ' +
                '<span class="raise" style="position:static">StaticH</span> ' +
                '<span class="raise" style="top:6pt">LocalH</span>',
            '<style>.raise{position:relative;top:-6pt}</style>'
        );
        expect(offsets(['ClassH', 'StaticH', 'LocalH'])).toEqual([-8, 0, 8]);
    });

    it('clones exports and freshly imports editable offsets without Word metadata', () => {
        paste(editor, wordBaselineOffsetClipboard);
        const exported = document.createElement('div');
        contentModelToDom(
            document,
            exported,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        configure();
        paste(editor, { ...wordBaselineOffsetClipboard, rawHtml: exported.innerHTML });
        expect(offsets(['RaisedH', 'LoweredH', 'ZeroH', 'NextH'])).toEqual([-8, 8, 0, 37]);
    });

    it('keeps displacement through undo and redo of normal paste', () => {
        editor.focus();
        paste(editor, wordBaselineOffsetClipboard);
        undo(editor);
        expect(root.textContent).not.toContain('RaisedH');
        redo(editor);
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([-8, 8]);
    });

    it('gets and paints displacement, preserves omitted fields and accepts explicit zero', () => {
        paste(editor, wordBaselineOffsetClipboard);
        const paragraph = editor.getContentModelCopy('clean').blocks[0];
        if (paragraph.blockType != 'Paragraph') {
            throw new Error('Missing source paragraph');
        }
        const source = paragraph.segments.find(
            s => s.segmentType == 'Text' && s.text.includes('RaisedH')
        )!;
        const format = getSegmentTextFormat(source, true);
        expect(format.textOffset).toBe('-8px');
        select('LoweredH');
        applySegmentFormat(editor, format);
        expect(offsets(['LoweredH'])).toEqual([-8]);
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(offsets(['LoweredH'])).toEqual([-8]);
        applySegmentFormat(editor, { textOffset: '0px' });
        expect(offsets(['LoweredH'])).toEqual([0]);
        expect(getComputedStyle(node('LoweredH').parentElement!).color).toBe('rgb(0, 0, 255)');
    });

    it('formats only selected characters and exposes selected offset through format state', () => {
        run('AnchorH Before Mixed After');
        select('Mixed');
        applySegmentFormat(editor, { textOffset: '8px' });
        expect(offsets(['Before', 'Mixed', 'After'])).toEqual([0, 8, 0]);
        expect(getFormatState(editor).textOffset).toBe('8px');
        undo(editor);
        expect(offsets(['Mixed'])).toEqual([0]);
        redo(editor);
        expect(offsets(['Mixed'])).toEqual([8]);
    });

    it('carries pending offsets and resets without dropping unrelated pending format', () => {
        editor.focus();
        applySegmentFormat(editor, { textOffset: '-8px', textColor: 'blue' });
        expect(editor.getPendingFormat()?.textOffset).toBe('-8px');
        applySegmentFormat(editor, { textOffset: '0px' });
        expect(editor.getPendingFormat()?.textOffset).toBe('0px');
        expect(editor.getPendingFormat()?.textColor).toBe('blue');
    });

    it('clears displacement without changing link identity or original characters', () => {
        run(
            'AnchorH <a href="https://example.com/Mixed"><span style="position:relative;top:-6pt">LinkedH</span></a>'
        );
        expect(offsets(['LinkedH'])).toEqual([-8]);
        select('LinkedH');
        clearFormat(editor);
        expect(getComputedStyle(node('LinkedH').parentElement!).top).toBe('auto');
        expect(node('LinkedH').parentElement!.closest('a')!.getAttribute('href')).toBe(
            'https://example.com/Mixed'
        );
    });

    it('preserves decoration and inline direction/revision scope while formatting child text', () => {
        run(
            'AnchorH <ins><bdi><span style="position:relative;top:-6pt;text-decoration:underline">ScopeH</span></bdi></ins>'
        );
        expect(offsets(['ScopeH'])).toEqual([-8]);
        select('ScopeH');
        applySegmentFormat(editor, { textOffset: '8px', textColor: 'blue' });
        expect(offsets(['ScopeH'])).toEqual([8]);
        expect(root.querySelector('ins bdi')).not.toBeNull();
        expect(root.querySelector('u')).not.toBeNull();
    });

    it('keeps inherited displacement editable inside structural scopes without double paint', () => {
        run(
            'AnchorH <span style="position:relative;top:-6pt"><ins><bdi>ScopeH ' +
                '<span style="position:relative;top:6pt">CancelH</span></bdi></ins></span> SiblingH'
        );
        expect(offsets(['ScopeH', 'CancelH', 'SiblingH'])).toEqual([-8, 0, 0]);
        select('ScopeH');
        applySegmentFormat(editor, { textOffset: '0px' });
        expect(offsets(['ScopeH', 'CancelH', 'SiblingH'])).toEqual([0, 0, 0]);
        expect(root.querySelector('ins bdi')).not.toBeNull();
    });

    it('keeps ruby structure and base displacement through clean model export', () => {
        run(
            'AnchorH <ruby><span style="position:relative;top:-6pt">BaseH</span><rt>AnnotationH</rt></ruby>'
        );
        const exported = document.createElement('div');
        contentModelToDom(
            document,
            exported,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(exported.querySelector('ruby > rt')?.textContent).toBe('AnnotationH');
        expect(node('BaseH').parentElement!.style.top).toBe('-8px');
        select('BaseH');
        applySegmentFormat(editor, { textOffset: '0px' });
        expect(node('BaseH').parentElement!.style.top).toBe('0px');
        expect(root.querySelector('ruby > rt')?.textContent).toBe('AnnotationH');
    });

    it('keeps list body font and numbering when painting displaced list text', () => {
        paste(editor, {
            ...wordBaselineOffsetClipboard,
            rawHtml:
                '<ol start="3" style="font-family:Georgia"><li><span style="font-family:Arial;position:relative;top:-6pt">ListH</span></li></ol><p>End guard</p>',
        });
        select('ListH');
        applySegmentFormat(editor, { textOffset: '8px' });
        expect(root.querySelector('ol')!.start).toBe(3);
        expect(getComputedStyle(node('ListH').parentElement!).fontFamily).toBe('Arial');
        expect(node('ListH').parentElement!.style.top).toBe('8px');
    });

    it('honors source rejection of either positioning property and the style attribute', () => {
        for (const property of ['top', 'position']) {
            configure({ [property]: false });
            paste(editor, wordBaselineOffsetClipboard);
            expect(offsets(['RaisedH', 'LoweredH'])).toEqual([0, 0]);
        }
        configure({}, { style: (value, tag) => (tag == 'span' ? null : value) });
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([0, 0]);
    });

    it('honors live source transforms rather than Office metadata', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers.top = () => '3pt';
            }
        });
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([4, 4]);
    });

    it('honors emitted span policy for a non-span source', () => {
        configure({ top: (value, tag) => (tag == 'span' ? '0px' : value) });
        run('AnchorH <b style="position:relative;top:-6pt">BoldH</b>');
        expect(offsets(['BoldH'])).toEqual([0]);
    });

    it('honors disabled and custom parsers', () => {
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.textOffset = null;
            }
        });
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH'])).toEqual([0]);
        configure({}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.textOffset = (format, element) => {
                    if (element.style.position == 'relative') {
                        format.textOffset = '4px';
                    }
                };
            }
        });
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([4, 4]);
    });

    it('honors the editor parser override as well as a per-paste override', () => {
        configure({}, {}, undefined, { formatParserOverride: { textOffset: null } });
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([0, 0]);
        configure({}, {}, undefined, {
            formatParserOverride: {
                textOffset: (format, element) => {
                    if (element.style.position == 'relative') {
                        format.textOffset = '4px';
                    }
                },
            },
        });
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([4, 4]);
    });

    it('preserves displacement in merge paste and omits it from plain text paste', () => {
        paste(editor, wordBaselineOffsetClipboard, 'mergeFormat');
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([-8, 8]);
        undo(editor);
        paste(editor, wordBaselineOffsetClipboard, 'asPlainText');
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([0, 0]);
    });

    it('rejects malformed replacement CSS and applies style-attribute transformations', () => {
        configure({ top: () => '-6pt;color:red' });
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH'])).toEqual([0]);
        expect(getComputedStyle(node('RaisedH').parentElement!).color).not.toBe('rgb(255, 0, 0)');
        configure({}, { style: value => value.replace(/top:-6pt/, 'top:3pt') });
        paste(editor, wordBaselineOffsetClipboard);
        expect(offsets(['RaisedH', 'LoweredH'])).toEqual([4, 8]);
    });

    it('does not infer relative displacement from mso alone or static top', () => {
        run(
            'AnchorH <span style="mso-text-raise:6pt">MetadataH</span> ' +
                '<span style="position:static;top:-6pt">StaticH</span>'
        );
        expect(offsets(['MetadataH', 'StaticH'])).toEqual([0, 0]);
    });

    it('keeps ordinary semantic superscript and subscript independent', () => {
        run('AnchorH <sup>SuperH</sup> <sub>SubH</sub>');
        expect(top('SuperH')).toBeLessThan(top('AnchorH'));
        expect(top('SubH')).toBeGreaterThan(top('AnchorH'));
        expect(root.querySelector('sup')).not.toBeNull();
        expect(root.querySelector('sub')).not.toBeNull();
    });
});
