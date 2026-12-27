const { compareApis, reviewChanges, checkVersions } = require('../apiCompatibility');

describe('weeklyRelease API compatibility', () => {
    const ts = window.ts;
    const lib = `
        interface Array<T> { length: number; [n: number]: T; }
        interface Boolean {}
        interface CallableFunction {}
        interface Function {}
        interface IArguments {}
        interface NewableFunction {}
        interface Number {}
        interface Object {}
        interface RegExp {}
        interface String {}
        type ConstructorParameters<T extends abstract new (...args: any) => any> =
            T extends abstract new (...args: infer P) => any ? P : never;
        type InstanceType<T extends abstract new (...args: any) => any> =
            T extends abstract new (...args: any) => infer R ? R : any;
    `;
    const host = {
        getCurrentDirectory: () => '/workspace',
        getCanonicalFileName: file => file,
        getDefaultLibFileName: () => '/lib.d.ts',
        useCaseSensitiveFileNames: () => true,
        getNewLine: () => '\n',
        directoryExists: () => false,
        fileExists: file => file === '/lib.d.ts',
        readFile: file => (file === '/lib.d.ts' ? lib : undefined),
        getSourceFile: (file, version) =>
            file === '/lib.d.ts' ? ts.createSourceFile(file, lib, version, true) : undefined,
        writeFile: () => {},
    };

    function compare(before, after, extraBefore = {}, extraAfter = {}) {
        return compareApis(
            ts,
            { 'example/lib/index.d.ts': before, ...extraBefore },
            { 'example/lib/index.d.ts': after, ...extraAfter },
            host,
            { target: ts.ScriptTarget.ES5, module: ts.ModuleKind.CommonJS }
        );
    }

    it('accepts optional parameters, generic functions, and widened input types', () => {
        const types = `
            interface Base { value: string; }
            interface Derived extends Base { extra: string; }
        `;
        const changes = compare(
            types + 'export declare function run<T extends Base>(input: Derived, value: T): T;',
            types +
                'export declare function run<T extends Base>(input: Base, value: T, option?: string): T;'
        );
        expect(changes.length).toBe(1);
        expect(changes[0].breaking).toBe(false);
    });

    it('ignores local exports and @internal functions, including re-exports', () => {
        expect(
            compare(
                'export { hidden } from "./helper"; export declare function run(): void;',
                'export { hidden } from "./helper"; export declare function run(): void;',
                {
                    'example/lib/helper.d.ts': `
                        /** @internal */ export declare function hidden(value: string): void;
                        export declare function local(value: string): void;
                    `,
                },
                {
                    'example/lib/helper.d.ts': `
                        /** @internal */ export declare function hidden(value: number, extra: boolean): string;
                        export declare function local(): number;
                    `,
                }
            )
        ).toEqual([]);
    });

    it('ignores changed and removed internal methods on a public interface', () => {
        expect(
            compare(
                'export interface Editor { run(): void;\n /** @internal */\n hidden(value: string): void; }',
                'export interface Editor { run(): void; }'
            )
        ).toEqual([]);
    });

    it('rejects removed exports, required parameters, narrowed inputs, and widened outputs', () => {
        [
            ['export declare function run(): void;', 'export {};'],
            [
                'export declare function run(): void;',
                'export declare function run(value: string): void;',
            ],
            [
                'export declare function run(value: string | number): void;',
                'export declare function run(value: string): void;',
            ],
            [
                'export declare function run(): string;',
                'export declare function run(): string | number;',
            ],
        ].forEach(([before, after]) => {
            const changes = compare(before, after);
            expect(changes.length).toBe(1);
            expect(changes[0].breaking).toBe(true);
        });
    });

    it('checks referenced types even when the public signature text is unchanged', () => {
        const api =
            'import { Input } from "./input"; export declare function run(value: Input): void;';
        const changes = compare(
            api,
            api,
            { 'example/lib/input.d.ts': 'export interface Input { value: string; }' },
            {
                'example/lib/input.d.ts':
                    'export interface Input { value: string; required: number; }',
            }
        );
        expect(changes.length).toBe(1);
        expect(changes[0].breaking).toBe(true);
        expect(
            compare(
                'export declare function run(value: import("./input").Input): void;',
                'export declare function run(value: import("./input").Input): void;',
                { 'example/lib/input.d.ts': 'export interface Input { value: string; }' },
                {
                    'example/lib/input.d.ts':
                        'export interface Input { value: string; required: number; }',
                }
            )[0].breaking
        ).toBe(true);
    });

    it('checks exported interfaces in both consumer and implementer directions', () => {
        expect(
            compare(
                'export interface Input<T> { value: T; }',
                'export interface Input<T> { value: T; optional?: string; }'
            )[0].breaking
        ).toBe(false);
        expect(
            compare(
                'export interface Input<T> { value: T; }',
                'export interface Input<T> { value: T; required: string; }'
            )[0].breaking
        ).toBe(true);
        expect(
            compare('export type Value = string;', 'export type Value = string | number;')[0]
                .breaking
        ).toBe(true);
    });

    it('preserves overloads and generic constraints', () => {
        expect(
            compare(
                'export declare function run(value: string): string; export declare function run(value: number): number;',
                'export declare function run(value: string): string;'
            )[0].breaking
        ).toBe(true);
        expect(
            compare(
                'export declare function run<T>(value: T): T;',
                'export declare function run<T extends string>(value: T): T;'
            )[0].breaking
        ).toBe(true);
    });

    it('does not let method bivariance hide narrowed public inputs', () => {
        expect(
            compare(
                'export interface Editor { run(value: string | number): void; }',
                'export interface Editor { run(value: string): void; }'
            )[0].breaking
        ).toBe(true);
        expect(
            compare(
                'export interface Editor { run(value: string): string; run(value: number): number; }',
                'export interface Editor { run(value: string): string; }'
            )[0].breaking
        ).toBe(true);
    });

    it('does not reject existing bivariant inheritance when adding an optional parameter', () => {
        const base = 'declare class Base { run(value: string | number): void; }';
        expect(
            compare(
                base + 'export declare class Editor extends Base { run(value: string): void; }',
                base +
                    'export declare class Editor extends Base { run(value: string, optional?: boolean): void; }'
            )[0].breaking
        ).toBe(false);
    });

    it('fails explicitly on invalid declarations rather than comparing compiler error types', () => {
        expect(() =>
            compare(
                'export declare function run(): MissingType;',
                'export declare function run(): string;'
            )
        ).toThrow();
    });

    it('compares public class members and constructors without private-member identity', () => {
        expect(
            compare(
                'export declare class Editor { private state; run(value: string): void; }',
                'export declare class Editor { private state; run(value: string, optional?: boolean): void; }'
            )[0].breaking
        ).toBe(false);
        expect(
            compare(
                'export declare class Editor { constructor(); run(): void; }',
                'export declare class Editor { constructor(required: string); run(): void; }'
            )[0].breaking
        ).toBe(true);
    });

    it('accepts only exceptions matching the exact API and before/after evidence', () => {
        const changes = compare('export declare function run(): void;', 'export {};');
        const hash = value => (value.includes('another') ? 'b'.repeat(64) : 'a'.repeat(64));
        const reviewed = reviewChanges(changes, [], hash);
        expect(reviewed[0].accepted).toBe(false);
        const exceptions = [{ id: reviewed[0].id, reason: 'Reviewed: unused API.' }];
        expect(reviewChanges(changes, exceptions, hash)[0].accepted).toBe(true);
        expect(
            reviewChanges([{ ...changes[0], after: 'another signature' }], exceptions, hash)[0]
                .accepted
        ).toBe(false);
        expect(() => reviewChanges(changes, [{ id: reviewed[0].id, reason: '' }], hash)).toThrow();
    });

    it('blocks numeric major increases and override changes, but allows minor and placeholders', () => {
        const baseline = { main: '9.56.0', overrides: {} };
        expect(checkVersions(baseline, { main: '10.0.0' }, ['main']).length).toBe(1);
        expect(checkVersions(baseline, { main: '9.57.0' }, ['main'])).toEqual([]);
        expect(checkVersions(baseline, { main: '0.0.0' }, ['main'])).toEqual([]);
        expect(checkVersions(baseline, { main: '9.57.0-rc' }, ['main']).length).toBe(1);
        expect(
            checkVersions(baseline, { main: '9.57.0', overrides: { example: '10.0.0' } }, ['main'])
                .length
        ).toBe(1);
    });
});
