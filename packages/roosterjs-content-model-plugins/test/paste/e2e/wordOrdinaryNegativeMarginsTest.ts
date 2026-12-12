import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordOrdinaryNegativeMarginsClipboard } from './htmlTemplates/wordOrdinaryNegativeMarginsClipboard';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word ordinary negative paragraph margins', () => {
    const id = 'word-ordinary-negative-margins';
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

    function paragraph(text: string, parent = root) {
        return Array.from(parent.querySelectorAll<HTMLElement>('p,h2')).find(
            element => element.textContent == text
        )!;
    }

    function checkMargins(parent = root) {
        [
            'Negative paragraph',
            'Negative heading',
            'Stylesheet paragraph',
            'No-list paragraph',
        ].forEach(text => expect(paragraph(text, parent).style.marginLeft).toBe('-24pt'));
        expect(paragraph('Fractional paragraph', parent).style.marginLeft).toBe('-0.5pt');
    }

    [
        'Negative paragraph',
        'Negative heading',
        'Stylesheet paragraph',
        'No-list paragraph',
        'Fractional paragraph',
    ].forEach(text => {
        it('matches supplied signed geometry for ' + text, () => {
            root.style.cssText = 'border:3px solid black;padding:11px;width:800px';
            paste(editor, { ...wordOrdinaryNegativeMarginsClipboard });
            const element = paragraph(text);
            const range = document.createRange();
            range.selectNodeContents(element);
            const style = getComputedStyle(root);
            const contentLeft =
                root.getBoundingClientRect().left +
                parseFloat(style.borderLeftWidth) +
                parseFloat(style.paddingLeft);
            expect(range.getBoundingClientRect().left - contentLeft).toBeCloseTo(
                text == 'Fractional paragraph' ? -0.65625 : -32,
                4
            );
            expect(element.style.textIndent).toBe('0px');
        });
    });

    it('preserves signed margins through clean model export and repaste', () => {
        paste(editor, { ...wordOrdinaryNegativeMarginsClipboard });
        checkMargins();
        const exported = document.createElement('div');
        contentModelToDom(
            document,
            exported,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        checkMargins(exported);
        undo(editor);
        paste(editor, { ...wordOrdinaryNegativeMarginsClipboard, rawHtml: exported.innerHTML });
        checkMargins();
    });

    it('restores signed margins after undo and redo', () => {
        paste(editor, { ...wordOrdinaryNegativeMarginsClipboard });
        checkMargins();
        undo(editor);
        expect(root.textContent).not.toContain('Negative paragraph');
        redo(editor);
        checkMargins();
    });

    it('preserves non-Word negative margins', () => {
        paste(editor, {
            ...wordOrdinaryNegativeMarginsClipboard,
            rawHtml: wordOrdinaryNegativeMarginsClipboard.rawHtml.replace(/<meta[^>]+>/g, ''),
        });
        checkMargins();
    });

    it('retains positive and zero controls', () => {
        paste(editor, { ...wordOrdinaryNegativeMarginsClipboard });
        expect(getComputedStyle(paragraph('Positive control')).marginLeft).toBe('32px');
        expect(getComputedStyle(paragraph('Zero control')).marginLeft).toBe('0px');
    });

    it('retains native-list, synthesized-list and container cleanup', () => {
        paste(editor, {
            ...wordOrdinaryNegativeMarginsClipboard,
            rawHtml: `<html><head><meta name="ProgId" content="Word.Document">
<style>@list l0:level1 {mso-level-number-format:decimal;mso-level-text:"%1."}</style>
</head><body><!--StartFragment--><p>Start guard</p>
<ul><li><p style="margin-left:-24pt">Native item</p></li></ul>
<p style="mso-list:l0 level1 lfo1;margin-left:-24pt"><span style="mso-list:Ignore">1. </span>Synthesized item</p>
<div style="margin-left:-24pt"><p>Container control</p></div>
<p>End guard</p><!--EndFragment--></body></html>`,
        });
        expect(root.querySelectorAll('li').length).toBe(2);
        expect(root.textContent).toContain('Native item');
        expect(root.textContent).toContain('Synthesized item');
        expect(
            root.querySelector('p[style*="margin-left: -"],div[style*="margin-left: -"]')
        ).toBeNull();
        const synthesizedItem = Array.from(root.querySelectorAll('li')).find(
            item => item.textContent == 'Synthesized item'
        )!;
        expect(synthesizedItem.style.marginLeft).toBe('-24pt');
    });

    ['source', 'destination'].forEach(policy => {
        [undefined, '12px'].forEach(marginLeft => {
            it(`honors ${policy} margin policy returning ${marginLeft}`, () => {
                editor.dispose();
                const override = {
                    margin: (format: { marginLeft?: string }) => {
                        format.marginLeft = marginLeft;
                    },
                };
                editor = new Editor(root as HTMLDivElement, {
                    defaultDomToModelOptions:
                        policy == 'destination' ? { formatParserOverride: override } : undefined,
                    plugins: [
                        new PastePlugin(),
                        {
                            getName: () => 'Margin policy',
                            initialize: () => {},
                            dispose: () => {},
                            onPluginEvent: event => {
                                if (policy == 'source' && event.eventType == 'beforePaste') {
                                    event.domToModelOption.formatParserOverride.margin =
                                        override.margin;
                                }
                            },
                        },
                    ],
                });
                paste(editor, { ...wordOrdinaryNegativeMarginsClipboard });
                const exported = document.createElement('div');
                contentModelToDom(
                    document,
                    exported,
                    editor.getContentModelCopy('clean'),
                    createModelToDomContext()
                );
                expect(paragraph('Negative paragraph', exported).style.marginLeft).toBe(
                    marginLeft || ''
                );
            });
        });
    });

    ['mergeFormat', 'asPlainText'].forEach((type: 'mergeFormat' | 'asPlainText') => {
        it('retains destination formatting for ' + type, () => {
            root.style.fontFamily = 'Courier New';
            paste(editor, { ...wordOrdinaryNegativeMarginsClipboard }, type);
            expect(root.textContent).toContain('Signed paragraph comparison');
            expect(root.querySelector('[style*="font-family: Arial"]')).toBeNull();
            expect(root.style.fontFamily).toBe('"Courier New"');
        });
    });
});
