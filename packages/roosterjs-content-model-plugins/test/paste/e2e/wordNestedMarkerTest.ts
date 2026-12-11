import { createDomToModelContext, domToContentModel } from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { paste } from 'roosterjs-content-model-core';
import { processPastedContentFromWordDesktop } from '../../../lib/paste/WordDesktop/processPastedContentFromWordDesktop';
import { wordNestedMarkerClipboard } from './htmlTemplates/wordNestedMarkerClipboard';
import type { DomToModelOption, IEditor } from 'roosterjs-content-model-types';

describe('Word nested marker extraction', () => {
    const id = 'word-nested-marker';
    let editor: IEditor;
    let root: HTMLElement;

    beforeEach(() => {
        editor = initEditor(id);
        root = document.getElementById(id)!;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function model(html = wordNestedMarkerClipboard.rawHtml!) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const options: DomToModelOption = {};
        processPastedContentFromWordDesktop(options, html);
        return domToContentModel(doc.body, createDomToModelContext(undefined, options));
    }

    function wordHtml(body: string, definitions = '') {
        return `<html><head><meta name="ProgId" content="Word.Document"><style>${definitions}</style></head><body>${body}</body></html>`;
    }

    it('captures every outer and inner marker format before rendering, without body or spacer formats', () => {
        const items = model().blocks.filter(
            block => block.blockType == 'BlockGroup' && block.blockGroupType == 'ListItem'
        );
        expect(items.length).toBe(6);
        items.forEach((item, index) => {
            if (item.blockType == 'BlockGroup' && item.blockGroupType == 'ListItem') {
                expect(item.formatHolder.format.fontWeight).toBe(index == 4 ? 'normal' : 'bold');
                expect(item.formatHolder.format.italic).toBe(index != 4);
                expect(item.formatHolder.format.fontSize).not.toBe('7pt');
                expect(item.formatHolder.format.textColor).not.toBe('red');
                expect(item.formatHolder.format.textColor).not.toBe('blue');
                const paragraph = item.blocks[0];
                expect(paragraph.blockType).toBe('Paragraph');
                if (paragraph.blockType == 'Paragraph') {
                    expect(
                        paragraph.segments.map(segment => segment.format.fontWeight || 'normal')
                    ).toEqual([index == 5 ? '500' : 'normal']);
                    expect(paragraph.segments[0].format.italic).not.toBeTrue();
                }
            }
        });
    });

    it('renders nested markers independently from ordinary bodies and honors inner normal overrides', () => {
        paste(editor, { ...wordNestedMarkerClipboard });
        const items = root.querySelectorAll('li');
        expect(items.length).toBe(6);
        items.forEach((item, index) => {
            expect(getComputedStyle(item, '::marker').fontWeight).toBe(index == 4 ? '400' : '700');
            expect(getComputedStyle(item, '::marker').fontStyle).toBe(
                index == 4 ? 'normal' : 'italic'
            );
            const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
            const node = walker.nextNode()!;
            expect(getComputedStyle(node.parentElement!).fontWeight).toBe(
                index == 5 ? '500' : '400'
            );
            expect(getComputedStyle(node.parentElement!).fontStyle).toBe('normal');
        });
    });

    it('uses only the Ignore marker text for missing-definition fallback and heading numbering', () => {
        paste(editor, {
            ...wordNestedMarkerClipboard,
            rawHtml: wordHtml(
                '<p style="mso-list:l8 level1 lfo1"><b><i><span style="mso-list:Ignore">7. </span></i></b>Decimal fallback</p>' +
                    '<p style="mso-list:l9 level1 lfo2"><span><b><i><span style="mso-list:Ignore">IV. </span></i></b>Preserved body</span></p>' +
                    '<h2 style="mso-list:l0 level1 lfo3"><span><b><i><span style="mso-list:Ignore">2.3. </span></i></b>Heading body</span></h2>',
                '@list l0:level1 {mso-level-number-format:decimal;mso-level-text:"%1.%2.";}'
            ),
        });
        expect(root.querySelector('ol')!.start).toBe(7);
        expect(root.textContent).toContain('IV. Preserved body');
        expect(root.querySelectorAll('li').length).toBe(2);
        expect(root.querySelectorAll('li')[1].style.listStyleType).toBe('"2.3. "');
    });

    it('does not select a later Ignore span after body text, including inside the first wrapper', () => {
        const result = model(
            wordHtml(
                '<p style="mso-list:l0 level1 lfo1">Body first<b><i><span style="mso-list:Ignore">9.</span></i></b></p>' +
                    '<p style="mso-list:l0 level1 lfo1"><span>Body first<b><i><span style="mso-list:Ignore">9.</span></i></b></span></p>',
                '@list l0:level1 {mso-level-number-format:decimal;}'
            )
        );
        expect(result.blocks.length).toBe(2);
        result.blocks.forEach(item => {
            expect(item.blockType).toBe('BlockGroup');
            if (item.blockType == 'BlockGroup' && item.blockGroupType == 'ListItem') {
                expect(item.formatHolder.format.fontWeight).not.toBe('bold');
                expect(item.formatHolder.format.italic).not.toBeTrue();
            }
        });
    });

    it('inherits paragraph formatting but lets the marker path override it', () => {
        const result = model(
            wordHtml(
                '<p style="mso-list:l0 level1 lfo1;font-weight:500;font-style:italic;color:green"><!--marker--><span><b><span style="mso-list:Ignore"><i style="font-style:normal">1.</i><span style="color:red">&nbsp;</span></span></b></span>Inherited body</p>',
                '@list l0:level1 {mso-level-number-format:decimal;}'
            )
        );
        const item = result.blocks[0];
        expect(item.blockType).toBe('BlockGroup');
        if (item.blockType == 'BlockGroup' && item.blockGroupType == 'ListItem') {
            expect(item.formatHolder.format).toEqual(
                jasmine.objectContaining({ fontWeight: 'bold', italic: false, textColor: 'green' })
            );
            const paragraph = item.blocks[0];
            if (paragraph.blockType == 'Paragraph') {
                expect(paragraph.segments[0].format).toEqual(
                    jasmine.objectContaining({ fontWeight: '500', italic: true })
                );
            }
        }
    });

    it('leaves ordinary non-Word nested formatting and native list inheritance unchanged', () => {
        paste(editor, {
            ...wordNestedMarkerClipboard,
            rawHtml: '<ol style="font-weight:500"><li><b><i>Ordinary nested body</i></b></li></ol>',
        });
        expect(root.querySelectorAll('li').length).toBe(1);
        expect(getComputedStyle(root.querySelector('li')!, '::marker').fontWeight).toBe('500');
        expect(getComputedStyle(root.querySelector('i')!).fontWeight).toBe('700');
        expect(getComputedStyle(root.querySelector('i')!).fontStyle).toBe('italic');
    });
});
