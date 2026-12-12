import { createWordBodyLinkColorProcessor } from '../../../lib/paste/WordDesktop/createWordBodyLinkColorProcessor';
import type { DomToModelOptionForSanitizing } from 'roosterjs-content-model-types';

describe('createWordBodyLinkColorProcessor', () => {
    const domCreator = {
        htmlToDOM: (html: string) => new DOMParser().parseFromString(html, 'text/html'),
    };

    it('reads the real BODY rather than commented markup without changing other BODY formatting', () => {
        const process = createWordBodyLinkColorProcessor(
            '<!-- <body link="blue"> --><body link="#c00000" vlink="purple" bgcolor="yellow">',
            {},
            domCreator
        );
        const body = document.createElement('div');
        body.innerHTML = '<p>Ordinary</p><a href="#target">Link</a>';
        process(body);
        process(body.firstElementChild as HTMLElement);
        process(body.lastElementChild as HTMLElement);
        expect(body.getAttribute('style')).toBeNull();
        expect(body.firstElementChild!.getAttribute('style')).toBeNull();
        expect((body.lastElementChild as HTMLElement).style.color).toBe('rgb(192, 0, 0)');
    });

    [
        '<a name="bookmark"></a>',
        '<a href=""></a>',
        '<span>Text</span>',
        '<a href="#target" color="green"></a>',
    ].forEach(html => {
        it('leaves non-hyperlinks and explicit color attributes untouched: ' + html, () => {
            const container = document.createElement('div');
            container.innerHTML = html;
            const element = container.firstElementChild as HTMLElement;
            const original = element.outerHTML;
            createWordBodyLinkColorProcessor('<body link="red">', {}, domCreator)(element);
            expect(element.outerHTML).toBe(original);
        });
    });

    it('reads policy changes on a later invocation', () => {
        const options: Pick<
            DomToModelOptionForSanitizing,
            'attributeSanitizers' | 'styleSanitizers'
        > = { attributeSanitizers: {}, styleSanitizers: {} };
        const process = createWordBodyLinkColorProcessor('<body link="red">', options, domCreator);
        const link = document.createElement('a');
        link.href = '#target';
        options.attributeSanitizers.link = false;
        process(link);
        expect(link.style.color).toBe('');
        options.attributeSanitizers.link = () => 'green';
        options.styleSanitizers.color = () => 'purple';
        process(link);
        expect(link.style.color).toBe('purple');
    });

    [
        null,
        '',
        'not-a-color',
        'inherit',
        'currentColor',
        'var(--color)',
        'initial',
        'attr(data-color type(<color>))',
    ].forEach(value => {
        it('rejects invalid or contextual source transformations ' + value, () => {
            const link = document.createElement('a');
            link.href = '#target';
            const target = jasmine.createSpy('target').and.returnValue('red');
            createWordBodyLinkColorProcessor(
                '<body link="red">',
                {
                    attributeSanitizers: { link: () => value },
                    styleSanitizers: { color: target },
                },
                domCreator
            )(link);
            expect(link.style.color).toBe('');
            expect(target).not.toHaveBeenCalled();
        });
    });

    it('does not ask sanitizer callbacks to invent an absent source default', () => {
        const source = jasmine.createSpy('source').and.returnValue('red');
        const link = document.createElement('a');
        link.href = '#target';
        createWordBodyLinkColorProcessor(
            '<body vlink="purple">',
            { attributeSanitizers: { link: source } },
            domCreator
        )(link);
        expect(link.style.color).toBe('');
        expect(source).not.toHaveBeenCalled();
    });
});
