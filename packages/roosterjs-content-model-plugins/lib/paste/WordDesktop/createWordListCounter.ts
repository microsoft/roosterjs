import type { WordMetadata } from './WordMetadata';
import type { DomToModelOptionForSanitizing, ValueSanitizer } from 'roosterjs-content-model-types';

interface CounterState {
    values: number[];
    previousLevel: number;
}

/**
 * @internal
 */
export interface WordListCounter {
    next: (
        definition: string,
        instance: string,
        level: number
    ) => { number: number; sameInstance: boolean } | undefined;
    sanitizeStart: (value: number) => number | undefined;
}

/**
 * @internal
 */
export function createWordListCounter(
    metadata: Map<string, WordMetadata>,
    options: Partial<Pick<DomToModelOptionForSanitizing, 'styleSanitizers' | 'attributeSanitizers'>>
): WordListCounter {
    const definitions = new Map<string, (WordMetadata | undefined)[]>();
    const states = new Map<string, CounterState>();
    let previousInstance: string | undefined;

    metadata.forEach((value, name) => {
        const match = /^(l\d+):level([1-9])$/.exec(name);

        if (match) {
            const levels = definitions.get(match[1]) || new Array<WordMetadata | undefined>(9);
            levels[parseInt(match[2]) - 1] = value;
            definitions.set(match[1], levels);
        }
    });

    const sanitize = (
        map: Record<string, ValueSanitizer> | undefined,
        name: string,
        value: string
    ) => {
        const policy =
            map && Object.prototype.hasOwnProperty.call(map, name) ? map[name] : undefined;

        return typeof policy == 'function' ? policy(value, 'OL') : policy === false ? null : value;
    };
    const parseNumber = (value: string | null): number | undefined => {
        const number = value && /^[+-]?\d+$/.test(value.trim()) ? Number(value) : NaN;

        return Number.isInteger(number) && number >= -0x80000000 && number <= 0x7fffffff
            ? number
            : undefined;
    };

    return {
        next: (definition, instance, level) => {
            const key = definition + ':' + instance;
            const sameInstance = key == previousInstance;
            previousInstance = key;
            const levels = definitions.get(definition);
            const current = level - 1;

            if (
                !Number.isInteger(current) ||
                current < 0 ||
                current >= 9 ||
                !levels?.some(value => value?.['mso-level-reset-level'])
            ) {
                return undefined;
            }

            const starts = Array.from({ length: 9 }, (_, index) => {
                const raw = levels[index]?.['mso-level-start-at'] || '1';
                return (
                    parseNumber(sanitize(options.styleSanitizers, 'mso-level-start-at', raw)) ?? 1
                );
            });
            const custom = new Array<boolean>(9).fill(false);
            const limits = Array.from({ length: 9 }, (_, index) => {
                const raw = levels[index]?.['mso-level-reset-level'];
                const value =
                    raw && sanitize(options.styleSanitizers, 'mso-level-reset-level', raw);
                const match = value && /^level([1-9])$/i.exec(value.trim());
                const limit = match ? parseInt(match[1]) - 1 : index;

                custom[index] = limit < index;
                return custom[index] ? limit : index;
            });
            let state = states.get(key);

            if (!state) {
                state = { values: starts.map(value => value - 1), previousLevel: -1 };
                states.set(key, state);
            }

            for (let index = current + 1; index < 9; index++) {
                if (limits[index] > current) {
                    state.values[index] = starts[index] - 1;
                }
            }

            for (let index = state.previousLevel + 1; index < current; index++) {
                if (limits[index] > state.previousLevel) {
                    state.values[index] = starts[index];
                }
            }

            state.values[current]++;
            state.previousLevel = current;

            return custom[current] ? { number: state.values[current], sameInstance } : undefined;
        },
        sanitizeStart: value =>
            parseNumber(sanitize(options.attributeSanitizers, 'start', value.toString())),
    };
}
