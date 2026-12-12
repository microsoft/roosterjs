import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { DomToModelContext, ModelToDomContext, SpacingFormat } from 'roosterjs-content-model-types';
import { tableSpacingFormatHandler } from '../../../lib/formatHandlers/table/tableSpacingFormatHandler';

describe('tableSpacingFormatHandler.parse', () => {
    let div: HTMLElement;
    let format: SpacingFormat;
    let context: DomToModelContext;

    beforeEach(() => {
        div = document.createElement('div');
        format = {};
        context = createDomToModelContext();
    });

    it('No value', () => {
        tableSpacingFormatHandler.parse(format, div, context, {});
        expect(format).toEqual({});
    });

    it('Collapsed border', () => {
        div.style.borderCollapse = 'collapse';
        tableSpacingFormatHandler.parse(format, div, context, {});
        expect(format).toEqual({ borderCollapse: true });
    });

    it('Non-collapsed border', () => {
        div.style.borderCollapse = 'separate';
        tableSpacingFormatHandler.parse(format, div, context, {});
        expect(format).toEqual({ borderSeparate: true });
    });

    ['4.4px', '6px 8px', '0px'].forEach(value => {
        it('roundtrips explicit spacing ' + value, () => {
            div.style.borderSpacing = value;
            tableSpacingFormatHandler.parse(format, div, context, {});
            expect(format.borderSpacing).toBe(value);
            const result = document.createElement('table');
            tableSpacingFormatHandler.apply(format, result, createModelToDomContext());
            expect(result.style.borderSpacing).toBe(value);
        });
    });
});

describe('tableSpacingFormatHandler.apply', () => {
    let div: HTMLElement;
    let format: SpacingFormat;
    let context: ModelToDomContext;

    beforeEach(() => {
        div = document.createElement('div');
        format = {};
        context = createModelToDomContext();
    });

    it('No value', () => {
        tableSpacingFormatHandler.apply(format, div, context);
        expect(div.outerHTML).toEqual('<div></div>');
    });

    it('Collapsed border', () => {
        format.borderCollapse = true;
        tableSpacingFormatHandler.apply(format, div, context);
        expect(div.outerHTML).toEqual(
            '<div style="border-collapse: collapse; border-spacing: 0px; box-sizing: border-box;"></div>'
        );
    });

    it('Separated border', () => {
        format.borderSeparate = true;
        tableSpacingFormatHandler.apply(format, div, context);
        expect(div.outerHTML).toEqual(
            '<div style="border-collapse: separate; border-spacing: 0px; box-sizing: border-box;"></div>'
        );
    });

    it('does not replace legacy spacing with zero when separated', () => {
        const table = document.createElement('table');
        tableSpacingFormatHandler.apply({ borderSeparate: true, cellSpacing: '4' }, table, context);
        expect(table.style.borderSpacing).toBe('');
        expect(table.style.borderCollapse).toBe('separate');
    });

    it('ignores stored spacing when collapsed', () => {
        tableSpacingFormatHandler.apply(
            { borderCollapse: true, borderSpacing: '6px 8px' },
            div,
            context
        );
        expect(div.style.borderSpacing).toBe('0px');
        expect(div.style.borderCollapse).toBe('collapse');
    });
});
