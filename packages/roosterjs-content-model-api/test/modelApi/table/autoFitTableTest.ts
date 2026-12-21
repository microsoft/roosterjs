import { autoFitTable } from '../../../lib/modelApi/table/autoFitTable';
import { createTable, createTableCell } from 'roosterjs-content-model-dom';
import type { ContentModelTable } from 'roosterjs-content-model-types';

describe('autoFitTable', () => {
    let table: ContentModelTable;

    beforeEach(() => {
        table = createTable(1, { width: '80%', minWidth: '500px', maxWidth: '600px' });
        table.widths = [50, 150];
        table.rows[0].cells = [createTableCell(), createTableCell()];
        table.rows[0].cells[0].format = {
            width: '25%',
            minWidth: '120px',
            maxWidth: '200px',
            wordBreak: 'break-all',
        };
        table.rows[0].cells[0].cachedElement = document.createElement('td');
    });

    it('releases column constraints for content sizing without losing measurements', () => {
        autoFitTable(table, 'autoFitContents');

        expect(table.format).toEqual({
            width: 'auto',
            tableLayout: 'auto',
            tableAutoFit: 'contents',
            maxWidth: '100%',
        });
        expect(table.widths).toEqual([50, 150]);
        expect(table.rows[0].cells[0].format).toEqual({
            useBorderBox: true,
            wordBreak: 'normal',
            overflowWrap: 'normal',
        });
        expect(table.rows[0].cells[0].cachedElement).toBeUndefined();
    });

    it('fills the container while retaining the measured column proportions', () => {
        autoFitTable(table, 'autoFitWindow');

        expect(table.format).toEqual({
            width: '100%',
            tableLayout: 'fixed',
            tableAutoFit: 'window',
        });
        expect(table.widths).toEqual([50, 150]);
    });

    it('locks the measured widths when switching from window to fixed', () => {
        autoFitTable(table, 'autoFitWindow');
        autoFitTable(table, 'fixedColumnWidth');

        expect(table.format).toEqual({
            width: '200px',
            tableLayout: 'fixed',
            tableAutoFit: 'fixed',
        });
        expect(table.widths).toEqual([50, 150]);
    });
});
