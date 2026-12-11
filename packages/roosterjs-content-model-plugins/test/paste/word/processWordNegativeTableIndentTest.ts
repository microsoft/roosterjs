import { createDomToModelContext } from 'roosterjs-content-model-dom';
import { wordNegativeTableIndentClipboard } from '../e2e/htmlTemplates/wordNegativeTableIndentClipboard';
import { wordTableParser } from '../../../lib/paste/parsers/wordTableParser';
import type { ContentModelTableFormat } from 'roosterjs-content-model-types';

describe('Word negative table indentation', () => {
    let table: HTMLTableElement;
    let format: ContentModelTableFormat;

    beforeEach(() => {
        const doc = new DOMParser().parseFromString(
            wordNegativeTableIndentClipboard.rawHtml,
            'text/html'
        );

        table = doc.querySelector('table')!;
        format = { marginLeft: '-24px' };
    });

    it('preserves explicit negative indentation from the canonical clipboard', () => {
        wordTableParser(format, table, createDomToModelContext(), {});

        expect(format.marginLeft).toBe('-24px');
    });

    it('preserves the parsed model value rather than replacing it with source CSS', () => {
        table.style.marginLeft = '-18pt';
        wordTableParser(format, table, createDomToModelContext(), {});

        expect(format.marginLeft).toBe('-24px');
    });

    it('does not use a default style as evidence of explicit indentation', () => {
        table.removeAttribute('style');
        wordTableParser(format, table, createDomToModelContext(), { marginLeft: '-24px' });

        expect(format.marginLeft).toBeUndefined();
    });

    ['0px', '12px'].forEach(margin => {
        it('removes a negative model margin when the source margin is ' + margin, () => {
            table.style.marginLeft = margin;
            wordTableParser(format, table, createDomToModelContext(), {});

            expect(format.marginLeft).toBeUndefined();
        });
    });

    [
        { float: 'left', align: '' },
        { float: 'right', align: '' },
        { float: '', align: 'left' },
        { float: '', align: 'right' },
        { float: 'right', align: 'center' },
        { float: 'none', align: 'left' },
        { float: 'left', align: 'right' },
        { float: 'right', align: 'left' },
    ].forEach(({ float, align }) => {
        it('cleans floating indentation for float=' + float + ', align=' + align, () => {
            table.style.cssFloat = float;
            table.setAttribute('align', align);
            format.htmlAlign = align == 'right' ? 'end' : align == 'center' ? 'center' : 'start';
            const expectedAlign = format.htmlAlign == 'center' ? undefined : format.htmlAlign;

            wordTableParser(format, table, createDomToModelContext(), {});

            expect(format.marginLeft).toBeUndefined();
            expect(format.htmlAlign).toBe(expectedAlign);
        });
    });

    it('keeps negative nonfloating indentation while normalizing center alignment', () => {
        table.setAttribute('align', 'center');
        table.style.cssFloat = 'none';
        format.htmlAlign = 'center';
        wordTableParser(format, table, createDomToModelContext(), {});

        expect(format.marginLeft).toBe('-24px');
        expect(format.htmlAlign).toBeUndefined();
    });
});
