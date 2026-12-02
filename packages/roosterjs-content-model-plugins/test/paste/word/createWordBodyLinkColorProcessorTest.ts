import { createWordBodyLinkColorProcessor } from '../../../lib/paste/WordDesktop/createWordBodyLinkColorProcessor';
import type { DomToModelOptionForSanitizing } from 'roosterjs-content-model-types';

describe('createWordBodyLinkColorProcessor', () => {
    it('preserves source MSO declarations needed by later Word processing', () => {
        const link = document.createElement('a');
        link.href = '#destination';
        link.setAttribute('style', 'mso-special-character:comment;text-decoration:underline');
        createWordBodyLinkColorProcessor('<body link="red">', {})(link);
        expect(link.getAttribute('style')).toContain('mso-special-character:comment');
        expect(link.style.textDecoration).toBe('underline');
        expect(link.style.color).toBe('red');
    });

    it('reads the real BODY instead of commented markup and honors explicit CSS', () => {
        const process = createWordBodyLinkColorProcessor(
            '<!-- <body link="blue"> --><html><body link="#c00000"></body></html>',
            {}
        );
        const link = document.createElement('a');
        link.href = '#destination';
        process(link);
        expect(link.style.color).toBe('rgb(192, 0, 0)');

        link.style.color = 'inherit';
        process(link);
        expect(link.style.color).toBe('inherit');
    });

    it('honors attribute policy installed after the processor is created', () => {
        const options: Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers'>> = {
            attributeSanitizers: {},
        };
        const process = createWordBodyLinkColorProcessor('<body link="red">', options);
        const link = document.createElement('a');
        link.href = '#destination';
        options.attributeSanitizers!.link = false;
        process(link);
        expect(link.style.color).toBe('');

        options.attributeSanitizers!.link = (value, tagName) => {
            expect(value).toBe('red');
            expect(tagName).toBe('BODY');
            return 'green';
        };
        process(link);
        expect(link.style.color).toBe('green');
    });

    it('does not recolor named bookmarks, absent defaults or invalid colors', () => {
        const link = document.createElement('a');
        link.name = 'bookmark';
        createWordBodyLinkColorProcessor('<body link="red">', {})(link);
        expect(link.style.color).toBe('');

        link.href = '#destination';
        createWordBodyLinkColorProcessor('<body>', {})(link);
        expect(link.style.color).toBe('');
        createWordBodyLinkColorProcessor('<body link="not-a-color">', {})(link);
        expect(link.style.color).toBe('');
    });

    ['purple', null, 'not-a-color'].forEach(result => {
        it('honors CSS policy transformations and rejection: ' + result, () => {
            const link = document.createElement('a');
            link.href = '#destination';
            createWordBodyLinkColorProcessor('<body link="#c00000">', {
                styleSanitizers: {
                    color: (value, tagName) => {
                        expect(value).toBe('rgb(192, 0, 0)');
                        expect(tagName).toBe('A');
                        return result;
                    },
                },
            })(link);
            expect(link.style.color).toBe(result == 'purple' ? 'purple' : '');
        });
    });
});
