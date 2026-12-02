import { createWordListCounter } from '../../../lib/paste/WordDesktop/createWordListCounter';
import { getStyleMetadata } from '../../../lib/paste/WordDesktop/getStyleMetadata';
import type { ValueSanitizer } from 'roosterjs-content-model-types';

describe('createWordListCounter', () => {
    const metadata = (reset = 'level1', start = '1', thirdReset = '') =>
        getStyleMetadata(`<style>
        @list l0:level1 {mso-level-number-format:decimal;}
        @list l0:level2 {mso-level-start-at:${start};mso-level-reset-level:${reset};}
        @list l0:level3 {mso-level-reset-level:${thirdReset};}
        </style>`);

    it('continues a supplied no-restart level across parent paragraphs', () => {
        const counter = createWordListCounter(metadata(), {});

        counter.next('l0', 'lfo1', 1);
        expect(counter.next('l0', 'lfo1', 2)?.number).toBe(1);
        expect(counter.next('l0', 'lfo1', 2)?.number).toBe(2);
        counter.next('l0', 'lfo1', 1);
        expect(counter.next('l0', 'lfo1', 2)?.number).toBe(3);
    });

    it('honors the selected higher-level reset boundary', () => {
        const counter = createWordListCounter(metadata('', '1', 'level2'), {});

        counter.next('l0', 'lfo1', 1);
        counter.next('l0', 'lfo1', 2);
        expect(counter.next('l0', 'lfo1', 3)?.number).toBe(1);
        counter.next('l0', 'lfo1', 2);
        expect(counter.next('l0', 'lfo1', 3)?.number).toBe(2);
        counter.next('l0', 'lfo1', 1);
        counter.next('l0', 'lfo1', 2);
        expect(counter.next('l0', 'lfo1', 3)?.number).toBe(1);
    });

    it('retains supplied starts and separates override instances', () => {
        const counter = createWordListCounter(metadata('level1', '8'), {});

        counter.next('l0', 'lfo1', 1);
        expect(counter.next('l0', 'lfo1', 2)?.number).toBe(8);
        counter.next('l0', 'lfo2', 1);
        expect(counter.next('l0', 'lfo2', 2)?.number).toBe(8);
        const continued = counter.next('l0', 'lfo1', 2);
        expect(continued?.number).toBe(9);
        expect(continued?.sameInstance).toBeFalse();
    });

    it('handles a fragment beginning below its implicit parent', () => {
        const counter = createWordListCounter(metadata(), {});

        expect(counter.next('l0', 'lfo1', 2)?.number).toBe(1);
        counter.next('l0', 'lfo1', 1);
        expect(counter.next('l0', 'lfo1', 2)?.number).toBe(2);
    });

    ['none', 'level0', 'level2', 'level9'].forEach(reset => {
        it('leaves unsupported/default reset metadata unchanged: ' + reset, () => {
            const counter = createWordListCounter(metadata(reset), {});

            counter.next('l0', 'lfo1', 1);
            expect(counter.next('l0', 'lfo1', 2)).toBeUndefined();
            counter.next('l0', 'lfo1', 1);
            expect(counter.next('l0', 'lfo1', 2)).toBeUndefined();
        });
    });

    it('reads source policies attached after the factory is created', () => {
        const options: { styleSanitizers?: Record<string, ValueSanitizer> } = {};
        const counter = createWordListCounter(metadata(), options);
        options.styleSanitizers = { 'mso-level-reset-level': false };

        counter.next('l0', 'lfo1', 1);
        expect(counter.next('l0', 'lfo1', 2)).toBeUndefined();
    });

    it('validates source callback transformations before counting', () => {
        const counter = createWordListCounter(metadata('level2', '8'), {
            styleSanitizers: {
                'mso-level-reset-level': () => 'level1',
                'mso-level-start-at': value => (value == '8' ? '5' : value),
            },
        });

        counter.next('l0', 'lfo1', 1);
        expect(counter.next('l0', 'lfo1', 2)?.number).toBe(5);
        counter.next('l0', 'lfo1', 1);
        expect(counter.next('l0', 'lfo1', 2)?.number).toBe(6);
    });

    it('honors destination policies and rejects nonnumeric transformations', () => {
        const options: { attributeSanitizers?: Record<string, ValueSanitizer> } = {};
        const counter = createWordListCounter(metadata(), options);
        options.attributeSanitizers = { start: false };
        expect(counter.sanitizeStart(2)).toBeUndefined();
        options.attributeSanitizers = { start: () => '7' };
        expect(counter.sanitizeStart(2)).toBe(7);
        options.attributeSanitizers = { start: () => 'invalid' };
        expect(counter.sanitizeStart(2)).toBeUndefined();
    });
});
