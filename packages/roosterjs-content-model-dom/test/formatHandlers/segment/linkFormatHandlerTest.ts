import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { defaultHTMLStyleMap } from '../../../lib/config/defaultHTMLStyleMap';
import { DomToModelContext, LinkFormat, ModelToDomContext } from 'roosterjs-content-model-types';
import { linkFormatHandler } from '../../../lib/formatHandlers/segment/linkFormatHandler';

describe('linkFormatHandler.parse', () => {
    let context: DomToModelContext;
    let format: LinkFormat;

    beforeEach(() => {
        context = createDomToModelContext();
        format = {};
    });

    it('Not a link', () => {
        let div = document.createElement('div');

        div.setAttribute('href', '/test');

        linkFormatHandler.parse(format, div, context, defaultHTMLStyleMap.a!);

        expect(format).toEqual({});
    });

    it('Simple link', () => {
        let a = document.createElement('a');

        a.href = '/test';

        linkFormatHandler.parse(format, a, context, defaultHTMLStyleMap.a!);

        expect(format).toEqual({
            href: '/test',
        });
    });

    it('Link with more attributes', () => {
        let a = document.createElement('a');

        a.href = '/test';
        a.title = 'title';
        a.id = 'id';
        a.className = 'class';
        a.rel = 'rel';
        a.target = 'target';
        a.name = 'name';

        linkFormatHandler.parse(format, a, context, defaultHTMLStyleMap.a!);

        expect(format).toEqual({
            anchorClass: 'class',
            anchorId: 'id',
            anchorTitle: 'title',
            href: '/test',
            relationship: 'rel',
            target: 'target',
            name: 'name',
        });
    });

    it('Anchor', () => {
        let a = document.createElement('a');

        a.name = 'name';

        linkFormatHandler.parse(format, a, context, defaultHTMLStyleMap.a!);

        expect(format).toEqual({
            name: 'name',
        });
    });

    it('distinguishes empty from absent title', () => {
        const a = document.createElement('a');
        a.href = '/test';
        a.setAttribute('title', '');
        linkFormatHandler.parse(format, a, context, defaultHTMLStyleMap.a!);
        expect(format).toEqual({ href: '/test', anchorTitle: '' });
    });

    it('isolates nested title parsing from anchor identity attributes', () => {
        const span = document.createElement('span');
        span.setAttribute('title', '');
        span.setAttribute('href', '/wrong');
        span.setAttribute('target', '_self');
        format = { href: '/test', target: '_blank', name: 'original', anchorTitle: 'Outer' };
        linkFormatHandler.parse(format, span, context, {});
        expect(format).toEqual({
            href: '/test',
            target: '_blank',
            name: 'original',
            anchorTitle: '',
        });
        span.removeAttribute('title');
        linkFormatHandler.parse(format, span, context, {});
        expect(format.anchorTitle).toBe('');
    });

    it('does not turn a nonlink title into link metadata', () => {
        const span = document.createElement('span');
        span.title = 'Unlinked';
        linkFormatHandler.parse(format, span, context, {});
        expect(format).toEqual({});
    });
});

describe('linkFormatHandler.apply', () => {
    let format: LinkFormat;
    let context: ModelToDomContext;

    beforeEach(() => {
        format = {};
        context = createModelToDomContext();
    });

    it('emits an explicit empty title only on a real link', () => {
        const a = document.createElement('a');
        linkFormatHandler.apply({ href: '/test', anchorTitle: '' }, a, context);
        expect(a.getAttribute('title')).toBe('');
        const titleOnly = document.createElement('a');
        linkFormatHandler.apply({ anchorTitle: '' }, titleOnly, context);
        expect(titleOnly.hasAttribute('title')).toBeFalse();
    });

    it('Not a link', () => {
        format.href = '/test';
        const div = document.createElement('div');
        div.innerHTML = 'test';

        linkFormatHandler.apply(format, div, context);

        expect(div.outerHTML).toEqual('<div>test</div>');
    });

    it('Simple link', () => {
        format.href = '/test';
        const a = document.createElement('a');
        a.innerHTML = 'test';

        linkFormatHandler.apply(format, a, context);

        expect(a.outerHTML).toEqual('<a href="/test">test</a>');
    });

    it('Link with attributes', () => {
        format.href = '/test';
        format.anchorClass = 'class';
        format.anchorId = 'id';
        format.anchorTitle = 'title';
        format.relationship = 'rel';
        format.target = 'target';
        format.name = 'name';

        const a = document.createElement('a');
        a.innerHTML = 'test';

        linkFormatHandler.apply(format, a, context);

        expect(a.outerHTML).toEqual(
            '<a href="/test" name="name" target="target" id="id" class="class" title="title" rel="rel">test</a>'
        );
    });

    it('Anchor', () => {
        format.name = 'name';

        const a = document.createElement('a');
        a.innerHTML = 'test';

        linkFormatHandler.apply(format, a, context);

        expect(a.outerHTML).toEqual('<a name="name">test</a>');
    });
});
