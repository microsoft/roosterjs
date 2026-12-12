import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { toggleBold } from 'roosterjs-content-model-api';
import { wordCommentLinksClipboard } from './htmlTemplates/wordCommentLinksClipboard';
import type { IEditor, LinkFormat } from 'roosterjs-content-model-types';

describe('Word comment links', () => {
    const id = 'word-comment-links';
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

    function checkLinks(parent = root) {
        const links = Array.from(parent.querySelectorAll('a'));
        expect(links.map(link => link.textContent)).toEqual([
            'External formatted reference',
            'Relative reference',
            'Protocol-relative reference',
            'Normal external control',
        ]);
        expect(links.map(link => link.getAttribute('href'))).toEqual([
            'https://example.invalid/reference#_msocom_1',
            'reference.html#_msocom_1',
            '//example.invalid/reference#_msocom_1',
            'https://example.invalid/reference#section',
        ]);
    }

    it('preserves document links and nested text formatting', () => {
        paste(editor, { ...wordCommentLinksClipboard });
        checkLinks();
        const link = root.querySelector('a')!;
        const formatted = Array.from(link.querySelectorAll('*')).find(
            element => element.textContent == 'reference'
        )!;
        expect(formatted).toBeDefined();
        if (formatted) {
            expect(getComputedStyle(formatted).fontWeight).toBe('700');
            expect(getComputedStyle(formatted).fontStyle).toBe('italic');
        }
    });

    it('keeps native comment labels, lists and special characters suppressed', () => {
        paste(editor, { ...wordCommentLinksClipboard });
        expect(root.textContent).not.toContain('[AB1]');
        expect(root.textContent).not.toContain('[Comment symbol]');
        expect(root.textContent).not.toContain('Private comment text');
        expect(root.textContent).toContain('Annotated body control');
        expect(root.querySelector('a[href$="#section"]')!.textContent).toBe(
            'Normal external control'
        );
    });

    it('preserves identical non-Word external links', () => {
        paste(editor, {
            ...wordCommentLinksClipboard,
            rawHtml: wordCommentLinksClipboard.rawHtml
                .replace(/<meta[^>]+>/g, '')
                .replace(/<a href="#_msocom_1"[^>]*>.*?<\/a>/, ''),
        });
        checkLinks();
    });

    it('retains unsafe URL filtering without discarding link text', () => {
        paste(editor, {
            ...wordCommentLinksClipboard,
            rawHtml: wordCommentLinksClipboard.rawHtml.replace(
                'https://example.invalid/reference#_msocom_1',
                'javascript:alert(1)#_msocom_1'
            ),
        });
        expect(root.textContent).toContain('External formatted reference');
        expect(root.querySelector('a[href^="javascript:"]')).toBeNull();
    });

    it('retains links through clean model export and repaste', () => {
        paste(editor, { ...wordCommentLinksClipboard });
        const exported = document.createElement('div');
        contentModelToDom(
            document,
            exported,
            editor.getContentModelCopy('clean'),
            createModelToDomContext()
        );
        checkLinks(exported);
        undo(editor);
        paste(editor, { ...wordCommentLinksClipboard, rawHtml: exported.innerHTML });
        checkLinks();
    });

    it('retains links through editing, undo and redo', () => {
        paste(editor, { ...wordCommentLinksClipboard });
        checkLinks();
        const relative = root.querySelector('a[href^="reference.html"]')!;
        if (!relative) {
            return;
        }
        const range = document.createRange();
        range.selectNodeContents(relative);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        toggleBold(editor);
        checkLinks();
        const boldText = root.querySelector('a[href^="reference.html"] *')!;
        expect(boldText).not.toBeNull();
        if (boldText) {
            expect(getComputedStyle(boldText).fontWeight).toBe('700');
        }
        undo(editor);
        checkLinks();
        redo(editor);
        checkLinks();
        undo(editor);
        undo(editor);
        expect(root.textContent).not.toContain('External formatted reference');
        redo(editor);
        checkLinks();
    });

    ['source', 'destination'].forEach(policy => {
        it('honors configured ' + policy + ' link removal', () => {
            editor.dispose();
            const override = {
                link: (format: LinkFormat) => {
                    delete format.href;
                },
            };
            editor = new Editor(root as HTMLDivElement, {
                defaultDomToModelOptions:
                    policy == 'destination' ? { formatParserOverride: override } : undefined,
                plugins: [
                    new PastePlugin(),
                    {
                        getName: () => 'Link policy',
                        initialize: () => {},
                        dispose: () => {},
                        onPluginEvent: event => {
                            if (policy == 'source' && event.eventType == 'beforePaste') {
                                event.domToModelOption.formatParserOverride.link = override.link;
                            }
                        },
                    },
                ],
            });
            paste(editor, { ...wordCommentLinksClipboard });
            expect(root.textContent).toContain('External formatted reference');
            expect(root.querySelector('a[href]')).toBeNull();
            expect(root.textContent).not.toContain('[AB1]');
        });
    });
});
