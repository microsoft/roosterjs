import { createModelFromHtml } from '../../../lib/command/createModelFromHtml/createModelFromHtml';
import { DomToModelOptionForSanitizing } from 'roosterjs-content-model-types';
import {
    cloneModel,
    contentModelToDom,
    createDomToModelContext,
    createModelToDomContext,
    domToContentModel,
} from 'roosterjs-content-model-dom';

describe('image maps in sanitized HTML', () => {
    const map = `<map name="MicrosoftOfficeMap0">
        <area shape="rect" coords="0,0,200,120" href="https://example.invalid/a" alt="A">
        <area shape="circle" coords="300,60,40" href="https://example.invalid/b" alt="B">
        </map>`;
    const image = '<img src="image.png" usemap="#MicrosoftOfficeMap0">';

    function render(html: string, options?: Partial<DomToModelOptionForSanitizing>) {
        const model = createModelFromHtml(html, options);
        const root = document.createElement('div');
        contentModelToDom(
            document,
            root,
            cloneModel(model, { includeCachedElement: false }),
            createModelToDomContext()
        );
        return root;
    }

    function expectAssociation(root: HTMLElement) {
        const map = root.querySelector('map')!;
        expect(map.name).toBeTruthy();
        expect(root.querySelector('img')!.useMap).toBe('#' + map.name);
        expect(
            Array.from(map.areas).map(area => [area.shape, area.coords, area.href, area.alt])
        ).toEqual([
            ['rect', '0,0,200,120', 'https://example.invalid/a', 'A'],
            ['circle', '300,60,40', 'https://example.invalid/b', 'B'],
        ]);
    }

    [map + image, image + map].forEach(html => {
        it(
            'retains independently linked regions and survives an uncached DOM roundtrip: ' +
                (html.startsWith('<map') ? 'map first' : 'image first'),
            () => {
                const root = render(html);
                expectAssociation(root);

                const model = domToContentModel(root, createDomToModelContext());
                contentModelToDom(
                    document,
                    root,
                    cloneModel(model, { includeCachedElement: false }),
                    createModelToDomContext()
                );
                expectAssociation(root);
            }
        );
    });

    it('does not rebind a second paste to a first paste with the same Word map name', () => {
        const first = render(map + image);
        const second = render(map + image);
        const firstName = first.querySelector('map')!.name;
        const secondName = second.querySelector('map')!.name;
        expect(firstName).not.toBe(secondName);

        first.appendChild(second);
        expect(Array.from(first.querySelectorAll('img')).map(img => img.useMap)).toEqual([
            '#' + firstName,
            '#' + secondName,
        ]);
    });

    it('does not broadly enable name attributes on other elements', () => {
        const root = render('<span name="untrusted">Text</span>' + map + image);
        expect(root.querySelector('[name="untrusted"]')).toBeNull();
        expectAssociation(root);
    });

    ['name', 'usemap'].forEach(attribute => {
        it('honors explicit ' + attribute + ' rejection', () => {
            const root = render(map + image, { attributeSanitizers: { [attribute]: false } });
            expect(root.querySelector('img')!.getAttribute('usemap')).toBeNull();
            if (attribute == 'name') {
                expect(root.querySelector('map')!.getAttribute('name')).toBeNull();
            }
        });
    });

    it('honors name transformations and usemap callbacks without repeated name callbacks', () => {
        const name = jasmine.createSpy('name').and.callFake((value: string, tag: string) => {
            expect(tag).toBe('MAP');
            return 'approved-' + value;
        });
        const usemap = jasmine.createSpy('usemap').and.callFake((value: string, tag: string) => {
            expect(tag).toBe('IMG');
            return value;
        });
        const root = render(map + image, { attributeSanitizers: { name, usemap } });
        expect(root.querySelector('map')!.name).toMatch(/^approved-rooster-image-map-/);
        expectAssociation(root);
        expect(name).toHaveBeenCalledTimes(1);
        expect(usemap).toHaveBeenCalledTimes(1);
    });

    ['map', 'area'].forEach(tag => {
        it('honors explicit disallowed ' + tag + ' tags', () => {
            const root = render(map + image, { additionalDisallowedTags: [tag] });
            expect(root.querySelector(tag)).toBeNull();
        });
    });

    it('keeps unsafe hrefs and event attributes removed', () => {
        const root = render(
            `<map name="MicrosoftOfficeMap0" onclick="bad()">
            <area href="javascript:bad()" coords="0,0,10,10" onfocus="bad()"></map>` + image
        );
        expect(root.querySelector('[onclick], [onfocus], [href]')).toBeNull();
        expect(root.querySelector('img')!.useMap).toBe('#' + root.querySelector('map')!.name);
    });

    it('ignores external map references and does not add usemap to ordinary images', () => {
        const root = render(
            '<img src="a.png"><img src="b.png" usemap="https://example.invalid/#map">'
        );
        expect(root.querySelector('[usemap]')).toBeNull();
    });
});
