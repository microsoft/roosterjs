import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { noShadeFormatHandler } from '../../../lib/formatHandlers/common/noShadeFormatHandler';
import type { NoShadeFormat } from 'roosterjs-content-model-types';

describe('noShadeFormatHandler', () => {
    it('parses presence rather than a boolean-looking value', () => {
        const rule = document.createElement('hr');
        const format: NoShadeFormat = {};
        rule.setAttribute('noshade', 'false');

        noShadeFormatHandler.parse(format, rule, createDomToModelContext(), {});

        expect(format).toEqual({ noShade: true });
    });

    it('leaves an absent attribute unset', () => {
        const format: NoShadeFormat = {};

        noShadeFormatHandler.parse(
            format,
            document.createElement('hr'),
            createDomToModelContext(),
            {}
        );

        expect(format).toEqual({});
    });

    it('does not parse or apply the attribute on a DIV divider', () => {
        const div = document.createElement('div');
        const format: NoShadeFormat = {};
        div.setAttribute('noshade', '');

        noShadeFormatHandler.parse(format, div, createDomToModelContext(), {});
        expect(format).toEqual({});

        div.removeAttribute('noshade');
        noShadeFormatHandler.apply({ noShade: true }, div, createModelToDomContext());
        expect(div.hasAttribute('noshade')).toBeFalse();
    });

    [false, undefined].forEach(noShade => {
        it('removes a stale attribute when the format is ' + noShade, () => {
            const rule = document.createElement('hr');
            rule.setAttribute('noshade', '');

            noShadeFormatHandler.apply({ noShade }, rule, createModelToDomContext());

            expect(rule.hasAttribute('noshade')).toBeFalse();
        });
    });

    it('applies the boolean attribute without rewriting explicit CSS or geometry', () => {
        const rule = document.createElement('hr');
        rule.style.cssText = 'border:3px inset red;width:220px;height:6px;margin-left:0';
        rule.setAttribute('size', '8');
        const css = rule.style.cssText;

        noShadeFormatHandler.apply({ noShade: true }, rule, createModelToDomContext());

        expect(rule.getAttribute('noshade')).toBe('');
        expect(rule.style.cssText).toBe(css);
        expect(rule.size).toBe('8');
    });
});
