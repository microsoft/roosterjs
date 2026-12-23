import { autoFitTable } from '../../../lib/modelApi/table/autoFitTable';
import {
    contentModelToDom,
    createContentModelDocument,
    createModelToDomContext,
    createTable,
    createTableCell,
} from 'roosterjs-content-model-dom';
import type { ContentModelTable, ContentModelTableCell } from 'roosterjs-content-model-types';

describe('autoFitTable', () => {
    const keptCellFormat = {
        useBorderBox: true,
        wordBreak: 'break-all',
        verticalAlign: 'middle',
    } as const;
    let table: ContentModelTable;

    beforeEach(() => {
        table = createTable(2, {
            width: '400px',
            minWidth: '300px',
            maxWidth: '600px',
            height: '200px',
            tableLayout: 'auto',
            borderCollapse: true,
        });
        table.widths = [40, 100, 260];
        table.rows.forEach(row => {
            row.height = 60;
            row.cells = [createTableCell(), createTableCell(), createTableCell()];
            row.cells.forEach(cell => {
                cell.cachedElement = document.createElement('td');
                cell.format = {
                    width: '80px',
                    height: '60px',
                    minWidth: '20px',
                    maxWidth: '500px',
                    wordBreak: 'break-all',
                    verticalAlign: 'middle',
                };
            });
        });
    });

    function getCells() {
        return table.rows.reduce<ContentModelTableCell[]>(
            (cells, row) => cells.concat(row.cells),
            []
        );
    }

    it('autoFitContents removes table, column and cell sizes so columns fit their content', () => {
        autoFitTable(table, 'autoFitContents');

        expect(table.widths).toEqual([0, 0, 0]);
        expect(table.rows.map(row => row.height)).toEqual([0, 0]);
        expect(table.format).toEqual({ height: '200px', borderCollapse: true });
        getCells().forEach(cell => {
            expect(cell.cachedElement).toBeUndefined();
            expect(cell.format).toEqual(keptCellFormat);
        });
    });

    it('autoFitWindow makes the table 100% wide and keeps column proportions in percentages', () => {
        autoFitTable(table, 'autoFitWindow');

        expect(table.widths).toEqual([0, 0, 0]);
        expect(table.rows.map(row => row.height)).toEqual([0, 0]);
        expect(table.format).toEqual({
            width: '100%',
            tableLayout: 'fixed',
            height: '200px',
            borderCollapse: true,
        });
        table.rows.forEach(row =>
            expect(row.cells.map(cell => cell.format)).toEqual([
                { ...keptCellFormat, width: '10%' },
                { ...keptCellFormat, width: '25%' },
                { ...keptCellFormat, width: '65%' },
            ])
        );
        getCells().forEach(cell => expect(cell.cachedElement).toBeUndefined());
    });

    it('autoFitWindow rounds percentages so that cells of a row add up to 100%', () => {
        table.widths = [100, 100, 100];

        autoFitTable(table, 'autoFitWindow');

        table.rows.forEach(row =>
            expect(row.cells.map(cell => cell.format.width)).toEqual(['33.33%', '33.34%', '33.33%'])
        );
    });

    it('autoFitWindow gives a merged cell the percentages of all the columns it covers', () => {
        table.rows[0].cells[1].spanLeft = true;
        table.rows[1].cells[2].spanAbove = true;

        autoFitTable(table, 'autoFitWindow');

        expect(table.rows.map(row => row.cells.map(cell => cell.format.width))).toEqual([
            ['35%', undefined, '65%'],
            ['10%', '25%', '65%'],
        ]);
    });

    it('autoFitWindow leaves columns to the browser when their widths are unknown', () => {
        table.widths = [0, 0, 0];

        autoFitTable(table, 'autoFitWindow');

        expect(table.format.width).toBe('100%');
        expect(table.format.tableLayout).toBe('fixed');
        getCells().forEach(cell => expect(cell.format).toEqual(keptCellFormat));
    });

    it('autoFitWindow percentages are rendered over column widths measured by a later edit', () => {
        autoFitTable(table, 'autoFitWindow');
        table.widths = [80, 200, 520];

        const doc = createContentModelDocument();
        const div = document.createElement('div');

        doc.blocks.push(table);
        contentModelToDom(document, div, doc, createModelToDomContext());

        const tableElement = div.querySelector('table')!;

        expect(tableElement.style.width).toBe('100%');
        expect(tableElement.style.tableLayout).toBe('fixed');
        expect(Array.from(tableElement.rows[0].cells).map(cell => cell.style.width)).toEqual([
            '10%',
            '25%',
            '65%',
        ]);
    });

    it('fixedColumnWidth keeps the current column widths in pixels with fixed layout', () => {
        autoFitTable(table, 'fixedColumnWidth');

        expect(table.widths).toEqual([40, 100, 260]);
        expect(table.rows.map(row => row.height)).toEqual([60, 60]);
        expect(table.format).toEqual({
            width: '400px',
            tableLayout: 'fixed',
            height: '200px',
            borderCollapse: true,
        });
        getCells().forEach(cell => {
            expect(cell.cachedElement).toBeUndefined();
            expect(cell.format).toEqual(keptCellFormat);
        });
    });

    it('fixedColumnWidth keeps columns at least the minimum width, except spanned columns', () => {
        table.widths = [10, 0, 100.333];
        table.rows.forEach(row => (row.cells[1].spanLeft = true));

        autoFitTable(table, 'fixedColumnWidth');

        expect(table.widths).toEqual([30, 0, 100.333]);
        expect(table.format.width).toBe('130.33px');
    });

    it('fixedColumnWidth replaces percentages of AutoFit Window with pixel widths', () => {
        autoFitTable(table, 'autoFitWindow');
        table.widths = [80, 200, 520];
        table.rows.forEach(row => (row.height = 30));

        autoFitTable(table, 'fixedColumnWidth');

        expect(table.format.width).toBe('800px');
        expect(table.format.tableLayout).toBe('fixed');
        getCells().forEach(cell => expect(cell.format).toEqual(keptCellFormat));
    });

    it('fixedColumnWidth keeps the table width when column widths are unknown', () => {
        table.widths = [0, 0, 0];

        autoFitTable(table, 'fixedColumnWidth');

        expect(table.format.width).toBe('400px');
        expect(table.format.tableLayout).toBe('fixed');
    });
});
