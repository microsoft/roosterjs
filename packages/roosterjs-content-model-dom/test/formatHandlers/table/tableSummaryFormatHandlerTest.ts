import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { tableSummaryFormatHandler } from '../../../lib/formatHandlers/table/tableSummaryFormatHandler';
import type { TableSummaryFormat } from 'roosterjs-content-model-types';

describe('tableSummaryFormatHandler', () => {
    [undefined, '', '<img src=x onerror=alert(1)> & "totals"'].forEach(summary => {
        it('parses a supplied summary without changing its value: ' + summary, () => {
            const table = document.createElement('table');
            const format: TableSummaryFormat = {};

            if (summary !== undefined) {
                table.setAttribute('summary', summary);
            }

            tableSummaryFormatHandler.parse(format, table, createDomToModelContext(), {});

            expect(format).toEqual(summary === undefined ? {} : { summary });
        });

        it('applies only the supplied summary as plain text: ' + summary, () => {
            const table = document.createElement('table');
            table.style.backgroundColor = 'yellow';
            table.title = 'Existing title';

            tableSummaryFormatHandler.apply({ summary }, table, createModelToDomContext());

            expect(table.getAttribute('summary')).toBe(summary === undefined ? null : summary);
            expect(table.children.length).toBe(0);
            expect(table.title).toBe('Existing title');
            expect(table.style.backgroundColor).toBe('yellow');
        });
    });
});
