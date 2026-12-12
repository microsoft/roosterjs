import { toggleBold } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    copyFormat,
    createModelToDomContext,
    mutateBlock,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordRuleColorClipboard } from './htmlTemplates/wordRuleColorClipboard';
import type {
    DomToModelOption,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Supplied horizontal rule color', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('rule-color');
        root = document.getElementById('rule-color') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function rule() {
        return root.querySelector('hr')!;
    }

    function paint() {
        const css = getComputedStyle(rule());
        return [css.color, css.backgroundColor, css.borderTopColor];
    }

    function input(attributes = 'noshade style="color:#c00000"', word = true) {
        paste(editor, {
            ...wordRuleColorClipboard,
            rawHtml: `<html><head>${
                word ? '<meta name="ProgId" content="Word.Document">' : ''
            }</head><body style="color:purple"><!--StartFragment--><p>Start</p><hr size="8" width="400" ${attributes}><p>End</p><!--EndFragment--></body></html>`,
        });
    }

    function configure(
        styles: Record<string, ValueSanitizer> = {},
        attributes: Record<string, ValueSanitizer> = {},
        options: DomToModelOption = {},
        later?: (event: PluginEvent) => void
    ) {
        editor.dispose();
        editor = new Editor(root, {
            defaultDomToModelOptions: options,
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Rule policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    it('translates supplied native fill without inventing border color or geometry', () => {
        input();
        expect(paint()).toEqual(['rgb(192, 0, 0)', 'rgb(192, 0, 0)', 'rgb(128, 128, 128)']);
        expect(rule().getBoundingClientRect().height).toBe(8);
        expect(rule().getBoundingClientRect().width).toBe(402);
    });

    it('retains generic CSS foreground without projecting fill', () => {
        input(undefined, false);
        expect(paint()).toEqual(['rgb(192, 0, 0)', 'rgb(128, 128, 128)', 'rgb(128, 128, 128)']);
    });

    it('does not project CSS color on a shaded Word rule', () => {
        input('style="color:red"');
        expect(paint()[0]).toBe('rgb(255, 0, 0)');
        expect(rule().style.backgroundColor).toBe('');
    });

    it('keeps absent color gray despite Word BODY text color', () => {
        input('noshade');
        expect(paint()).toEqual(Array(3).fill('rgb(128, 128, 128)'));
    });

    [true, false].forEach(word => {
        it('maps legacy paint independently of foreground for Word=' + word, () => {
            input('noshade color="#003399"', word);
            expect(paint()).toEqual(['rgb(128, 128, 128)', 'rgb(0, 51, 153)', 'rgb(0, 51, 153)']);
            expect(rule().getBoundingClientRect().height).toBe(8);
            expect(rule().hasAttribute('color')).toBeFalse();
        });
    });

    it('preserves independent explicit fill and border across all fixture channels', () => {
        paste(editor, wordRuleColorClipboard);
        const rules = Array.from(root.querySelectorAll('hr')).map(hr => getComputedStyle(hr));
        expect(rules.map(css => css.backgroundColor)).toEqual([
            'rgb(192, 0, 0)',
            'rgb(22, 128, 60)',
            'rgb(192, 0, 0)',
            'rgb(128, 128, 128)',
            'rgb(0, 51, 153)',
            'rgb(192, 0, 0)',
        ]);
        expect(rules[2].borderTopColor).toBe('rgb(22, 128, 60)');
        expect(rules[2].borderTopWidth).toBe('2px');
    });

    it('keeps CSS and legacy paint independent when both are supplied', () => {
        input(
            'noshade color="blue" style="color:red;background:green;border-top:3px dashed yellow"'
        );
        expect(paint()).toEqual(['rgb(255, 0, 0)', 'rgb(0, 128, 0)', 'rgb(255, 255, 0)']);
        expect(getComputedStyle(rule()).borderBottomColor).toBe('rgb(0, 0, 255)');
    });

    it('does not recover rejected legacy color through a CSS fallback', () => {
        configure({}, { color: false });
        input('noshade color="red"');
        expect(paint()).toEqual(Array(3).fill('rgb(128, 128, 128)'));
    });

    it('does not recover rejected CSS color through native fill projection', () => {
        configure({ color: false });
        input();
        expect(paint()).toEqual(Array(3).fill('rgb(128, 128, 128)'));
    });

    it('does not recover rejected style attributes', () => {
        configure({}, { style: () => null });
        input();
        expect(paint()).toEqual(Array(3).fill('rgb(128, 128, 128)'));
    });

    it('does not export legacy paint through a rejected destination style attribute', () => {
        configure({}, { style: false });
        input('noshade color="blue"');
        expect(paint()).toEqual(Array(3).fill('rgb(128, 128, 128)'));
    });

    it('preserves explicit transparent fill rather than restoring gray or native red', () => {
        input('noshade style="color:red;background:transparent"');
        expect(paint()[1]).toBe('rgba(0, 0, 0, 0)');
    });

    it('honors transformed legacy color without changing CSS foreground', () => {
        configure({}, { color: () => '#008000' });
        input('noshade color="red"');
        expect(paint()).toEqual(['rgb(128, 128, 128)', 'rgb(0, 128, 0)', 'rgb(0, 128, 0)']);
    });

    it('projects the accepted transformed CSS color, not the rejected source value', () => {
        configure({ color: () => 'green' });
        input();
        expect(paint()).toEqual(['rgb(0, 128, 0)', 'rgb(0, 128, 0)', 'rgb(128, 128, 128)']);
    });

    ['background', 'background-color'].forEach(property => {
        it('honors native destination rejection: ' + property, () => {
            configure({ [property]: false });
            input();
            expect(paint()).toEqual(['rgb(192, 0, 0)', 'rgb(128, 128, 128)', 'rgb(128, 128, 128)']);
        });
    });

    it('does not replace a rejected explicit background with native color', () => {
        configure({ 'background-color': () => null });
        input('noshade style="color:red;background-color:green"');
        expect(paint()[1]).toBe('rgb(128, 128, 128)');
    });

    it('does not replace rejected explicit paint with legacy color', () => {
        configure({ background: false, border: false });
        input('noshade color="blue" style="background:green;border:2px solid yellow"');
        expect(paint().slice(1)).toEqual(['rgb(128, 128, 128)', 'rgb(128, 128, 128)']);
    });

    it('honors independent legacy destination rejection', () => {
        configure({ 'background-color': false, 'border-top-color': false });
        input('noshade color="blue"');
        expect(paint()).toEqual(['rgb(128, 128, 128)', 'rgb(128, 128, 128)', 'rgb(128, 128, 128)']);
        expect(getComputedStyle(rule()).borderBottomColor).toBe('rgb(0, 0, 255)');
    });

    it('honors legacy border shorthand policy without inferring geometry', () => {
        configure({ border: false });
        input('noshade color="blue"');
        expect(paint().slice(1)).toEqual(['rgb(0, 0, 255)', 'rgb(128, 128, 128)']);
    });

    it('honors destination transformations after source transformation', () => {
        configure({ 'background-color': () => 'yellow', 'border-color': () => 'green' });
        input('noshade color="blue"');
        expect(paint().slice(1)).toEqual(['rgb(255, 255, 0)', 'rgb(0, 128, 0)']);
    });

    it('rejects invalid sanitizer output rather than falling back', () => {
        configure({ color: () => 'invalid-color' }, { color: () => 'invalid-color' });
        input('noshade color="blue" style="color:red"');
        expect(paint()).toEqual(Array(3).fill('rgb(128, 128, 128)'));
    });

    it('does not retain legacy borders when the border-color transform is invalid', () => {
        configure({ 'border-color': () => 'invalid-color' });
        input('noshade color="blue"');
        expect(paint().slice(1)).toEqual(['rgb(0, 0, 255)', 'rgb(128, 128, 128)']);
    });

    it('respects disabled foreground and background format parsers', () => {
        configure({}, {}, { formatParserOverride: { textColor: null, backgroundColor: null } });
        input();
        expect(paint()).toEqual(Array(3).fill('rgb(128, 128, 128)'));
    });

    it('respects the independent border paint parser policy', () => {
        configure({}, {}, { formatParserOverride: { dividerBorderColor: null } });
        input('noshade color="blue"');
        expect(paint().slice(1)).toEqual(['rgb(0, 0, 255)', 'rgb(128, 128, 128)']);
    });

    it('does not project native paint when noshade parsing is disabled', () => {
        configure({}, {}, { formatParserOverride: { noShade: null } });
        input();
        expect(rule().style.backgroundColor).toBe('');
    });

    it('keeps canonical supplied paint in typed divider formats', () => {
        input('noshade color="blue" style="color:red"');
        const divider = editor
            .getContentModelCopy('clean')
            .blocks.find(block => block.blockType == 'Divider');
        expect(divider?.blockType).toBe('Divider');
        if (divider?.blockType == 'Divider') {
            expect(divider.format.textColor).toBe('red');
            expect(divider.format.backgroundColor).toBe('blue');
            expect(divider.format.borderTopColor).toBe('blue');
        }
    });

    it('respects transformed foreground parser output in native projection', () => {
        configure(
            {},
            {},
            { formatParserOverride: { textColor: format => (format.textColor = 'green') } }
        );
        input();
        expect(paint().slice(0, 2)).toEqual(['rgb(0, 128, 0)', 'rgb(0, 128, 0)']);
    });

    it('reads destination policies installed by later beforePaste listeners', () => {
        configure({}, {}, {}, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.styleSanitizers['background-color'] = false;
                event.domToModelOption.attributeSanitizers.color = false;
            }
        });
        input('noshade color="blue" style="color:red"');
        expect(paint()).toEqual(['rgb(255, 0, 0)', 'rgb(128, 128, 128)', 'rgb(128, 128, 128)']);
    });

    it('does not restore DOMCreator rejected source paint', () => {
        const creator = editor.getDOMCreator();
        const original = creator.htmlToDOM;
        spyOn(creator, 'htmlToDOM').and.callFake(html => {
            const dom = original(html);
            dom.querySelectorAll('hr').forEach(hr => {
                hr.removeAttribute('style');
                hr.removeAttribute('color');
            });
            return dom;
        });
        input('noshade color="blue" style="color:red"');
        expect(paint()).toEqual(Array(3).fill('rgb(128, 128, 128)'));
    });

    ['inherit', 'initial', 'unset', 'currentColor'].forEach(value => {
        it('does not borrow BODY text as native fill for ' + value, () => {
            input('noshade style="color:' + value + '"');
            expect(paint()[1]).toBe('rgb(128, 128, 128)');
        });
    });

    it('retains uncached cloned formats in export and fresh generic repaste', () => {
        paste(editor, wordRuleColorClipboard);
        const expected = Array.from(root.querySelectorAll('hr')).map(hr => [
            getComputedStyle(hr).color,
            getComputedStyle(hr).backgroundColor,
            getComputedStyle(hr).borderTopColor,
        ]);
        const model = cloneModel(editor.getContentModelCopy('clean'), {
            includeCachedElement: false,
        });
        const exported = document.createElement('div');
        contentModelToDom(document, exported, model, createModelToDomContext());
        editor.dispose();
        root.innerHTML = '<p><br></p>';
        editor = new Editor(root, { plugins: [new PastePlugin()] });
        paste(editor, { ...wordRuleColorClipboard, rawHtml: exported.innerHTML });
        expect(
            Array.from(root.querySelectorAll('hr')).map(hr => [
                getComputedStyle(hr).color,
                getComputedStyle(hr).backgroundColor,
                getComputedStyle(hr).borderTopColor,
            ])
        ).toEqual(expected);
        expect(getComputedStyle(rule()).backgroundColor).toBe('rgb(192, 0, 0)');
    });

    it('retains color through editing and paste undo redo', () => {
        input();
        undo(editor);
        expect(root.querySelector('hr')).toBeNull();
        redo(editor);
        toggleBold(editor);
        expect(paint()[1]).toBe('rgb(192, 0, 0)');
    });

    it('updates and clears canonical model paint without legacy resurrection', () => {
        input();
        editor.formatContentModel(model => {
            model.blocks.forEach(block => {
                if (block.blockType == 'Divider') {
                    copyFormat(mutateBlock(block).format, { backgroundColor: 'green' }, [
                        'backgroundColor',
                    ]);
                }
            });
            return true;
        });
        expect(paint()[1]).toBe('rgb(0, 128, 0)');
        editor.formatContentModel(model => {
            model.blocks.forEach(block => {
                if (block.blockType == 'Divider') {
                    delete mutateBlock(block).format.backgroundColor;
                }
            });
            return true;
        });
        expect(paint()[1]).toBe('rgb(128, 128, 128)');
    });
});
