import { createDomToModelContext } from 'roosterjs-content-model-dom';
import { createWordImageSpacingParser } from '../../../lib/paste/WordDesktop/createWordImageSpacingParser';
import type {
    ContentModelImageFormat,
    DomToModelOptionForSanitizing,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('createWordImageSpacingParser', () => {
    function parse(
        html: string,
        format: ContentModelImageFormat = {},
        options: Partial<DomToModelOptionForSanitizing> = {}
    ) {
        const container = document.createElement('div');
        container.innerHTML = html;
        const element = container.firstElementChild as HTMLElement;
        const before = element.outerHTML;
        createWordImageSpacingParser(options)(format, element, createDomToModelContext(), {});
        expect(element.outerHTML).toBe(before);
        return format;
    }

    it('reuses existing physical fields without modifying source MSO metadata', () => {
        expect(
            parse(
                '<img hspace="12" vspace="8" style="mso-test:\'First;Second\';mso-wrap-distance-left:7pt">',
                { width: '80px', height: '40px', float: 'left' }
            )
        ).toEqual({
            width: '80px',
            height: '40px',
            float: 'left',
            marginLeft: '12px',
            marginRight: '12px',
            marginTop: '8px',
            marginBottom: '8px',
        });
    });

    it('never overwrites parsed values including explicit zero', () => {
        expect(
            parse('<img hspace="12" vspace="8">', { marginLeft: '0px', marginTop: '3pt' })
        ).toEqual({
            marginLeft: '0px',
            marginRight: '12px',
            marginTop: '3pt',
            marginBottom: '8px',
        });
    });

    it('never restores CSS removed by a prior parser through legacy attributes', () => {
        expect(parse('<img hspace="12" vspace="8" style="margin-left:4px;margin-top:0">')).toEqual({
            marginRight: '12px',
            marginBottom: '8px',
        });
        expect(parse('<img hspace="12" vspace="8" style="margin:3px">')).toEqual({});
    });

    it('respects inline and block logical side authority independently', () => {
        expect(
            parse('<img hspace="12" vspace="8" style="margin-inline-start:0;margin-block-end:3px">')
        ).toEqual({ marginRight: '12px', marginTop: '8px' });
    });

    it('respects RTL logical authority without trying to fix existing logical parsing', () => {
        expect(parse('<img hspace="12" style="direction:rtl;margin-inline-start:0">')).toEqual({
            marginLeft: '12px',
        });
    });

    it('respects vertical writing-mode logical authority on physical axes', () => {
        expect(
            parse(
                '<img hspace="12" vspace="8" style="writing-mode:vertical-rl;margin-inline-start:0;margin-block-start:4px">'
            )
        ).toEqual({ marginLeft: '12px', marginBottom: '8px' });
    });

    it('respects logical authority in an inherited vertical writing mode', () => {
        const parent = document.createElement('div');
        parent.style.writingMode = 'vertical-rl';
        const image = document.createElement('img');
        image.setAttribute('hspace', '12');
        image.setAttribute('vspace', '8');
        image.style.cssText = 'writing-mode:inherit;margin-inline-start:0;margin-block-start:4px';
        parent.appendChild(image);
        const format: ContentModelImageFormat = {};
        createWordImageSpacingParser({})(format, image, createDomToModelContext(), {});
        expect(format).toEqual({ marginLeft: '12px', marginBottom: '8px' });
        expect(image.style.writingMode).toBe('inherit');
    });

    it('honors all reset authority and ignores non-images and absent attributes', () => {
        expect(parse('<img hspace="12" vspace="8" style="all:initial">')).toEqual({});
        expect(parse('<span hspace="12" vspace="8"></span>')).toEqual({});
        expect(parse('<img>')).toEqual({});
    });

    it('retains the native reflected integer range instead of unsigned wraparound', () => {
        expect(parse('<img hspace="2147483648" vspace="4294967296">')).toEqual({
            marginLeft: '0px',
            marginRight: '0px',
            marginTop: '0px',
            marginBottom: '0px',
        });
        expect(parse('<img hspace="9px" vspace="2.5">')).toEqual({
            marginLeft: '9px',
            marginRight: '9px',
            marginTop: '2px',
            marginBottom: '2px',
        });
    });

    it('invokes live source and destination policies with IMG once per supplied value', () => {
        const attribute = jasmine.createSpy('source').and.returnValue('16');
        const shorthand = jasmine.createSpy('shorthand').and.returnValue('1px 2px 3px 4px');
        const left = jasmine.createSpy('left').and.returnValue('6px');
        const attributeSanitizers: Record<string, ValueSanitizer> = {};
        const styleSanitizers: Record<string, ValueSanitizer> = {};
        const options = { attributeSanitizers, styleSanitizers };
        const parser = createWordImageSpacingParser(options);
        attributeSanitizers.hspace = attribute;
        styleSanitizers.margin = shorthand;
        styleSanitizers['margin-left'] = left;
        const image = document.createElement('img');
        image.setAttribute('hspace', '12');
        const format: ContentModelImageFormat = {};
        parser(format, image, createDomToModelContext(), {});
        expect(format).toEqual({ marginLeft: '6px', marginRight: '2px' });
        expect(attribute.calls.allArgs()).toEqual([['12', 'IMG']]);
        expect(shorthand.calls.allArgs()).toEqual([['16px', 'IMG']]);
        expect(left.calls.allArgs()).toEqual([['4px', 'IMG']]);
    });

    it('does not resurrect rejected shorthand through a side transform', () => {
        expect(
            parse(
                '<img hspace="12">',
                {},
                {
                    styleSanitizers: { margin: false, 'margin-left': () => '8px' },
                }
            )
        ).toEqual({});
    });

    it('honors a source transform on an explicitly empty attribute but not an absent one', () => {
        const source = jasmine.createSpy('source').and.returnValue('12');
        expect(
            parse(
                '<img hspace="">',
                {},
                {
                    attributeSanitizers: { hspace: source, vspace: source },
                }
            )
        ).toEqual({ marginLeft: '12px', marginRight: '12px' });
        expect(source.calls.allArgs()).toEqual([['', 'IMG']]);
    });

    it('does not leak one axis shorthand into the other when CSS is rejected', () => {
        expect(
            parse(
                '<img hspace="12" vspace="8">',
                {},
                {
                    styleSanitizers: {
                        margin: value => (value == '12px' ? '3px' : 'invalid'),
                        'margin-left': () => 'invalid',
                    },
                }
            )
        ).toEqual({ marginRight: '3px' });
    });
});
