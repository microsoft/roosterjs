import { createDomToModelContext } from 'roosterjs-content-model-dom';
import { wordTableParser } from '../../../lib/paste/parsers/wordTableParser';
import type { ContentModelTableFormat } from 'roosterjs-content-model-types';

describe('Word floating table format', () => {
    const cases: ContentModelTableFormat[] = [
        { htmlAlign: 'start' },
        { htmlAlign: 'end', direction: 'rtl' },
    ];

    cases.forEach(original => {
        it('preserves the parsed ' + original.htmlAlign + ' alignment', () => {
            const format = { ...original };

            wordTableParser(format, document.createElement('table'), createDomToModelContext(), {});

            expect(format.htmlAlign).toBe(original.htmlAlign);
            expect(format.direction).toBe(original.direction);
        });
    });
});
