import { getSelectedTableRowsAndColumns } from '../../../lib/modelApi/table/getSelectedTableRowsAndColumns';
import {
    createParagraph,
    createSelectionMarker,
    createTable,
    createTableCell,
} from 'roosterjs-content-model-dom';
import type { ContentModelTable } from 'roosterjs-content-model-types';

describe('getSelectedTableRowsAndColumns', () => {
    let table: ContentModelTable;

    beforeEach(() => {
        table = createTable(3);
        table.rows.forEach(row => {
            row.cells = [createTableCell(), createTableCell(), createTableCell()];
        });
    });

    it('returns empty rows and columns for a table without selection', () => {
        expect(getSelectedTableRowsAndColumns(table)).toEqual({ rows: [], columns: [] });
    });

    it('returns empty rows and columns for a table without rows', () => {
        table.rows = [];

        expect(getSelectedTableRowsAndColumns(table)).toEqual({ rows: [], columns: [] });
    });

    it('returns sorted unique rows and columns of selected cells', () => {
        table.rows[2].cells[2].isSelected = true;
        table.rows[0].cells[2].isSelected = true;
        table.rows[2].cells[0].isSelected = true;

        expect(getSelectedTableRowsAndColumns(table)).toEqual({
            rows: [0, 2],
            columns: [0, 2],
        });
    });

    it('returns the row and column of a cell with a caret', () => {
        const paragraph = createParagraph();
        paragraph.segments.push(createSelectionMarker());
        table.rows[1].cells[2].blocks.push(paragraph);

        expect(getSelectedTableRowsAndColumns(table)).toEqual({ rows: [1], columns: [2] });
    });

    it('includes all columns covered by a horizontally merged cell', () => {
        table.rows[1].cells[1].spanLeft = true;
        table.rows[1].cells[2].spanLeft = true;
        table.rows[1].cells[2].isSelected = true;

        expect(getSelectedTableRowsAndColumns(table)).toEqual({
            rows: [1],
            columns: [0, 1, 2],
        });
    });

    it('includes all rows covered by a vertically merged cell', () => {
        table.rows[1].cells[1].spanAbove = true;
        table.rows[2].cells[1].spanAbove = true;
        table.rows[0].cells[1].isSelected = true;

        expect(getSelectedTableRowsAndColumns(table)).toEqual({
            rows: [0, 1, 2],
            columns: [1],
        });
    });

    it('includes all rows and columns covered by a cell merged in both directions', () => {
        table.rows[0].cells[2].spanLeft = true;
        table.rows[1].cells[1].spanAbove = true;
        table.rows[1].cells[2].spanLeft = true;
        table.rows[1].cells[2].spanAbove = true;
        table.rows[1].cells[2].isSelected = true;

        expect(getSelectedTableRowsAndColumns(table)).toEqual({
            rows: [0, 1],
            columns: [1, 2],
        });
    });
});
