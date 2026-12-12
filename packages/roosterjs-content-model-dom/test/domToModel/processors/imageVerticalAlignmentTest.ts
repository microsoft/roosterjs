import { contentModelToDom } from '../../../lib/modelToDom/contentModelToDom';
import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { domToContentModel } from '../../../lib/domToModel/domToContentModel';

describe('image vertical alignment roundtrip', () => {
    function roundtrip(root: HTMLElement, wordLikeStyles = false) {
        const model = domToContentModel(root, createDomToModelContext());
        const result = document.createElement('div');
        const context = createModelToDomContext();

        context.experimentalFeatures = wordLikeStyles ? ['WordLikeStyles'] : [];
        contentModelToDom(document, result, model, context);
        return result;
    }

    ['absmiddle', 'middle', 'top', 'texttop', 'absbottom', 'bottom', 'baseline'].forEach(align => {
        [false, true].forEach(wordLikeStyles => {
            it(`retains native ${align} semantics with WordLikeStyles=${wordLikeStyles}`, () => {
                const root = document.createElement('div');
                const image = document.createElement('img');

                image.setAttribute('align', align.toUpperCase());
                root.appendChild(image);

                const first = roundtrip(root, wordLikeStyles);
                const second = roundtrip(first, wordLikeStyles).querySelector('img')!;

                expect(second.getAttribute('align')).toBe(align);
                expect(second.style.verticalAlign).toBe('');
            });
        });
    });

    [
        'baseline',
        'text-top',
        'text-bottom',
        'top',
        'middle',
        'bottom',
        'sub',
        'super',
        'initial',
        'inherit',
        'unset',
        '3px',
        '-2pt',
        '25%',
    ].forEach(align => {
        it(`preserves explicit CSS ${align} ahead of the legacy attribute`, () => {
            const root = document.createElement('div');
            const image = document.createElement('img');

            image.setAttribute('align', 'absmiddle');
            image.style.verticalAlign = align;
            root.appendChild(image);

            const result = roundtrip(roundtrip(root, true), true).querySelector('img')!;

            expect(result.style.verticalAlign).toBe(image.style.verticalAlign);
            expect(result.getAttribute('align')).toBeNull();
        });
    });

    it('does not invent alignment, except the existing WordLikeStyles default', () => {
        const root = document.createElement('div');
        root.appendChild(document.createElement('img'));

        expect(roundtrip(root).querySelector('img')!.style.verticalAlign).toBe('');
        expect(roundtrip(root, true).querySelector('img')!.style.verticalAlign).toBe('middle');
    });

    it('keeps legacy left/right float separate from vertical alignment', () => {
        ['left', 'right'].forEach(align => {
            const root = document.createElement('div');
            const image = document.createElement('img');
            image.setAttribute('align', align);
            root.appendChild(image);

            const result = roundtrip(root).querySelector('img')!;
            expect(result.style.cssFloat).toBe(align);
            expect(result.style.verticalAlign).toBe('');
            expect(result.getAttribute('align')).toBeNull();
        });
    });

    it('does not superscript an explicitly aligned image twice', () => {
        const root = document.createElement('div');
        const paragraph = document.createElement('p');
        paragraph.style.fontSize = '24pt';
        const image = document.createElement('img');
        image.style.cssText = 'font-size:smaller;vertical-align:super';
        paragraph.appendChild(image);
        root.appendChild(paragraph);

        const result = roundtrip(root);
        expect(result.querySelector('sup')).toBeNull();
        expect(result.querySelector('img')!.style.verticalAlign).toBe('super');
        expect(result.querySelector('img')!.parentElement!.style.fontSize).toBe('26.67px');
    });

    it('retains surrounding superscript independently of local image alignment', () => {
        const root = document.createElement('div');
        const sup = document.createElement('sup');
        const image = document.createElement('img');
        image.style.verticalAlign = 'baseline';
        sup.appendChild(image);
        root.appendChild(sup);

        const result = roundtrip(root);
        expect(result.querySelectorAll('sup').length).toBe(1);
        expect(result.querySelector('sup img')!.getAttribute('style')).toBe(
            'vertical-align: baseline;'
        );
    });
});
