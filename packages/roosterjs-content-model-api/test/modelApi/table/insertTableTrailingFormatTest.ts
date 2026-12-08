import { insertTableColumn } from '../../../lib/modelApi/table/insertTableColumn';
import { insertTableRow } from '../../../lib/modelApi/table/insertTableRow';
import {
    applyTableFormat,
    createParagraph,
    createTable,
    createTableCell,
    createText,
    getTableCellMetadata,
    getTableMetadata,
    setTableCellBackgroundColor,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelTable,
    ContentModelTableCell,
    TableMetadataFormat,
} from 'roosterjs-content-model-types';

describe('insert table trailing format', () => {
    function createTestTable() {
        const table = createTable(2);
        table.widths = [100, 100];

        table.rows.forEach(row => {
            for (let i = 0; i < 2; i++) {
                const cell = createTableCell();
                const paragraph = createParagraph();
                paragraph.segments.push(createText('test'));
                cell.blocks.push(paragraph);
                row.cells.push(cell);
            }
        });

        return table;
    }

    function expectTextFormat(
        cell: ContentModelTableCell,
        fontWeight?: string,
        italic?: boolean,
        textAlign?: string
    ) {
        expect(cell.format.fontWeight).toBe(fontWeight);
        expect(cell.format.textAlign).toBe(textAlign);
        cell.blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                block.segments.forEach(segment => {
                    expect(segment.format.fontWeight).toBe(fontWeight);
                    expect(segment.format.italic).toBe(italic);
                });
            }
        });
    }

    [
        {
            name: 'row',
            flag: 'hasTotalRow' as const,
            styles: 'totalRowCustomStyles' as const,
            insert: (table: ContentModelTable, before: boolean) =>
                insertTableRow(table, before ? 'insertAbove' : 'insertBelow'),
            oldEdge: (table: ContentModelTable) => table.rows[1].cells[0],
            newEdge: (table: ContentModelTable) => table.rows[table.rows.length - 1].cells[0],
        },
        {
            name: 'column',
            flag: 'hasLastColumn' as const,
            styles: 'lastColumnCustomStyles' as const,
            insert: (table: ContentModelTable, before: boolean) =>
                insertTableColumn(table, before ? 'insertLeft' : 'insertRight'),
            oldEdge: (table: ContentModelTable) => table.rows[0].cells[1],
            newEdge: (table: ContentModelTable) =>
                table.rows[0].cells[table.rows[0].cells.length - 1],
        },
    ].forEach(({ name, flag, styles, insert, oldEdge, newEdge }) => {
        [false, true].forEach(custom => {
            it(`moves ${
                custom ? 'custom' : 'default'
            } trailing ${name} text styles to the new edge`, () => {
                const table = createTestTable();
                const format: TableMetadataFormat = { [flag]: true };
                if (custom) {
                    format[styles] = { fontWeight: '600', italic: true, textAlign: 'end' };
                }
                applyTableFormat(table, format);
                const previousEdge = oldEdge(table);
                previousEdge.isSelected = true;

                insert(table, false);

                expectTextFormat(previousEdge);
                expectTextFormat(
                    newEdge(table),
                    custom ? '600' : 'bold',
                    custom ? true : undefined,
                    custom ? 'end' : undefined
                );
                expect(getTableMetadata(table)?.[flag]).toBe(true);
                expect(getTableMetadata(table)?.[styles]).toEqual(format[styles]);

                const intermediateEdge = newEdge(table);
                insert(table, false);

                expectTextFormat(intermediateEdge);
                expectTextFormat(
                    newEdge(table),
                    custom ? '600' : 'bold',
                    custom ? true : undefined,
                    custom ? 'end' : undefined
                );

                applyTableFormat(table, { [flag]: false }, true);

                expectTextFormat(previousEdge);
                expectTextFormat(intermediateEdge);
                expectTextFormat(newEdge(table));
            });
        });

        it(`does not copy trailing ${name} styles when inserting before the edge`, () => {
            const table = createTestTable();
            applyTableFormat(table, {
                [flag]: true,
                [styles]: { fontWeight: '600', italic: true, textAlign: 'end' },
            });
            const previousEdge = oldEdge(table);
            previousEdge.isSelected = true;

            insert(table, true);

            const insertedCell = oldEdge(table);
            expect(insertedCell.isSelected).toBe(true);
            expectTextFormat(insertedCell);
            expectTextFormat(previousEdge, '600', true, 'end');
        });

        it(`keeps custom cell shade when reapplying trailing ${name} format`, () => {
            const table = createTestTable();
            applyTableFormat(table, {
                [flag]: true,
                [styles]: { backgroundColor: '#ff0000', fontWeight: '600' },
            });
            const previousEdge = oldEdge(table);
            setTableCellBackgroundColor(previousEdge, '#00ff00', true);
            previousEdge.isSelected = true;

            insert(table, false);

            expect(previousEdge.format.backgroundColor).toBe('#00ff00');
            expect(newEdge(table).format.backgroundColor).toBe('#00ff00');
            expect(getTableCellMetadata(previousEdge)?.bgColorOverride).toBe(true);
            expect(getTableCellMetadata(newEdge(table))?.bgColorOverride).toBe(true);

            applyTableFormat(table, undefined /* newFormat */, false /* keepCellShade */);

            expect(newEdge(table).format.backgroundColor).toBe('#ff0000');
            expect(getTableCellMetadata(newEdge(table))?.bgColorOverride).toBeUndefined();
        });

        it(`preserves differing manual text styles on the former trailing ${name}`, () => {
            const table = createTestTable();
            applyTableFormat(table, {
                [flag]: true,
                [styles]: { fontWeight: '600', italic: true, textAlign: 'end' },
            });
            const previousEdge = oldEdge(table);
            previousEdge.format.fontWeight = '900';
            previousEdge.format.textAlign = 'center';
            const paragraph = previousEdge.blocks[0];
            if (paragraph.blockType == 'Paragraph') {
                paragraph.segments[0].format.fontWeight = '900';
                paragraph.segments[0].format.italic = false;
            }
            previousEdge.isSelected = true;

            insert(table, false);

            expectTextFormat(previousEdge, '900', false, 'center');
        });

        it(`leaves trailing ${name} styles unchanged without a selection`, () => {
            const table = createTestTable();
            applyTableFormat(table, { [flag]: true });
            const before = JSON.stringify(table);

            insert(table, false);

            expect(JSON.stringify(table)).toBe(before);
        });

        it(`reapplies overlapping styles after multiple ${name} insertions`, () => {
            const table = createTestTable();
            applyTableFormat(table, {
                hasHeaderRow: true,
                headerRowCustomStyles: { fontWeight: '500' },
                hasFirstColumn: true,
                firstColumnCustomStyles: { fontWeight: '400' },
                hasTotalRow: true,
                totalRowCustomStyles: { fontWeight: '600', italic: true, textAlign: 'end' },
                hasLastColumn: true,
                lastColumnCustomStyles: {
                    fontWeight: '900',
                    italic: false,
                    textAlign: 'center',
                },
            });
            const oldCorner = table.rows[1].cells[1];
            table.rows.forEach(row => row.cells.forEach(cell => (cell.isSelected = true)));

            insert(table, false);

            expect(table.rows.length).toBe(name == 'row' ? 4 : 2);
            expect(table.rows[0].cells.length).toBe(name == 'column' ? 4 : 2);
            expectTextFormat(
                oldCorner,
                name == 'row' ? '900' : '600',
                name == 'row' ? undefined : true,
                name == 'row' ? 'center' : 'end'
            );
            const lastRow = table.rows[table.rows.length - 1];
            expectTextFormat(lastRow.cells[lastRow.cells.length - 1], '900', undefined, 'center');
            expectTextFormat(table.rows[0].cells[0], '500');
        });
    });
});
