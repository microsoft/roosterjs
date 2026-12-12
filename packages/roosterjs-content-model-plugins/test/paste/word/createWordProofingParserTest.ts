import { createDomToModelContext } from 'roosterjs-content-model-dom';
import { createWordProofingParser } from '../../../lib/paste/WordDesktop/createWordProofingParser';
import type {
    DomToModelOptionForSanitizing,
    SpellCheckFormat,
} from 'roosterjs-content-model-types';

describe('createWordProofingParser', () => {
    const domCreator = {
        htmlToDOM: (html: string) => new DOMParser().parseFromString(html, 'text/html'),
    };

    it('preserves raw unrelated MSO metadata and inherits case-insensitive yes/no values', () => {
        const element = document.createElement('span');
        const style = "MSO-NO-PROOF: YES;mso-list:Ignore;mso-test:'First;Second'";
        element.setAttribute('style', style);
        const format: SpellCheckFormat = {};
        createWordProofingParser('', {})(format, element, createDomToModelContext(), {});
        expect(format).toEqual({ spellCheck: false });
        expect(element.getAttribute('style')).toBe(style);
    });

    it('does not fabricate absent metadata through source or destination transforms', () => {
        const style = jasmine.createSpy('style').and.returnValue('mso-no-proof:yes');
        const attribute = jasmine.createSpy('attribute').and.returnValue('false');
        const format: SpellCheckFormat = {};
        createWordProofingParser('', {
            attributeSanitizers: { style, spellcheck: attribute },
        })(format, document.createElement('span'), createDomToModelContext(), {});
        expect(format).toEqual({});
        expect(style).not.toHaveBeenCalled();
        expect(attribute).not.toHaveBeenCalled();
    });

    it('uses the editor DOMCreator and never recovers styles rejected there from raw HTML', () => {
        const format: SpellCheckFormat = {};
        const creator = {
            htmlToDOM: (html: string) => {
                const doc = domCreator.htmlToDOM(html);
                doc.querySelectorAll('style').forEach(style => style.remove());
                return doc;
            },
        };
        createWordProofingParser('<style>span{mso-no-proof:yes}</style>', {}, creator)(
            format,
            document.createElement('span'),
            createDomToModelContext(),
            {}
        );
        expect(format).toEqual({});
    });

    it('retains shared source order and gives inline native declarations priority', () => {
        const parser = createWordProofingParser(
            '<style>.Run{mso-no-proof:yes}span{mso-no-proof:no}</style>',
            {},
            domCreator
        );
        const element = document.createElement('span');
        element.className = 'Run';
        const format: SpellCheckFormat = {};
        parser(format, element, createDomToModelContext(), {});
        expect(format).toEqual({ spellCheck: true });
        element.setAttribute('style', 'mso-no-proof:yes');
        parser(format, element, createDomToModelContext(), {});
        expect(format).toEqual({ spellCheck: false });
    });

    it('reads live source property and destination attribute policies on every call', () => {
        const options: Pick<
            DomToModelOptionForSanitizing,
            'styleSanitizers' | 'attributeSanitizers'
        > = {
            styleSanitizers: {},
            attributeSanitizers: {},
        };
        const element = document.createElement('span');
        element.setAttribute('style', 'mso-no-proof:yes');
        const parser = createWordProofingParser('', options);
        const format: SpellCheckFormat = {};
        options.styleSanitizers['mso-no-proof'] = () => 'no';
        parser(format, element, createDomToModelContext(), {});
        expect(format).toEqual({ spellCheck: true });
        options.attributeSanitizers.spellcheck = () => 'false';
        parser(format, element, createDomToModelContext(), {});
        expect(format).toEqual({ spellCheck: false });
        options.styleSanitizers['mso-no-proof'] = false;
        const rejected: SpellCheckFormat = {};
        parser(rejected, element, createDomToModelContext(), {});
        expect(rejected).toEqual({});
    });
});
