import { ContentModelTableFormat, DomToModelContext } from 'roosterjs-content-model-types';
import { wordTableParser } from '../../../lib/paste/parsers/wordTableParser';
import { createWordTableLayoutProcessor } from '../../../lib/paste/WordDesktop/createWordTableLayoutProcessor';
import type { DomToModelOptionForSanitizing } from 'roosterjs-content-model-types';

describe('wordTableParser', () => {
    it('projects native layout without discarding other Word declarations', () => {
        const table = document.createElement('table');
        table.setAttribute('style', 'mso-table-layout-alt:fixed;mso-element:frame');
        createWordTableLayoutProcessor({})(table);
        expect(table.style.tableLayout).toBe('fixed');
        expect(table.getAttribute('style')).toContain('mso-element:frame');

        table.setAttribute('style', 'mso-table-layout-alt:AUTO');
        createWordTableLayoutProcessor({})(table);
        expect(table.style.tableLayout).toBe('auto');
    });

    it('preserves explicit layout, including reset, and ignores unsupported alternatives', () => {
        const table = document.createElement('table');
        table.setAttribute('style', 'table-layout:auto;mso-table-layout-alt:fixed');
        createWordTableLayoutProcessor({})(table);
        expect(table.style.tableLayout).toBe('auto');
        table.style.tableLayout = 'inherit';
        createWordTableLayoutProcessor({})(table);
        expect(table.style.tableLayout).toBe('inherit');

        table.setAttribute('style', 'mso-table-layout-alt:invalid');
        createWordTableLayoutProcessor({})(table);
        expect(table.style.tableLayout).toBe('');
    });

    ['mso-table-layout-alt', 'table-layout'].forEach(key => {
        it('honors late policy rejection for ' + key, () => {
            const options: Partial<Pick<DomToModelOptionForSanitizing, 'styleSanitizers'>> = {
                styleSanitizers: {},
            };
            const process = createWordTableLayoutProcessor(options);
            const table = document.createElement('table');
            table.setAttribute('style', 'mso-table-layout-alt:fixed');
            options.styleSanitizers![key] = false;
            process(table);
            expect(table.style.tableLayout).toBe('');
        });
    });

    it('honors destination policy transformations and rejects invalid transformed modes', () => {
        const table = document.createElement('table');
        table.setAttribute('style', 'mso-table-layout-alt:fixed');
        createWordTableLayoutProcessor({
            styleSanitizers: {
                'table-layout': (value, tag) => {
                    expect(value).toBe('fixed');
                    expect(tag).toBe('TABLE');
                    return 'auto';
                },
            },
        })(table);
        expect(table.style.tableLayout).toBe('auto');

        table.setAttribute('style', 'mso-table-layout-alt:fixed');
        createWordTableLayoutProcessor({ styleSanitizers: { 'table-layout': () => 'invalid' } })(
            table
        );
        expect(table.style.tableLayout).toBe('');
    });

    let format: ContentModelTableFormat;
    let element: HTMLElement;
    let context: DomToModelContext;
    let defaultStyle: Readonly<Partial<CSSStyleDeclaration>>;

    beforeEach(() => {
        format = {};
        element = document.createElement('table');
        context = {} as any;
        defaultStyle = {};
    });

    it('should remove marginLeft when it starts with negative value', () => {
        format.marginLeft = '-5px';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginLeft).toBeUndefined();
    });

    it('should remove marginLeft when it starts with negative number', () => {
        format.marginLeft = '-10.5px';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginLeft).toBeUndefined();
    });

    it('should not remove marginLeft when it is positive', () => {
        format.marginLeft = '5px';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginLeft).toBe('5px');
    });

    it('should not remove marginLeft when it is zero', () => {
        format.marginLeft = '0px';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginLeft).toBe('0px');
    });

    it('should remove htmlAlign property', () => {
        format.htmlAlign = 'center';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.htmlAlign).toBeUndefined();
    });

    it('should handle both negative marginLeft and htmlAlign together', () => {
        format.marginLeft = '-8px';
        format.htmlAlign = 'start';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginLeft).toBeUndefined();
        expect(format.htmlAlign).toBeUndefined();
    });

    it('should preserve other format properties', () => {
        format.marginTop = '10px';
        format.marginRight = '5px';
        format.marginLeft = '-3px';
        format.htmlAlign = 'end';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginTop).toBe('10px');
        expect(format.marginRight).toBe('5px');
        expect(format.marginLeft).toBeUndefined();
        expect(format.htmlAlign).toBeUndefined();
    });

    it('should handle undefined marginLeft', () => {
        format.htmlAlign = 'center';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginLeft).toBeUndefined();
        expect(format.htmlAlign).toBeUndefined();
    });

    it('should handle empty marginLeft string', () => {
        format.marginLeft = '';
        format.htmlAlign = 'center';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginLeft).toBe('');
        expect(format.htmlAlign).toBeUndefined();
    });

    it('should not affect format when no negative marginLeft or htmlAlign', () => {
        format.marginLeft = '5px';
        format.marginTop = '10px';
        wordTableParser(format, element, context, defaultStyle);
        expect(format.marginLeft).toBe('5px');
        expect(format.marginTop).toBe('10px');
    });
});
