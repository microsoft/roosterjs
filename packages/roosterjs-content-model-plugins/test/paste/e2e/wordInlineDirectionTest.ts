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
import { keyboardDelete } from '../../../lib/edit/keyboardDelete';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordInlineDirectionClipboard } from './htmlTemplates/wordInlineDirectionClipboard';
import type {
    DomToModelOptionForSanitizing,
    IEditor,
    PluginEvent,
} from 'roosterjs-content-model-types';

describe('Word inline direction scopes', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-inline-direction');
        root = document.getElementById('word-inline-direction') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function run(html: string, word = true, css = '') {
        paste(editor, {
            ...wordInlineDirectionClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }<style>${css}</style></head><body><!--StartFragment--><p>Start guard</p>${html}<p>End guard</p><!--EndFragment--></body></html>`,
        });
    }

    function configure(
        options: Partial<DomToModelOptionForSanitizing> = {},
        later?: (event: PluginEvent) => void
    ) {
        editor.dispose();
        root.innerHTML = '';
        editor = new Editor(root, {
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: {},
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                    ...options,
                }),
                {
                    getName: () => 'Direction policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    function scope() {
        const element = root.querySelector('span[dir]') as HTMLElement | null;
        expect(element).not.toBeNull();
        return element;
    }

    function select(element: HTMLElement, start: number, end = start) {
        const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode()!;
        const range = document.createRange();
        range.setStart(text, start);
        range.setEnd(text, end);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    function visualOrder(element: HTMLElement) {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
        const points: { index: number; left: number; top: number }[] = [];
        let node: Node | null;
        while ((node = walker.nextNode())) {
            for (let i = 0; i < node.textContent!.length; i++) {
                const range = document.createRange();
                range.setStart(node, i);
                range.setEnd(node, i + 1);
                const rect = range.getBoundingClientRect();
                points.push({ index: points.length, left: rect.left, top: rect.top });
            }
        }
        return points.sort((a, b) => a.top - b.top || a.left - b.left).map(p => p.index);
    }

    for (const word of [true, false]) {
        it(`preserves the whole mixed formatted scope and source visual order (${
            word ? 'Word' : 'generic'
        })`, () => {
            const html =
                '<p dir="ltr" style="font:18pt Arial;margin:0">Before <span dir="rtl">Alpha: <b>אבג</b> <i>123</i></span> After</p>';
            const source = document.createElement('div');
            source.innerHTML = html;
            document.body.appendChild(source);
            try {
                run(html, word);
                const actual = root.querySelectorAll('p')[1];
                expect(actual.textContent?.replace(/\u00a0/g, ' ')).toBe(source.textContent);
                expect(visualOrder(actual)).toEqual(visualOrder(source.firstChild as HTMLElement));
                expect(getComputedStyle(actual).direction).toBe('ltr');
                const element = scope();
                expect(element?.textContent).toBe('Alpha: אבג 123');
                expect(element?.querySelectorAll('b').length).toBe(1);
                expect(element?.querySelectorAll('i').length).toBe(1);
                expect(element?.querySelector('div,p')).toBeNull();
            } finally {
                source.remove();
            }
        });
    }

    it('preserves canonical native and class scopes without readonly wrappers or inserted controls', () => {
        paste(editor, wordInlineDirectionClipboard);
        expect(root.querySelectorAll('span[dir]').length).toBe(3);
        expect(
            Array.from(root.querySelectorAll('span')).some(e => e.style.unicodeBidi == 'isolate')
        ).toBeTrue();
        expect(root.querySelector('[contenteditable="false"]')).toBeNull();
        expect(root.textContent).not.toMatch(/[\u202a-\u202e\u2066-\u2069]/);
    });

    for (const dir of ['ltr', 'rtl', 'auto', 'RTL']) {
        it(`retains explicit ${dir} including nested and sibling scopes`, () => {
            run(
                `<p dir="rtl"><span dir="${dir}">Alpha <b>אבג</b><span dir="ltr">123</span></span><span dir="rtl">Sibling</span></p>`
            );
            expect(root.querySelectorAll('span[dir]').length).toBe(3);
            expect(scope()?.textContent).toBe('Alpha אבג123');
            expect(getComputedStyle(root.querySelectorAll('p')[1]).direction).toBe('rtl');
        });
    }

    for (const style of [
        'direction:rtl;unicode-bidi:isolate',
        'direction:rtl;unicode-bidi:embed',
        'direction:rtl;unicode-bidi:bidi-override',
        'direction:rtl;unicode-bidi:isolate-override',
        'unicode-bidi:plaintext',
    ]) {
        it(`retains standard inline ${style}`, () => {
            run(`<p>Before <span style="${style}">Alpha <b>אבג</b> 123</span> After</p>`, false);
            const element = Array.from(root.querySelectorAll('span')).find(
                e => !!e.style.unicodeBidi
            );
            expect(element).toBeDefined();
            expect(element?.textContent).toBe('Alpha אבג 123');
        });
    }

    it('honors inline CSS over dir and class CSS rather than synthesizing paragraph direction', () => {
        run(
            '<p dir="ltr"><span class="Bidi" dir="rtl" style="direction:ltr;unicode-bidi:embed">Alpha אבג 123</span></p>',
            true,
            '.Bidi{direction:rtl;unicode-bidi:isolate}'
        );
        const element = scope();
        expect(element && getComputedStyle(element).direction).toBe('ltr');
        expect(element && getComputedStyle(element).unicodeBidi).toBe('embed');
        expect(getComputedStyle(root.querySelectorAll('p')[1]).direction).toBe('ltr');
    });

    it('keeps missing and invalid direction controls ordinary and does not infer a scope from script', () => {
        run(
            '<p><span>Alpha אבג 123</span><span dir="sideways">Invalid</span><span dir="">Empty</span></p>'
        );
        expect(root.querySelector('span[dir]')).toBeNull();
        expect(root.textContent).toContain('Alpha אבג 123InvalidEmpty');
    });

    it('preserves a direction scope around links and a real BR', () => {
        run(
            '<p><span dir="rtl">Alpha <a href="https://example.invalid"><b>אבג</b></a><br><i>123</i></span></p>'
        );
        const element = scope();
        expect(element?.querySelector('a')?.getAttribute('href')).toBe('https://example.invalid');
        expect(element?.querySelectorAll('br').length).toBe(1);
        expect(element?.querySelector('a a,div,p')).toBeNull();
    });

    it('preserves direction on formatting tags and links without nested duplicate anchors', () => {
        run(
            '<p><b dir="rtl">Alpha אבג 123</b><a dir="ltr" href="https://example.invalid">Link אבג 123</a></p>'
        );
        expect(root.querySelector('b[dir="rtl"]')?.textContent).toBe('Alpha אבג 123');
        expect(root.querySelector('a[dir="ltr"]')?.textContent).toBe('Link אבג 123');
        expect(root.querySelectorAll('a').length).toBe(1);
    });

    it('obeys attribute and style sanitizers on semantic scopes', () => {
        configure({
            attributeSanitizers: { dir: () => 'ltr' },
            styleSanitizers: { direction: false, 'unicode-bidi': false },
        });
        run(
            '<p><span dir="rtl" style="direction:rtl;unicode-bidi:bidi-override" onclick="bad()">Alpha אבג 123</span></p>'
        );
        const element = scope();
        expect(element?.dir).toBe('ltr');
        expect(element?.style.direction).toBe('');
        expect(element?.style.unicodeBidi).toBe('');
        expect(element?.hasAttribute('onclick')).toBeFalse();
    });

    it('does not reintroduce a removed dir or disallowed element', () => {
        configure({ attributeSanitizers: { dir: false } });
        run('<p><span dir="rtl">Kept</span></p>');
        expect(root.querySelector('[dir]')).toBeNull();
        expect(root.textContent).toContain('Kept');
        configure({ attributeSanitizers: { dir: false } });
        run('<p><a href="https://example.invalid"><span dir="rtl">Linked</span></a></p>');
        expect(root.querySelector('[dir]')).toBeNull();
        expect(root.querySelectorAll('a').length).toBe(1);
        expect(root.querySelector('a')?.textContent).toBe('Linked');
        configure({ additionalDisallowedTags: ['span'] });
        run('<p>Before<span dir="rtl">Removed</span>After</p>');
        expect(root.textContent).not.toContain('Removed');
    });

    it('uses custom tag and configured general processors for the scope', () => {
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.processorOverride.span = (group, element, context) =>
                    context.elementProcessors.child(group, element, context);
            }
        });
        run('<p><span dir="rtl">Custom</span></p>');
        expect(root.querySelector('span[dir]')).toBeNull();
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.processorOverride['*'] = (group, element, context) =>
                    context.elementProcessors.child(group, element, context);
            }
        });
        run('<p><span dir="rtl">Custom</span></p>');
        expect(root.querySelector('span[dir]')).toBeNull();
        expect(root.textContent).toContain('Custom');
    });

    it('preserves nested BDI and BDO controls and independent language and revisions', () => {
        run(
            '<p lang="he"><span dir="rtl">Alpha <bdi dir="ltr">123 <bdo dir="rtl">abc</bdo></bdi><ins lang="en">Inserted</ins><s>Strike</s></span></p>'
        );
        const element = scope();
        expect(element?.querySelector('bdi')?.dir).toBe('ltr');
        expect(element?.querySelector('bdo')?.dir).toBe('rtl');
        expect(element?.querySelector('ins')?.lang).toBe('en');
        expect(element?.querySelector('s')?.textContent).toBe('Strike');
        expect(element?.querySelector('div,p')).toBeNull();
    });

    it('preserves a clean clone export and fresh generic repaste', () => {
        paste(editor, wordInlineDirectionClipboard);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        configure();
        run(exported.innerHTML, false);
        expect(root.querySelectorAll('span[dir]').length).toBe(3);
        expect(scope()?.textContent).toBe('Alpha: אבג 123');
    });

    it('formats partial selection without splitting the semantic scope and supports undo redo', () => {
        run('<p><span dir="rtl">Alpha אבג 123</span></p>');
        const element = scope();
        if (element) {
            select(element, 1, 4);
            applySegmentFormat(editor, { textColor: 'blue', fontWeight: 'bold' });
            expect(root.querySelectorAll('span[dir]').length).toBe(1);
            expect(scope()?.textContent).toBe('Alpha אבג 123');
            expect(scope()?.querySelector('b')?.textContent).toBe('lph');
            clearFormat(editor);
            expect(root.querySelectorAll('span[dir]').length).toBe(1);
            undo(editor);
            redo(editor);
            expect(scope()?.textContent).toBe('Alpha אבג 123');
        }
    });

    it('deletes a selection inside the scope and restores it with undo', () => {
        run('<p><span dir="rtl">Alpha אבג 123</span></p>');
        const element = scope();
        if (element) {
            select(element, 1, 4);
            editor.formatContentModel(model => {
                expect(deleteSelection(model).deleteResult).toBe('range');
                return true;
            });
            expect(scope()?.textContent).toBe('Aa אבג 123');
            undo(editor);
            expect(scope()?.textContent).toBe('Alpha אבג 123');
        }
    });

    it('splits the scope with Enter while reusing inherited paragraph and pending format handling', () => {
        run(
            '<p dir="ltr" style="font:21pt Arial;line-height:150%"><span dir="rtl">Alpha אבג 123</span></p>'
        );
        const element = scope();
        if (element) {
            select(element, 3);
            applySegmentFormat(editor, { textColor: 'blue' });
            keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
            const scopes = Array.from(root.querySelectorAll('span[dir="rtl"]'));
            expect(scopes.map(e => e.textContent?.replace(/\u200b/g, ''))).toEqual([
                'Alp',
                'ha אבג 123',
            ]);
            expect(root.querySelector('span[dir] div,span[dir] p')).toBeNull();
            expect(scopes.every(e => getComputedStyle(e).fontSize == '28px')).toBeTrue();
            undo(editor);
            expect(scope()?.textContent?.replace(/\u200b/g, '')).toBe('Alpha אבג 123');
        }
    });

    it('clears selected child formatting without removing or splitting a whole scope', () => {
        run('<p>Before <span dir="rtl">Alpha <b>אבג</b> <i>123</i></span> After</p>');
        const element = scope();
        if (element) {
            const range = document.createRange();
            range.selectNode(element);
            editor.setDOMSelection({ type: 'range', range, isReverted: false });
            clearFormat(editor);
            expect(root.querySelectorAll('span[dir]').length).toBe(1);
            expect(scope()?.querySelector('b,i')).toBeNull();
            expect(scope()?.textContent).toBe('Alpha אבג 123');
        }
    });

    it('formats a scope under an outside link without duplicating or losing the link', () => {
        run(
            '<p><a href="https://example.invalid"><span dir="rtl">Alpha <b>אבג</b> 123</span></a></p>'
        );
        const element = scope();
        if (element) {
            select(element, 1, 4);
            applySegmentFormat(editor, { textColor: 'blue' });
            expect(root.querySelectorAll('a').length).toBe(1);
            expect(scope()?.closest('a')?.getAttribute('href')).toBe('https://example.invalid');
            expect(scope()?.textContent).toBe('Alpha אבג 123');
            expect(root.querySelector('a a')).toBeNull();
        }
    });

    it('keeps auto siblings independent after clone conversion and formatting', () => {
        run('<p><span dir="auto">Alpha אבג 123</span><span dir="auto">אבג Alpha 123</span></p>');
        expect(root.querySelectorAll('span[dir="auto"]').length).toBe(2);
        const directions = () =>
            Array.from(root.querySelectorAll('span[dir="auto"]')).map(
                e => getComputedStyle(e).direction
            );
        expect(directions()).toEqual(['ltr', 'rtl']);
        const element = scope();
        if (element) {
            select(element, 0, 5);
            applySegmentFormat(editor, { italic: true });
            expect(directions()).toEqual(['ltr', 'rtl']);
            expect(root.querySelectorAll('span[dir="auto"]').length).toBe(2);
        }
    });

    it('keeps scope boundaries when formatting a selection crossing its edge', () => {
        run('<p>Before <span dir="rtl">Alpha אבג 123</span> After</p>');
        const element = scope();
        if (element) {
            const paragraph = element.closest('p')!;
            const outside = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT).nextNode()!;
            const inside = document.createTreeWalker(element, NodeFilter.SHOW_TEXT).nextNode()!;
            const range = document.createRange();
            range.setStart(outside, 2);
            range.setEnd(inside, 3);
            editor.setDOMSelection({ type: 'range', range, isReverted: false });
            applySegmentFormat(editor, { italic: true });
            expect(root.querySelectorAll('span[dir]').length).toBe(1);
            expect(scope()?.textContent).toBe('Alpha אבג 123');
            expect(scope()?.querySelector('i')?.textContent).toBe('Alp');
            undo(editor);
            expect(scope()?.textContent).toBe('Alpha אבג 123');
        }
    });

    it('honors late sanitizer policies and rejects unsafe callback attributes', () => {
        configure({}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.attributeSanitizers.dir = () => 'javascript:bad()';
                event.domToModelOption.styleSanitizers['unicode-bidi'] = () => 'normal';
                event.domToModelOption.styleSanitizers.direction = () => 'ltr';
            }
        });
        run(
            '<p><span dir="rtl" style="unicode-bidi:isolate;direction:rtl">Alpha אבג 123</span></p>'
        );
        expect(root.querySelector('[dir]')).toBeNull();
        const element = Array.from(root.querySelectorAll('span')).find(
            e => e.style.direction == 'ltr'
        );
        expect(element?.style.unicodeBidi).toBe('normal');
        expect(element?.textContent).toBe('Alpha אבג 123');
    });

    it('preserves empty scopes and normal direction-only inline CSS without affecting paragraph direction', () => {
        run(
            '<p dir="ltr"><span dir="rtl"></span><span style="direction:rtl">Alpha אבג 123</span></p>'
        );
        expect(scope()?.textContent).toBe('');
        expect(root.querySelectorAll('span[dir]').length).toBe(1);
        const css = Array.from(root.querySelectorAll('span')).find(e => e.style.direction == 'rtl');
        expect(css?.textContent).toBe('Alpha אבג 123');
        expect(getComputedStyle(root.querySelectorAll('p')[1]).direction).toBe('ltr');
    });

    for (const key of ['Backspace', 'Delete']) {
        it(`keeps single-character ${key} inline and retains the paragraph font`, () => {
            run('<p dir="ltr" style="font:18pt Arial"><span dir="rtl">A<b>אבג</b> 123</span></p>');
            const element = scope();
            if (element) {
                select(element, key == 'Backspace' ? 1 : 0);
                expect(
                    keyboardDelete(editor, new KeyboardEvent('keydown', { key }), {})
                ).toBeTrue();
                expect(scope()?.textContent?.replace(/\u200b/g, '')).toBe('אבג 123');
                expect(scope()?.querySelector('div,p')).toBeNull();
                expect(getComputedStyle(scope()!).fontSize).toBe('24px');
                undo(editor);
                expect(scope()?.textContent).toBe('Aאבג 123');
            }
        });

        it(`rejoins a split whole scope with ${key} and retains following outside text`, () => {
            run(
                '<p dir="ltr" style="font:18pt Arial">Before <span dir="rtl">Alpha <b>אבג</b> 123</span> After</p>'
            );
            const element = scope();
            if (element) {
                select(element, 3);
                keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
                const scopes = root.querySelectorAll<HTMLElement>('span[dir="rtl"]');
                expect(scopes.length).toBe(2);
                select(scopes[key == 'Backspace' ? 1 : 0], key == 'Backspace' ? 0 : 3);
                expect(
                    keyboardDelete(editor, new KeyboardEvent('keydown', { key }), {})
                ).toBeTrue();
                expect(root.querySelectorAll('span[dir="rtl"]').length).toBe(1);
                expect(scope()?.textContent?.replace(/\u200b/g, '')).toBe('Alpha אבג 123');
                expect(
                    scope()
                        ?.closest('p')
                        ?.textContent?.replace(/\u00a0/g, ' ')
                ).toBe('Before Alpha אבג 123 After');
                expect(root.querySelectorAll('p').length).toBe(3);
                undo(editor);
                expect(root.querySelectorAll('span[dir="rtl"]').length).toBe(2);
                redo(editor);
                expect(scope()?.textContent).toBe('Alpha אבג 123');
            }
        });
    }

    it('rejoins nested split scopes without flattening either direction', () => {
        run('<p><span dir="rtl">Outer <span dir="ltr">Alpha אבג 123</span> tail</span> After</p>');
        const inner = root.querySelector<HTMLElement>('span[dir="ltr"]');
        expect(inner).not.toBeNull();
        if (inner) {
            select(inner, 3);
            keyboardEnter(editor, new KeyboardEvent('keydown', { key: 'Enter' }), true);
            const split = root.querySelectorAll<HTMLElement>('span[dir="ltr"]');
            select(split[1], 0);
            keyboardDelete(editor, new KeyboardEvent('keydown', { key: 'Backspace' }), {});
            expect(root.querySelectorAll('span[dir="rtl"]').length).toBe(1);
            expect(root.querySelectorAll('span[dir="ltr"]').length).toBe(1);
            expect(root.querySelector('span[dir="ltr"]')?.textContent).toBe('Alpha אבג 123');
            expect(scope()?.textContent?.replace(/\u00a0/g, ' ')).toBe('Outer Alpha אבג 123 tail');
            expect(scope()?.querySelector('div,p')).toBeNull();
        }
    });

    it('preserves differing scopes when joining their paragraphs', () => {
        run(
            '<p><span dir="rtl">Alpha אבג 123</span></p><p><span dir="ltr">Beta אבג 456</span> After</p>'
        );
        const second = root.querySelector<HTMLElement>('span[dir="ltr"]');
        expect(second).not.toBeNull();
        if (second) {
            select(second, 0);
            keyboardDelete(editor, new KeyboardEvent('keydown', { key: 'Backspace' }), {});
            expect(root.querySelectorAll('span[dir]').length).toBe(2);
            expect(
                scope()
                    ?.closest('p')
                    ?.textContent?.replace(/\u00a0/g, ' ')
            ).toBe('Alpha אבג 123Beta אבג 456 After');
            expect(root.querySelector('span[dir="ltr"]')?.textContent).toBe('Beta אבג 456');
            expect(root.querySelectorAll('p').length).toBe(3);
        }
    });
});
