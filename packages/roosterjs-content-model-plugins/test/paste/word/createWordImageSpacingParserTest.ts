import { createDomToModelContext } from 'roosterjs-content-model-dom';
import { createWordImageSpacingParser } from '../../../lib/paste/WordDesktop/createWordImageSpacingParser';
import {
    ContentModelImageFormat,
    DomToModelOptionForSanitizing,
} from 'roosterjs-content-model-types';

describe('createWordImageSpacingParser', () => {
    function parse(
        html: string,
        format: ContentModelImageFormat = {},
        options: Partial<DomToModelOptionForSanitizing> = {}
    ) {
        const root = document.createElement('div');
        root.innerHTML = html;
        createWordImageSpacingParser(options)(
            format,
            root.firstElementChild as HTMLElement,
            createDomToModelContext(),
            {}
        );
        return format;
    }

    it('imports both physical axes, including zero, without altering unrelated formats', () => {
        expect(parse('<img hspace="9" vspace="0">', { width: '80px' })).toEqual({
            width: '80px',
            marginLeft: '9px',
            marginRight: '9px',
            marginTop: '0px',
            marginBottom: '0px',
        });
    });

    it('does not overwrite already parsed CSS or custom image margins', () => {
        const format = { marginLeft: '0px', marginTop: '2pt', marginBottom: '3px' };
        expect(parse('<img hspace="9" vspace="6">', format)).toEqual({
            marginLeft: '0px',
            marginRight: '9px',
            marginTop: '2pt',
            marginBottom: '3px',
        });
    });

    it('preserves the sides already populated by logical-margin parsing', () => {
        expect(
            parse('<img hspace="9" vspace="6">', { marginLeft: '0px', marginBottom: '3px' })
        ).toEqual({
            marginLeft: '0px',
            marginRight: '9px',
            marginTop: '6px',
            marginBottom: '3px',
        });
    });

    it('ignores absent, malformed and out-of-range values and non-images', () => {
        [
            '<img>',
            '<img hspace="" vspace="-1">',
            '<img hspace="9px" vspace="2.5">',
            '<img hspace="4294967296" vspace="Infinity">',
            '<span hspace="9" vspace="6"></span>',
        ].forEach(html => expect(parse(html)).withContext(html).toEqual({}));
    });

    it('honors source attribute rejection and independent destination side rejection', () => {
        expect(
            parse(
                '<img hspace="9" vspace="6">',
                {},
                {
                    attributeSanitizers: { hspace: false },
                    styleSanitizers: { 'margin-bottom': false },
                }
            )
        ).toEqual({ marginTop: '6px' });
        expect(
            parse(
                '<img hspace="9" vspace="6">',
                {},
                {
                    styleSanitizers: { margin: false },
                }
            )
        ).toEqual({});
    });

    it('honors transformations and rejects invalid destination CSS', () => {
        const hspace = jasmine.createSpy('hspace').and.callFake((value: string, tag: string) => {
            expect(value).toBe('9');
            expect(tag).toBe('IMG');
            return '12';
        });
        const left = jasmine.createSpy('left').and.callFake((value: string, tag: string) => {
            expect(value).toBe('12px');
            expect(tag).toBe('IMG');
            return '3pt';
        });
        expect(
            parse(
                '<img hspace="9" vspace="6">',
                {},
                {
                    attributeSanitizers: { hspace },
                    styleSanitizers: { 'margin-left': left, 'margin-top': () => 'not-a-length' },
                }
            )
        ).toEqual({ marginLeft: '3pt', marginRight: '12px', marginBottom: '6px' });
        expect(hspace).toHaveBeenCalledTimes(1);
        expect(left).toHaveBeenCalledTimes(1);
    });

    it('reads policies attached after the Word parser is created', () => {
        const options: Partial<DomToModelOptionForSanitizing> = {};
        const parser = createWordImageSpacingParser(options);
        options.attributeSanitizers = { hspace: () => null };
        const format: ContentModelImageFormat = {};
        const image = document.createElement('img');
        image.setAttribute('hspace', '9');
        parser(format, image, createDomToModelContext(), {});
        expect(format).toEqual({});
    });
});
