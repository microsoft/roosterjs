import { initEditor } from './testUtils';
import { paste, redo, undo } from 'roosterjs-content-model-core';
import { wordRuleNoShadeClipboard } from './htmlTemplates/wordRuleNoShadeClipboard';
import {
    contentModelToDom,
    createModelToDomContext,
    mutateBlock,
} from 'roosterjs-content-model-dom';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word horizontal rule noshade paste', () => {
    const id = 'word-rule-noshade';
    let editor: IEditor;

    beforeEach(() => {
        editor = initEditor(id);
    });

    afterEach(() => {
        editor.dispose();
        document.getElementById(id)?.remove();
    });

    function rules() {
        return document.getElementById(id)!.querySelectorAll('hr');
    }

    ['bare', 'empty', 'false'].forEach((value, index) => {
        it('preserves the ' + value + ' boolean attribute and native geometry', () => {
            paste(editor, wordRuleNoShadeClipboard);
            const rule = rules()[index];

            expect(rule.hasAttribute('noshade')).toBeTrue();
            expect(getComputedStyle(rule).borderTopStyle).toBe('solid');
            expect(rule.size).toBe('8');
            expect(rule.style.width).toBe('300px');
            expect(rule.getBoundingClientRect().height).toBe(8);
            expect(rule.align).toBe(['left', 'right', 'center'][index]);
            expect(rules()[1].getBoundingClientRect().left).toBeGreaterThan(
                rules()[2].getBoundingClientRect().left
            );
            expect(rules()[2].getBoundingClientRect().left).toBeGreaterThan(
                rules()[0].getBoundingClientRect().left
            );
        });
    });

    it('does not shade an absent-attribute control or leak from an adjacent rule', () => {
        paste(editor, wordRuleNoShadeClipboard);
        const rule = rules()[3];

        expect(rule.hasAttribute('noshade')).toBeFalse();
        expect(getComputedStyle(rule).borderTopStyle).toBe('inset');
        expect(rule.style.width).toBe('300px');
        expect(rule.size).toBe('8');
    });

    it('keeps inline CSS ahead of stylesheet and native presentation', () => {
        paste(editor, wordRuleNoShadeClipboard);
        const rule = rules()[4];
        const style = getComputedStyle(rule);

        expect(style.borderTopStyle).toBe('inset');
        expect(style.borderTopWidth).toBe('3px');
        expect(style.backgroundColor).toBe('rgb(255, 255, 0)');
        expect(rule.style.width).toBe('220px');
        expect(rule.style.height).toBe('6px');
        expect(rule.style.marginLeft).toBe('0px');
        expect(rule.style.marginRight).toBe('auto');
    });

    it('keeps supplied stylesheet CSS ahead of native presentation', () => {
        paste(editor, wordRuleNoShadeClipboard);
        const rule = rules()[5];
        const style = getComputedStyle(rule);

        expect(style.borderTopStyle).toBe('dashed');
        expect(style.backgroundColor).toBe('rgb(0, 255, 255)');
        expect(rule.style.width).toBe('240px');
        expect(rule.style.height).toBe('10px');
    });

    it('preserves standard non-Word boolean attributes without restoring color', () => {
        paste(editor, {
            ...wordRuleNoShadeClipboard,
            rawHtml: wordRuleNoShadeClipboard.rawHtml
                .replace('<meta name="ProgId" content="Word.Document">', '')
                .replace('<hr noshade size=', '<hr color="red" noshade size='),
        });

        expect(rules()[0].hasAttribute('noshade')).toBeTrue();
        expect(rules()[0].hasAttribute('color')).toBeFalse();
        expect(getComputedStyle(rules()[0]).borderTopStyle).toBe('solid');
        expect(rules()[3].hasAttribute('noshade')).toBeFalse();
        expect(getComputedStyle(rules()[4]).borderTopStyle).toBe('inset');
    });

    it('retains the format in a disconnected export without cached DOM', () => {
        paste(editor, wordRuleNoShadeClipboard);
        const model = editor.getContentModelCopy('clean');
        const root = document.createElement('div');

        contentModelToDom(document, root, model, createModelToDomContext());

        expect(
            Array.from(root.querySelectorAll('hr')).map(rule => rule.hasAttribute('noshade'))
        ).toEqual([true, true, true, false, true, true]);
    });

    it('removes and reapplies shading through mutable model formatting', () => {
        paste(editor, wordRuleNoShadeClipboard);
        [false, true].forEach(noShade => {
            editor.formatContentModel(model => {
                model.blocks.forEach(block => {
                    if (block.blockType == 'Divider') {
                        mutateBlock(block).format.noShade = noShade;
                    }
                });
                return true;
            });

            expect(Array.from(rules()).map(rule => rule.hasAttribute('noshade'))).toEqual(
                Array(6).fill(noShade)
            );
            expect(getComputedStyle(rules()[0]).borderTopStyle).toBe(noShade ? 'solid' : 'inset');
            expect(getComputedStyle(rules()[4]).borderTopStyle).toBe('inset');
        });
    });

    it('preserves shading and CSS through paste undo and redo', () => {
        paste(editor, wordRuleNoShadeClipboard);
        undo(editor);
        expect(rules().length).toBe(0);
        redo(editor);

        expect(rules().length).toBe(6);
        expect(rules()[0].hasAttribute('noshade')).toBeTrue();
        expect(getComputedStyle(rules()[0]).borderTopStyle).toBe('solid');
        expect(getComputedStyle(rules()[4]).borderTopStyle).toBe('inset');
    });
});
