import { createDomToModelContextForSanitizing } from '../../lib/command/createModelFromHtml/createDomToModelContextForSanitizing';
import type { WordBreakFormat } from 'roosterjs-content-model-types';

describe('paste word-break format parser', () => {
    it('does not restore a rejected default or erase an inherited policy', () => {
        const context = createDomToModelContextForSanitizing(document, undefined, undefined, {
            styleSanitizers: { 'word-break': false },
        });
        const format: WordBreakFormat = { wordBreak: 'keep-all' };
        context.formatParsers.block.forEach(parser =>
            parser?.(format, document.createElement('p'), context, { wordBreak: 'normal' })
        );
        expect(format.wordBreak).toBe('keep-all');
    });

    it('rejects invalid sanitizer replacements without restoring source CSS', () => {
        const context = createDomToModelContextForSanitizing(document, undefined, undefined, {
            styleSanitizers: { 'word-break': () => 'normal;color:red' },
        });
        const paragraph = document.createElement('p');
        paragraph.style.wordBreak = 'break-all';
        const format: WordBreakFormat = {};
        context.formatParsers.block.forEach(parser =>
            parser?.(format, paragraph, context, { wordBreak: 'keep-all' })
        );
        expect(format.wordBreak).toBeUndefined();
        expect(paragraph.style.wordBreak).toBe('break-all');
        expect(paragraph.style.color).toBe('');
    });

    it('sanitizes a default value and retains explicit normal on cells', () => {
        const context = createDomToModelContextForSanitizing(document, undefined, undefined, {
            styleSanitizers: {
                'word-break': (value, tag) =>
                    value == 'keep-all' && tag == 'td' ? 'normal' : null,
            },
        });
        const format: WordBreakFormat = {};
        context.formatParsers.tableCell.forEach(parser =>
            parser?.(format, document.createElement('td'), context, { wordBreak: 'keep-all' })
        );
        expect(format.wordBreak).toBe('normal');
    });
});
