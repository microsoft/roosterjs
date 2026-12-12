import { applySegmentFormat, clearFormat } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    deleteSelection,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { keyboardEnter } from '../../../lib/edit/keyboardEnter';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordRevisionClipboard } from './htmlTemplates/wordRevisionClipboard';
import type {
    DomToModelOptionForSanitizing,
    IEditor,
    PluginEvent,
} from 'roosterjs-content-model-types';

describe('Word native revision containers', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-revisions');
        root = document.getElementById('word-revisions') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, word = true) {
        paste(editor, {
            ...wordRevisionClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }</head><body><!--StartFragment--><p>Start guard</p>${html}<p>End guard</p><!--EndFragment--></body></html>`,
        });
    }

    function configure(
        options: Partial<DomToModelOptionForSanitizing> = {},
        later?: (event: PluginEvent) => void
    ) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            defaultDomToModelOptions: {
                processNonVisibleElements: options.processNonVisibleElements,
            },
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: {},
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                    ...options,
                }),
                {
                    getName: () => 'Revision policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('retains the paired native revision containers and supplied metadata', () => {
        paste(editor, wordRevisionClipboard);
        const deletion = root.querySelector('del[cite]')!;
        expect(deletion).not.toBeNull();
        expect(deletion?.getAttribute('cite')).toBe('mailto:editor@example.invalid');
        expect(deletion?.getAttribute('datetime')).toBe('2025-01-02T03:04:00Z');
        expect(root.querySelector('ins[cite]')?.getAttribute('datetime')).toBe(
            '2025-01-03T03:04:00Z'
        );
    });

    it('keeps inline revision children inline under inherited paragraph formatting', () => {
        paste(editor, wordRevisionClipboard);
        expect(root.querySelector('ins div, ins p, del div, del p')).toBeNull();
        const insertion = root.querySelector('ins')!;
        expect(getComputedStyle(insertion).fontSize).toBe('28px');
        expect(getComputedStyle(insertion).fontFamily).toContain('Calibri');
        const paragraph = insertion.closest('p')!;
        const range = document.createRange();
        range.selectNodeContents(insertion);
        const insertionTop = range.getBoundingClientRect().top;
        range.selectNodeContents(paragraph.firstChild!);
        expect(insertionTop).toBe(range.getBoundingClientRect().top);
    });

    it('preserves explicit decoration reset and ordinary strike independently', () => {
        paste(editor, wordRevisionClipboard);
        const reset = root.querySelectorAll('ins')[1];
        expect(getComputedStyle(reset).textDecorationLine).toBe('none');
        expect(reset.querySelector('div,p')).toBeNull();
        expect(root.querySelector('s')!.textContent).toBe('strike control');
        expect(getComputedStyle(root.querySelector('s')!).textDecorationLine).toBe('line-through');
    });

    it('keeps hidden revision data hidden rather than removing or revealing it', () => {
        configure({ processNonVisibleElements: true });
        paste(editor, wordRevisionClipboard);
        const hidden = Array.from(root.querySelectorAll('del')).find(
            element => element.textContent == 'hidden deletion'
        );
        expect(hidden).toBeDefined();
        expect(hidden && getComputedStyle(hidden).display).toBe('none');
        expect(hidden?.getClientRects().length).toBe(0);
        expect(root.textContent).toContain('hidden deletion');
    });

    it('retains revision semantics on clean clone export and fresh generic repaste', () => {
        paste(editor, wordRevisionClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        configure();
        run(exported.innerHTML, false);
        expect(root.querySelector('del[cite]')?.textContent).toBe('deleted');
        expect(root.querySelector('del[cite]')?.getAttribute('datetime')).toBe(
            '2025-01-02T03:04:00Z'
        );
        expect(root.querySelector('ins div,del div')).toBeNull();
    });

    it('routes revisions through configured general policies and rejects unsafe metadata', () => {
        configure({
            attributeSanitizers: { datetime: false, cite: () => 'https://example.invalid/review' },
            styleSanitizers: { color: () => 'green' },
        });
        run(
            '<p><del cite="mailto:a@example.invalid" datetime="2025-01-01" onclick="bad()" style="color:red">Policy</del></p>'
        );
        const revision = root.querySelector('del')!;
        expect(revision?.getAttribute('cite')).toBe('https://example.invalid/review');
        expect(revision?.hasAttribute('datetime')).toBeFalse();
        expect(revision?.hasAttribute('onclick')).toBeFalse();
        expect(revision && getComputedStyle(revision).color).toBe('rgb(0, 128, 0)');
    });

    it('honors disallowed revision tags including already-allowed HTML tags', () => {
        configure({ additionalDisallowedTags: ['ins', 'del'] });
        run('<p>Before <ins>RemovedInsertion</ins><del>RemovedDeletion</del> After</p>');
        expect(root.querySelector('ins,del')).toBeNull();
        expect(root.textContent).not.toContain('RemovedInsertion');
        expect(root.textContent).not.toContain('RemovedDeletion');
    });

    it('preserves nested source formatting and restores surrounding run defaults', () => {
        run(
            '<p style="font:21pt Calibri;line-height:150%;text-align:center"><ins cite="mailto:a@example.invalid"><b>Bold <i style="font-size:12pt;color:red">Nested</i></b></ins> After</p>'
        );
        const revision = root.querySelector('ins')!;
        const nested = revision.querySelector('i')!;
        expect(revision.querySelector('div,p')).toBeNull();
        expect(getComputedStyle(nested).fontSize).toBe('16px');
        expect(getComputedStyle(nested).color).toBe('rgb(255, 0, 0)');
        expect(getComputedStyle(nested).fontWeight).toBe('700');
        expect(revision.closest('p')!.style.textAlign).toBe('center');
        expect(getComputedStyle(revision).fontSize).toBe('28px');
    });

    it('preserves revision metadata through partial selection formatting clear and undo', () => {
        run('<p><del cite="mailto:a@example.invalid" datetime="2025-01-01">DeletedWord</del></p>');
        const revision = root.querySelector('del');
        expect(revision).not.toBeNull();
        if (!revision) {
            return;
        }
        const text = document.createTreeWalker(revision, NodeFilter.SHOW_TEXT).nextNode()!;
        const range = document.createRange();
        range.setStart(text, 0);
        range.setEnd(text, 7);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(root.querySelector('del')!.textContent).toBe('DeletedWord');
        expect(root.querySelector('del')!.getAttribute('cite')).toBe('mailto:a@example.invalid');
        clearFormat(editor);
        expect(root.querySelector('del')!.getAttribute('datetime')).toBe('2025-01-01');
        undo(editor);
        redo(editor);
        expect(root.querySelector('del')!.textContent).toBe('DeletedWord');
    });

    it('keeps generic DEL semantic and S ordinary without Word detection', () => {
        run('<p style="font-size:21pt"><del>GenericDeletion</del> <s>GenericStrike</s></p>', false);
        expect(root.querySelector('del')?.textContent).toBe('GenericDeletion');
        expect(root.querySelector('del div')).toBeNull();
        expect(root.querySelector('s')?.textContent).toBe('GenericStrike');
        expect(root.querySelectorAll('s').length).toBe(1);
    });

    it('uses custom tag and configured general processors rather than raw defaults', () => {
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.processorOverride.del = (group, element, context) => {
                    element.setAttribute('datetime', 'custom-tag');
                    context.elementProcessors['*'](group, element, context);
                };
            }
        });
        run('<p><del cite="mailto:a@example.invalid">CustomDel</del><ins>CustomIns</ins></p>');
        expect(root.querySelector('del')?.getAttribute('datetime')).toBe('custom-tag');
        expect(root.querySelector('del')?.getAttribute('cite')).toBe('mailto:a@example.invalid');
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.processorOverride['*'] = (group, element, context) => {
                    context.elementProcessors.child(group, element, context);
                };
            }
        });
        run('<p><del cite="mailto:a@example.invalid">CustomDel</del><ins>CustomIns</ins></p>');
        expect(root.querySelector('del,ins')).toBeNull();
        expect(root.textContent).toContain('CustomDelCustomIns');
    });

    it('rejects unsafe cite and datetime attributes and unsafe callback results', () => {
        run(
            '<p><del cite="javascript:bad()" datetime="javascript:bad()" onclick="bad()">Unsafe</del><ins cite="javascript:bad()">UnsafeIns</ins></p>'
        );
        expect(root.querySelector('del')?.hasAttribute('cite')).toBeFalse();
        expect(root.querySelector('del')?.hasAttribute('datetime')).toBeFalse();
        expect(root.querySelector('del')?.hasAttribute('onclick')).toBeFalse();
        expect(root.querySelector('ins')?.hasAttribute('cite')).toBeFalse();
        configure({ attributeSanitizers: { cite: () => 'javascript:bad()' } });
        run('<p><del cite="https://example.invalid">Callback</del></p>');
        expect(root.querySelector('del')?.hasAttribute('cite')).toBeFalse();
    });

    it('honors late metadata and presentation policies on both revisions', () => {
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.attributeSanitizers.datetime = false;
                event.domToModelOption.styleSanitizers['text-decoration'] = () => 'none';
            }
        });
        run(
            '<p><del datetime="2025-01-01" style="text-decoration:line-through">Deleted</del><ins datetime="2025-01-02" style="text-decoration:underline">Inserted</ins></p>'
        );
        for (const element of Array.from(root.querySelectorAll('ins,del'))) {
            expect(element.hasAttribute('datetime')).toBeFalse();
            expect(getComputedStyle(element).textDecorationLine).toBe('none');
        }
    });

    it('preserves generic nested revision scopes and source language casing and small caps', () => {
        run(
            '<p style="font:21pt Calibri"><ins lang="FR-FR" style="text-transform:uppercase;font-variant:small-caps">Mixed<del cite="mailto:a@example.invalid"><span lang="" style="text-transform:none;font-variant:normal">Reset</span></del>Restored</ins></p>'
        );
        const outer = root.querySelector('ins')!;
        const reset = root.querySelector('del [lang=""]')!;
        expect(outer.querySelector('div,p')).toBeNull();
        expect(getComputedStyle(outer).textTransform).toBe('uppercase');
        expect(getComputedStyle(outer).fontVariantCaps).toBe('small-caps');
        expect(getComputedStyle(reset).textTransform).toBe('none');
        expect(getComputedStyle(reset).fontVariantCaps).toBe('normal');
        expect(reset.matches(':lang(fr)')).toBeFalse();
        expect(outer.matches(':lang(fr)')).toBeTrue();
        expect(root.textContent).toContain('MixedResetRestored');
    });

    it('keeps explicitly block revision children as blocks instead of flattening them', () => {
        run(
            '<del cite="mailto:a@example.invalid"><p>DeletedParagraph</p></del><ins><p>InsertedParagraph</p></ins>'
        );
        expect(root.querySelector('del p')?.textContent).toBe('DeletedParagraph');
        expect(root.querySelector('ins p')?.textContent).toBe('InsertedParagraph');
    });

    it('restores paired revision containers on paste undo and redo', () => {
        paste(editor, wordRevisionClipboard);
        undo(editor);
        expect(root.querySelector('ins,del')).toBeNull();
        redo(editor);
        expect(root.querySelector('del[cite]')?.textContent).toBe('deleted');
        expect(root.querySelector('ins[cite]')?.textContent).toBe('inserted');
        expect(root.querySelector('ins div,del div')).toBeNull();
    });

    it('honors hidden policy and the default invisible-content omission behavior', () => {
        run('<p>Before <del style="display:none">Omitted</del> After</p>');
        expect(root.textContent).not.toContain('Omitted');
        configure({
            processNonVisibleElements: true,
            attributeSanitizers: { hidden: false },
            styleSanitizers: { display: false },
        });
        run('<p><del hidden style="display:none">PolicyVisible</del></p>');
        const deletion = root.querySelector('del')!;
        expect(deletion.hasAttribute('hidden')).toBeFalse();
        expect(getComputedStyle(deletion).display).not.toBe('none');
        expect(deletion.getClientRects().length).toBeGreaterThan(0);
    });

    it('does not turn legacy strike tags into revisions or manufacture metadata', () => {
        run(
            '<p><s>Strike</s> <strike>Legacy</strike> <del>BareDeletion</del> <ins>BareInsertion</ins></p>'
        );
        expect(root.querySelectorAll('s').length).toBe(2);
        expect(root.querySelector('del')?.textContent).toBe('BareDeletion');
        expect(root.querySelector('ins')?.textContent).toBe('BareInsertion');
        expect(root.querySelector('[cite],[datetime]')).toBeNull();
        expect(getComputedStyle(root.querySelector('del')!).textDecorationLine).toBe(
            'line-through'
        );
        expect(getComputedStyle(root.querySelector('ins')!).textDecorationLine).toBe('underline');
    });

    it('deletes a selected substring without creating a block inside its inline revision', () => {
        run(
            '<p style="font:21pt Calibri">Before <del cite="mailto:a@example.invalid">DeletedWord</del> After</p>'
        );
        const deletion = root.querySelector('del')!;
        const text = document.createTreeWalker(deletion, NodeFilter.SHOW_TEXT).nextNode()!;
        const range = document.createRange();
        range.setStart(text, 2);
        range.setEnd(text, 5);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        editor.formatContentModel(model => {
            expect(deleteSelection(model).deleteResult).toBe('range');
            return true;
        });
        expect(root.querySelector('del')?.textContent).toBe('DeedWord');
        expect(root.querySelector('del div,del p')).toBeNull();
        undo(editor);
        expect(root.querySelector('del')?.textContent).toBe('DeletedWord');
        redo(editor);
        expect(root.querySelector('del')?.textContent).toBe('DeedWord');
        expect(root.querySelector('del')?.getAttribute('cite')).toBe('mailto:a@example.invalid');
    });

    ['ins', 'del'].forEach(tag => {
        it('splits nested inline ' + tag + ' scopes with their surrounding paragraph', () => {
            run(
                `<p style="font:21pt Calibri">Before <${tag} cite="mailto:a@example.invalid" datetime="2025-01-01"><abbr lang="FR-FR">LeftRight</abbr></${tag}> After</p>`
            );
            const text = document
                .createTreeWalker(root.querySelector('abbr')!, NodeFilter.SHOW_TEXT)
                .nextNode()!;
            const range = document.createRange();
            range.setStart(text, 4);
            range.collapse(true);
            editor.setDOMSelection({ type: 'range', range, isReverted: false });
            keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
            const revisions = Array.from(root.querySelectorAll(tag));
            expect(revisions.map(e => e.textContent)).toEqual(['Left', 'Right']);
            expect(revisions.map(e => e.getAttribute('cite'))).toEqual([
                'mailto:a@example.invalid',
                'mailto:a@example.invalid',
            ]);
            expect(revisions.map(e => e.getAttribute('datetime'))).toEqual([
                '2025-01-01',
                '2025-01-01',
            ]);
            expect(revisions.map(e => getComputedStyle(e).fontSize)).toEqual(['28px', '28px']);
            expect(root.querySelector(`${tag} div,${tag} p,abbr div,abbr p`)).toBeNull();
            expect(revisions[0].closest('p')).not.toBe(revisions[1].closest('p'));
            expect(revisions[0].closest('p')!.textContent!.replace(/\u00a0/g, ' ')).toBe(
                'Before Left'
            );
            expect(revisions[1].closest('p')!.textContent!.replace(/\u00a0/g, ' ')).toBe(
                'Right After'
            );
            undo(editor);
            expect(root.querySelector(tag)?.textContent).toBe('LeftRight');
            redo(editor);
            expect(Array.from(root.querySelectorAll(tag)).map(e => e.textContent)).toEqual([
                'Left',
                'Right',
            ]);
        });
    });
});
