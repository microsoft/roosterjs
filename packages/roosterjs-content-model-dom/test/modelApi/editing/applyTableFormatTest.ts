import { applyTableFormat } from '../../../lib/modelApi/editing/applyTableFormat';
import { clearTableCellTextFormat } from '../../../lib/modelApi/editing/clearTableCellTextFormat';
import { TableBorderFormat } from '../../../lib/constants/TableBorderFormat';
import { getTableMetadata } from '../../../lib/modelApi/metadata/updateTableMetadata';
import { contentModelToDom } from '../../../lib/modelToDom/contentModelToDom';
import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { domToContentModel } from '../../../lib/domToModel/domToContentModel';
import {
    ContentModelTable,
    ContentModelTableCell,
    ContentModelTableRow,
    ReadonlyContentModelTable,
    TableMetadataFormat,
} from 'roosterjs-content-model-types';

describe('applyTableFormat', () => {
    function createCell(): ContentModelTableCell {
        return {
            blockGroupType: 'TableCell',
            blocks: [],
            isHeader: false,
            spanAbove: false,
            spanLeft: false,
            format: {},
            dataset: {},
            cachedElement: {} as any,
        };
    }

    function createRow(count: number): ContentModelTableRow {
        const row: ContentModelTableRow = { format: {}, height: 0, cells: [] };

        for (let i = 0; i < count; i++) {
            row.cells.push(createCell());
        }

        return row;
    }

    function createRows(row: number, column: number): ContentModelTableRow[] {
        const rows: ContentModelTableRow[] = [];

        for (let i = 0; i < row; i++) {
            rows.push(createRow(column));
        }

        return rows;
    }

    function createTable(row: number, column: number): ContentModelTable {
        return {
            blockType: 'Table',
            rows: createRows(row, column),
            format: {},
            widths: [0],
            dataset: {},
            cachedElement: {} as any,
        };
    }

    function addTextToTable(table: ContentModelTable) {
        table.rows.forEach(row =>
            row.cells.forEach(cell =>
                cell.blocks.push({
                    blockType: 'Paragraph',
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'test',
                            format: {},
                        },
                        {
                            segmentType: 'SelectionMarker',
                            isSelected: true,
                            format: {},
                        },
                    ],
                    format: {},
                })
            )
        );
    }

    describe('clearTableCellTextFormat', () => {
        const options: Parameters<typeof clearTableCellTextFormat>[1][] = [
            'TotalRow',
            'LastColumn',
            'HeaderRow',
            'FirstColumn',
            'SelectedCells',
        ];

        options.forEach(option => {
            it(`clears only matching text styles in ${option}`, () => {
                const table = createTable(3, 3);
                addTextToTable(table);

                table.rows.forEach((row, rowIndex) =>
                    row.cells.forEach((cell, columnIndex) => {
                        if (option == 'SelectedCells') {
                            cell.isSelected = rowIndex == 0 && columnIndex == 0;
                        }

                        cell.format = {
                            fontWeight: '600',
                            textAlign: 'center',
                            backgroundColor: 'red',
                            borderTop: '1px solid blue',
                        };
                        cell.blocks.forEach(block => {
                            if (block.blockType == 'Paragraph') {
                                block.format.textAlign = 'center';
                                block.segments[0].format = {
                                    fontWeight: '600',
                                    italic: true,
                                    textColor: 'green',
                                };
                                block.segments[1].format = {
                                    fontWeight: '900',
                                    italic: false,
                                };

                                if (option == 'SelectedCells') {
                                    block.segments[0].isSelected =
                                        rowIndex == 1 && columnIndex == 1;
                                    block.segments[1].isSelected =
                                        rowIndex == 2 && columnIndex == 2;
                                }
                            }
                        });
                    })
                );

                clearTableCellTextFormat(table.rows, option, {
                    fontWeight: '600',
                    italic: true,
                    textAlign: 'center',
                    backgroundColor: 'red',
                    borderTopColor: 'blue',
                });

                table.rows.forEach((row, rowIndex) =>
                    row.cells.forEach((cell, columnIndex) => {
                        const targeted =
                            (option == 'TotalRow' && rowIndex == 2) ||
                            (option == 'HeaderRow' && rowIndex == 0) ||
                            (option == 'LastColumn' && columnIndex == 2) ||
                            (option == 'FirstColumn' && columnIndex == 0) ||
                            (option == 'SelectedCells' && rowIndex == columnIndex);

                        expect(cell.format).toEqual({
                            ...(targeted ? {} : { fontWeight: '600', textAlign: 'center' }),
                            backgroundColor: 'red',
                            borderTop: '1px solid blue',
                        });
                        cell.blocks.forEach(block => {
                            if (block.blockType == 'Paragraph') {
                                expect(block.format).toEqual(
                                    targeted ? {} : { textAlign: 'center' }
                                );
                                expect(block.segments[0].format).toEqual({
                                    ...(targeted ? {} : { fontWeight: '600', italic: true }),
                                    textColor: 'green',
                                });
                                expect(block.segments[1].format).toEqual({
                                    fontWeight: '900',
                                    italic: false,
                                });
                                if (option == 'SelectedCells') {
                                    expect(block.segments[0].isSelected).toBe(
                                        rowIndex == 1 && columnIndex == 1
                                    );
                                    expect(block.segments[1].isSelected).toBe(
                                        rowIndex == 2 && columnIndex == 2
                                    );
                                } else {
                                    expect(block.segments[1].isSelected).toBe(true);
                                }
                            }
                        });
                        if (option == 'SelectedCells') {
                            expect(cell.isSelected).toBe(rowIndex == 0 && columnIndex == 0);
                        }
                    })
                );
            });

            [null, undefined].forEach(customStyles => {
                it(`clears default bold styles in ${option} with ${customStyles} styles`, () => {
                    const table = createTable(1, 1);
                    addTextToTable(table);
                    const cell = table.rows[0].cells[0];
                    cell.format = { fontWeight: 'bold', textAlign: 'end' };
                    const paragraph = cell.blocks[0];

                    if (paragraph.blockType == 'Paragraph') {
                        paragraph.segments[0].format = { fontWeight: 'bold', italic: true };

                        clearTableCellTextFormat(table.rows, option, customStyles);

                        expect(cell.format).toEqual({ textAlign: 'end' });
                        expect(paragraph.segments[0].format).toEqual({ italic: true });
                    }
                });
            });

            it(`handles an empty table or empty rows for ${option}`, () => {
                expect(() => clearTableCellTextFormat([], option, undefined)).not.toThrow();
                expect(() =>
                    clearTableCellTextFormat(createRows(2, 0), option, undefined)
                ).not.toThrow();
            });
        });

        it('leaves cells unchanged when SelectedCells has no selection', () => {
            const table = createTable(2, 2);
            const expected = createTable(2, 2);

            [table, expected].forEach(model => {
                addTextToTable(model);
                model.rows.forEach(row =>
                    row.cells.forEach(cell => {
                        cell.format.fontWeight = 'bold';
                        cell.blocks.forEach(block => {
                            if (block.blockType == 'Paragraph') {
                                block.segments[0].format.fontWeight = 'bold';
                                block.segments[1].isSelected = false;
                            }
                        });
                    })
                );
            });

            clearTableCellTextFormat(table.rows, 'SelectedCells', undefined);

            expect(table).toEqual(expected);
        });
    });

    function runTest(
        format: TableMetadataFormat | undefined,
        exportedBackgroundColors: string[][],
        expectedBorders: string[][][]
    ) {
        const table: ReadonlyContentModelTable = createTable(3, 4);

        applyTableFormat(table, format);

        expect(table.cachedElement).toBeUndefined();

        for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 4; col++) {
                const cell = table.rows[row].cells[col];
                expect(cell.format.backgroundColor).toBe(
                    exportedBackgroundColors[row][col],
                    `BackgroundColor Row=${row} Col=${col}`
                );

                const { borderTop, borderRight, borderLeft, borderBottom } = cell.format;
                const borders = expectedBorders[row][col];

                expect(borderTop).toBe(borders[0]);
                expect(borderRight).toBe(borders[1]);
                expect(borderBottom).toBe(borders[2]);
                expect(borderLeft).toBe(borders[3]);

                expect(cell.cachedElement).toBeUndefined();
            }
        }
    }

    it('Apply total row and last column without changing the first row or column', () => {
        const table = createTable(3, 3);
        addTextToTable(table);

        applyTableFormat(table, {
            hasTotalRow: true,
            hasLastColumn: true,
            headerRowColor: 'red',
            totalRowColor: 'red',
        });

        table.rows.forEach((row, rowIndex) =>
            row.cells.forEach((cell, colIndex) => {
                expect(cell.isHeader).toBe(rowIndex == 2);
                expect(cell.format.fontWeight).toBe(
                    rowIndex == 2 || colIndex == 2 ? 'bold' : undefined
                );
                expect(cell.format.backgroundColor).toBe(rowIndex == 2 ? 'red' : undefined);
            })
        );
        expect(getTableMetadata(table)?.hasTotalRow).toBe(true);
        expect(getTableMetadata(table)?.hasLastColumn).toBe(true);
    });

    it('Apply last column styles after row styles at intersections', () => {
        const table = createTable(3, 3);
        addTextToTable(table);

        applyTableFormat(table, {
            hasHeaderRow: true,
            hasFirstColumn: true,
            hasTotalRow: true,
            hasLastColumn: true,
            headerRowColor: 'red',
            totalRowColor: 'blue',
            headerRowCustomStyles: { fontWeight: '600' },
            firstColumnCustomStyles: { fontWeight: '700' },
            totalRowCustomStyles: { fontWeight: '800', italic: false, textAlign: 'center' },
            lastColumnCustomStyles: {
                fontWeight: '900',
                italic: true,
                backgroundColor: 'yellow',
                borderLeftColor: 'green',
                textAlign: 'end',
            },
        });

        expect(table.rows[0].cells[0].format.fontWeight).toBe('600');
        expect(table.rows[0].cells[2].format.fontWeight).toBe('900');
        expect(table.rows[1].cells[0].format.fontWeight).toBe('700');
        expect(table.rows[1].cells[2].format.fontWeight).toBe('900');
        expect(table.rows[1].cells[2].format.backgroundColor).toBe('yellow');
        expect(table.rows[1].cells[2].format.borderLeft).toBe('1px solid green');
        expect(table.rows[2].cells[2].format.fontWeight).toBe('900');
        expect(table.rows[2].cells[2].format.backgroundColor).toBe('yellow');
        expect(table.rows[2].cells[2].format.textAlign).toBe('end');
        const paragraph = table.rows[2].cells[2].blocks[0];
        if (paragraph.blockType == 'Paragraph') {
            expect(paragraph.segments[0].format.italic).toBe(true);
        } else {
            fail('Expected paragraph');
        }

        applyTableFormat(table, { hasTotalRow: false });
        expect(table.rows[2].cells[2].format.fontWeight).toBe('900');
        expect(table.rows[2].cells[2].format.backgroundColor).toBe('yellow');
        expect(table.rows[2].cells[2].format.textAlign).toBe('end');

        applyTableFormat(table, { hasLastColumn: false });
        expect(table.rows[1].cells[2].format.fontWeight).toBeUndefined();
        expect(table.rows[1].cells[2].format.textAlign).toBeUndefined();
        expect(table.rows[1].cells[2].format.backgroundColor).toBeUndefined();
        expect(table.rows[0].cells[2].format.fontWeight).toBe('600');
    });

    it('Do not inherit leading edge styles when trailing custom styles are omitted', () => {
        const table = createTable(3, 3);
        addTextToTable(table);

        applyTableFormat(table, {
            hasTotalRow: true,
            hasLastColumn: true,
            headerRowColor: 'red',
            headerRowCustomStyles: { fontWeight: '600', italic: true },
            firstColumnCustomStyles: { fontWeight: '900', textAlign: 'end' },
        });

        expect(table.rows[2].cells[1].format.fontWeight).toBe('bold');
        expect(table.rows[2].cells[1].format.backgroundColor).toBeUndefined();
        expect(table.rows[1].cells[2].format.fontWeight).toBe('bold');
        expect(table.rows[1].cells[2].format.textAlign).toBeUndefined();

        applyTableFormat(table, {
            headerRowCustomStyles: { fontWeight: 'normal', italic: false },
            firstColumnCustomStyles: { fontWeight: 'normal' },
        });
        expect(table.rows[2].cells[1].format.fontWeight).toBe('bold');
        expect(table.rows[1].cells[2].format.fontWeight).toBe('bold');
        expect(table.rows[1].cells[2].format.textAlign).toBeUndefined();

        applyTableFormat(table, { hasTotalRow: false, hasLastColumn: false });
        expect(table.rows[2].cells[1].format.fontWeight).toBeUndefined();
        expect(table.rows[1].cells[2].format.fontWeight).toBeUndefined();
    });

    it('Keep explicit trailing custom styles independent when leading styles change', () => {
        const table = createTable(3, 3);
        addTextToTable(table);

        applyTableFormat(table, {
            hasHeaderRow: true,
            hasFirstColumn: true,
            hasTotalRow: true,
            hasLastColumn: true,
            headerRowColor: 'red',
            headerRowCustomStyles: { fontWeight: '600', italic: false },
            firstColumnCustomStyles: { fontWeight: '700', textAlign: 'start' },
            totalRowCustomStyles: {
                fontWeight: '800',
                italic: true,
                backgroundColor: 'blue',
                borderTopColor: 'green',
                textAlign: 'center',
            },
            lastColumnCustomStyles: {
                fontWeight: '900',
                italic: true,
                backgroundColor: 'yellow',
                borderLeftColor: 'orange',
                textAlign: 'end',
            },
        });

        applyTableFormat(table, {
            headerRowColor: 'pink',
            headerRowCustomStyles: { fontWeight: 'normal', italic: false },
            firstColumnCustomStyles: { fontWeight: 'normal', textAlign: 'start' },
        });
        expect(table.rows[2].cells[1].format.fontWeight).toBe('800');
        expect(table.rows[2].cells[1].format.backgroundColor).toBe('blue');
        expect(table.rows[2].cells[1].format.borderTop).toBe('1px solid green');
        expect(table.rows[2].cells[1].format.textAlign).toBe('center');
        expect(table.rows[1].cells[2].format.fontWeight).toBe('900');
        expect(table.rows[1].cells[2].format.backgroundColor).toBe('yellow');
        expect(table.rows[1].cells[2].format.borderLeft).toBe('1px solid orange');
        expect(table.rows[1].cells[2].format.textAlign).toBe('end');
        expect(table.rows[0].cells[1].format.backgroundColor).toBe('pink');
        expect(table.rows[0].cells[1].format.fontWeight).toBe('normal');
        expect(table.rows[1].cells[0].format.fontWeight).toBe('normal');

        applyTableFormat(table, {
            totalRowCustomStyles: { fontWeight: '500' },
            lastColumnCustomStyles: { fontWeight: '400' },
        });
        expect(table.rows[2].cells[1].format.fontWeight).toBe('500');
        expect(table.rows[2].cells[1].format.backgroundColor).toBeUndefined();
        expect(table.rows[2].cells[1].format.textAlign).toBeUndefined();
        expect(table.rows[1].cells[2].format.fontWeight).toBe('400');
        expect(table.rows[1].cells[2].format.textAlign).toBeUndefined();
        expect(table.rows[0].cells[1].format.fontWeight).toBe('normal');
    });

    it('Preserve manual shading and banding when applying trailing options', () => {
        const table = createTable(3, 3);
        const cell = table.rows[2].cells[1];
        cell.dataset = { editingInfo: '{"bgColorOverride":true}' };
        cell.format.backgroundColor = 'green';

        applyTableFormat(
            table,
            {
                hasTotalRow: true,
                hasLastColumn: true,
                hasBandedRows: true,
                bgColorEven: 'white',
                bgColorOdd: 'gray',
                totalRowColor: 'red',
            },
            true
        );

        expect(cell.format.backgroundColor).toBe('green');
        expect(table.rows[2].cells[0].format.backgroundColor).toBe('red');
        expect(table.rows[1].cells[1].format.backgroundColor).toBe('white');
    });

    it('Handle a single cell and empty tables with all edge options enabled', () => {
        [createTable(0, 0), createTable(1, 0), createTable(1, 1)].forEach(table => {
            addTextToTable(table);
            applyTableFormat(table, {
                hasHeaderRow: true,
                hasFirstColumn: true,
                hasTotalRow: true,
                hasLastColumn: true,
                totalRowColor: 'red',
            });
            if (table.rows[0]?.cells[0]) {
                expect(table.rows[0].cells[0].isHeader).toBe(true);
                expect(table.rows[0].cells[0].format.backgroundColor).toBe('red');
            }
        });
    });

    it('Do not extend trailing formats to merged cells that start before the edge', () => {
        const table = createTable(3, 3);
        addTextToTable(table);
        table.rows[1].cells[2].spanLeft = true;
        table.rows[1].cells[2].blocks = [];
        table.rows[2].cells[0].spanAbove = true;
        table.rows[2].cells[0].blocks = [];

        applyTableFormat(table, {
            hasTotalRow: true,
            hasLastColumn: true,
            totalRowColor: 'red',
            lastColumnCustomStyles: { fontWeight: '900' },
        });

        expect(table.rows[1].cells[1].format.fontWeight).toBeUndefined();
        expect(table.rows[1].cells[0].format.backgroundColor).toBeUndefined();
        expect(table.rows[1].cells[0].isHeader).toBe(false);
        expect(table.rows[1].cells[2].spanLeft).toBe(true);
        expect(table.rows[2].cells[0].spanAbove).toBe(true);

        applyTableFormat(table, { hasTotalRow: false, hasLastColumn: false });
        expect(table.rows[1].cells[1].format.fontWeight).toBeUndefined();
        expect(table.rows[1].cells[0].format.fontWeight).toBeUndefined();
        expect(table.rows[1].cells[0].isHeader).toBe(false);
    });

    it('Preserve trailing options through DOM conversion and clear text styles when disabled', () => {
        const table = createTable(3, 3);
        addTextToTable(table);
        applyTableFormat(table, {
            hasTotalRow: true,
            hasLastColumn: true,
            totalRowColor: 'red',
            totalRowCustomStyles: { fontWeight: '600' },
            lastColumnCustomStyles: { fontWeight: '900' },
        });
        const root = document.createElement('div');

        contentModelToDom(
            document,
            root,
            { blockGroupType: 'Document', blocks: [table] },
            createModelToDomContext()
        );
        expect(root.querySelectorAll('tr')[2].querySelectorAll('th').length).toBe(3);

        const model = domToContentModel(root, createDomToModelContext());
        const restoredTable = model.blocks[0];
        if (restoredTable.blockType == 'Table') {
            expect(getTableMetadata(restoredTable)).toEqual(getTableMetadata(table));
            applyTableFormat(restoredTable, { hasTotalRow: false, hasLastColumn: false });
            expect(restoredTable.rows[2].cells[1].isHeader).toBe(false);
            const totalRowParagraph = restoredTable.rows[2].cells[1].blocks[0];
            const lastColumnParagraph = restoredTable.rows[1].cells[2].blocks[0];
            if (
                totalRowParagraph.blockType == 'Paragraph' &&
                lastColumnParagraph.blockType == 'Paragraph'
            ) {
                expect(totalRowParagraph.segments[0].format.fontWeight).toBeUndefined();
                expect(lastColumnParagraph.segments[0].format.fontWeight).toBeUndefined();
            } else {
                fail('Expected paragraphs after DOM conversion');
            }
        } else {
            fail('Expected table after DOM conversion');
        }
    });

    [
        {
            name: 'total row',
            flag: 'hasTotalRow' as const,
            styles: 'totalRowCustomStyles' as const,
            rowIndex: 2,
            colIndex: 1,
        },
        {
            name: 'last column',
            flag: 'hasLastColumn' as const,
            styles: 'lastColumnCustomStyles' as const,
            rowIndex: 1,
            colIndex: 2,
        },
    ].forEach(({ name, flag, styles, rowIndex, colIndex }) => {
        describe(`${name} text cleanup`, () => {
            function createStyledTable() {
                const table = createTable(3, 3);
                addTextToTable(table);
                applyTableFormat(table, {
                    [flag]: true,
                    [styles]: { fontWeight: '900', italic: true, textAlign: 'end' },
                });
                return table;
            }

            function expectTextStyles(
                cell: ContentModelTableCell,
                fontWeight?: string,
                italic?: boolean,
                textAlign?: string
            ) {
                expect(cell.format.fontWeight).toBe(fontWeight);
                expect(cell.format.textAlign).toBe(textAlign);
                cell.blocks.forEach(block => {
                    if (block.blockType == 'Paragraph') {
                        expect(block.format.textAlign).toBe(textAlign);
                        block.segments.forEach(segment => {
                            expect(segment.format.fontWeight).toBe(fontWeight);
                            expect(segment.format.italic).toBe(italic);
                        });
                    }
                });
            }

            it('Clear matching text styles when disabled', () => {
                const table = createStyledTable();
                const cell = table.rows[rowIndex].cells[colIndex];
                const paragraph = cell.blocks[0];
                if (paragraph.blockType == 'Paragraph') {
                    paragraph.format.textAlign = 'end';
                }

                applyTableFormat(table, { [flag]: false });

                expectTextStyles(cell);
                expectTextStyles(table.rows[0].cells[0]);
            });

            [null, {}, { fontWeight: '600' }].forEach(replacement => {
                it(`Clear omitted text styles when replaced with ${JSON.stringify(
                    replacement
                )}`, () => {
                    const table = createStyledTable();

                    applyTableFormat(table, { [styles]: replacement });

                    expectTextStyles(
                        table.rows[rowIndex].cells[colIndex],
                        replacement?.fontWeight ?? 'bold'
                    );
                    expectTextStyles(table.rows[0].cells[0]);
                });
            });

            it('Preserve text styles that differ from the previous custom styles', () => {
                const table = createStyledTable();
                const cell = table.rows[rowIndex].cells[colIndex];
                cell.format.fontWeight = '600';
                cell.format.textAlign = 'center';
                cell.blocks.forEach(block => {
                    if (block.blockType == 'Paragraph') {
                        block.format.textAlign = 'center';
                        block.segments.forEach(segment => {
                            segment.format.fontWeight = '600';
                            segment.format.italic = false;
                        });
                    }
                });

                applyTableFormat(table, { [flag]: false });

                expectTextStyles(cell, '600', false, 'center');
            });
        });
    });

    it('Empty format', () => {
        const B = '1px solid #ABABAB';
        const U = (undefined as any) as string;
        runTest(
            undefined,
            [
                [U, U, U, U],
                [U, U, U, U],
                [U, U, U, U],
            ],
            [
                [
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, B, B, B],
                ],
                [
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, B, B, B],
                ],
                [
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, B, B, B],
                ],
            ]
        );
    });

    it('FIRST_COLUMN_HEADER_EXTERNAL', () => {
        const BorderColor = '#ABABAB';
        const B = '1px solid ' + BorderColor;
        const TC = 'transparent';
        const T = '1px none';

        runTest(
            {
                topBorderColor: BorderColor,
                bottomBorderColor: BorderColor,
                verticalBorderColor: BorderColor,
                hasBandedRows: false,
                bgColorEven: TC,
                bgColorOdd: TC,
                hasBandedColumns: false,
                hasHeaderRow: false,
                headerRowColor: null,
                hasFirstColumn: false,
                tableBorderFormat: TableBorderFormat.FirstColumnHeaderExternal,
            },
            [
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
            ],
            [
                [
                    [B, T, B, B],
                    [B, T, B, T],
                    [B, T, B, T],
                    [B, B, B, T],
                ],
                [
                    [T, B, T, B],
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, B, T, T],
                ],
                [
                    [T, B, B, B],
                    [T, T, B, T],
                    [T, T, B, T],
                    [T, B, B, T],
                ],
            ]
        );
    });

    it('NO_HEADER_BORDERS', () => {
        const BorderColor = '#ABABAB';
        const B = '1px solid ' + BorderColor;
        const TC = 'transparent';
        const T = '1px none';

        runTest(
            {
                topBorderColor: BorderColor,
                bottomBorderColor: BorderColor,
                verticalBorderColor: BorderColor,
                hasBandedRows: false,
                bgColorEven: TC,
                bgColorOdd: TC,
                hasBandedColumns: false,
                hasHeaderRow: false,
                headerRowColor: null,
                hasFirstColumn: false,
                tableBorderFormat: TableBorderFormat.NoHeaderBorders,
            },
            [
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
            ],
            [
                [
                    [T, T, B, T],
                    [T, T, B, T],
                    [T, T, B, T],
                    [T, T, B, T],
                ],
                [
                    [B, B, B, T],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, T, B, B],
                ],
                [
                    [B, B, B, T],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, T, B, B],
                ],
            ]
        );
    });

    it('NO_SIDE_BORDERS', () => {
        const BC = '#ABABAB';
        const BC2 = '#ABABAB20';
        const B = '1px solid ' + BC;
        const TC = 'transparent';
        const T = '1px none';

        runTest(
            {
                topBorderColor: BC,
                bottomBorderColor: BC,
                verticalBorderColor: BC,
                hasBandedRows: true,
                bgColorEven: TC,
                bgColorOdd: BC2,
                hasBandedColumns: false,
                hasHeaderRow: false,
                headerRowColor: null,
                hasFirstColumn: false,
                tableBorderFormat: TableBorderFormat.NoSideBorders,
            },
            [
                [BC2, BC2, BC2, BC2],
                [TC, TC, TC, TC],
                [BC2, BC2, BC2, BC2],
            ],
            [
                [
                    [B, B, B, T],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, T, B, B],
                ],
                [
                    [B, B, B, T],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, T, B, B],
                ],
                [
                    [B, B, B, T],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, T, B, B],
                ],
            ]
        );
    });

    it('ESPECIAL_TYPE_1', () => {
        const BorderColor = '#ABABAB';
        const B = '1px solid ' + BorderColor;
        const TC = 'transparent';
        const T = '1px none';

        runTest(
            {
                topBorderColor: BorderColor,
                bottomBorderColor: BorderColor,
                verticalBorderColor: BorderColor,
                hasBandedRows: false,
                bgColorEven: TC,
                bgColorOdd: TC,
                hasBandedColumns: false,
                hasHeaderRow: false,
                headerRowColor: null,
                hasFirstColumn: false,
                tableBorderFormat: TableBorderFormat.EspecialType1,
            },
            [
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
            ],
            [
                [
                    [B, T, B, B],
                    [B, T, B, T],
                    [B, T, B, T],
                    [B, T, B, T],
                ],
                [
                    [T, B, T, B],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, B, B, B],
                ],
                [
                    [T, B, T, B],
                    [B, B, B, B],
                    [B, B, B, B],
                    [B, B, B, B],
                ],
            ]
        );
    });

    it('ESPECIAL_TYPE_2', () => {
        const BorderColor = '#ABABAB';
        const B = '1px solid ' + BorderColor;
        const TC = 'transparent';
        const T = '1px none';

        runTest(
            {
                topBorderColor: BorderColor,
                bottomBorderColor: BorderColor,
                verticalBorderColor: BorderColor,
                hasBandedRows: false,
                bgColorEven: TC,
                bgColorOdd: TC,
                hasBandedColumns: false,
                hasHeaderRow: false,
                headerRowColor: null,
                hasFirstColumn: false,
                tableBorderFormat: TableBorderFormat.EspecialType2,
            },
            [
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
            ],
            [
                [
                    [B, T, B, B],
                    [B, T, B, T],
                    [B, T, B, T],
                    [B, T, B, T],
                ],
                [
                    [T, B, T, B],
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                ],
                [
                    [T, B, T, B],
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                ],
            ]
        );
    });

    it('ESPECIAL_TYPE_3', () => {
        const BorderColor = '#ABABAB';
        const B = '1px solid ' + BorderColor;
        const TC = 'transparent';
        const T = '1px none';

        runTest(
            {
                topBorderColor: BorderColor,
                bottomBorderColor: BorderColor,
                verticalBorderColor: BorderColor,
                hasBandedRows: false,
                bgColorEven: TC,
                bgColorOdd: TC,
                hasBandedColumns: false,
                hasHeaderRow: false,
                headerRowColor: null,
                hasFirstColumn: false,
                tableBorderFormat: TableBorderFormat.EspecialType3,
            },
            [
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
            ],
            [
                [
                    [T, T, B, T],
                    [T, T, B, T],
                    [T, T, B, T],
                    [T, T, B, T],
                ],
                [
                    [T, B, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                ],
                [
                    [T, B, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                ],
            ]
        );
    });

    it('CLEAR', () => {
        const BorderColor = '#ABABAB';
        const TC = 'transparent';
        const T = '1px none';

        runTest(
            {
                topBorderColor: BorderColor,
                bottomBorderColor: BorderColor,
                verticalBorderColor: BorderColor,
                hasBandedRows: false,
                bgColorEven: TC,
                bgColorOdd: TC,
                hasBandedColumns: false,
                hasHeaderRow: false,
                headerRowColor: null,
                hasFirstColumn: false,
                tableBorderFormat: TableBorderFormat.Clear,
            },
            [
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
                [TC, TC, TC, TC],
            ],
            [
                [
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                ],
                [
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                ],
                [
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                    [T, T, T, T],
                ],
            ]
        );
    });

    it('Has bgColorOverride', () => {
        const table = createTable(1, 1);
        table.rows[0].cells[0].format.backgroundColor = 'red';

        applyTableFormat(table as ReadonlyContentModelTable, {
            bgColorEven: 'green',
        });

        expect(table.rows[0].cells[0].format.backgroundColor).toBe('green');
        expect(table.rows[0].cells[0].dataset.editingInfo).toBeUndefined();

        table.rows[0].cells[0].dataset.editingInfo = '{"bgColorOverride":true}';

        applyTableFormat(table as ReadonlyContentModelTable, {
            bgColorEven: 'blue',
        });

        expect(table.rows[0].cells[0].format.backgroundColor).toBe('blue');
        expect(table.rows[0].cells[0].dataset.editingInfo).toBe('{}');

        table.rows[0].cells[0].dataset.editingInfo = '{"bgColorOverride":true}';

        applyTableFormat(
            table as ReadonlyContentModelTable,
            {
                bgColorEven: 'yellow',
            },
            true
        );

        expect(table.rows[0].cells[0].format.backgroundColor).toBe('blue');
        expect(table.rows[0].cells[0].dataset.editingInfo).toBe('{"bgColorOverride":true}');
    });

    it('Has borderOverride', () => {
        const table = createTable(1, 1);
        table.rows[0].cells[0].format.borderLeft = '1px solid red';

        // Try to apply green
        applyTableFormat(table as ReadonlyContentModelTable, {
            topBorderColor: 'green',
        });

        // Should apply green
        expect(table.rows[0].cells[0].format.borderTop).toBe('1px solid green');
        expect(table.rows[0].cells[0].dataset.editingInfo).toBeUndefined();

        table.rows[0].cells[0].dataset.editingInfo = '{"borderOverride":true}';

        // Try to apply blue
        applyTableFormat(table as ReadonlyContentModelTable, {
            topBorderColor: 'blue',
        });

        // Should not apply blue
        expect(table.rows[0].cells[0].format.borderTop).toBe('1px solid green');
        expect(table.rows[0].cells[0].dataset.editingInfo).toBe('{"borderOverride":true}');
    });

    it('Adaptive text color', () => {
        const table = createTable(1, 1);

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: false,
            hasFirstColumn: false,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
        };

        // Try to apply default format black
        applyTableFormat(table as ReadonlyContentModelTable, format);

        //apply HeaderRowColor
        applyTableFormat(table as ReadonlyContentModelTable, { ...format, hasHeaderRow: true });

        //expect HeaderRowColor text color to be applied
        table.rows[0].cells[0].blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                expect(block.segmentFormat?.textColor).toBe('#ffffff');
                block.segments.forEach(segment => {
                    expect(segment.format?.textColor).toBe('#ffffff');
                });
            }
        });
    });

    it(' Should not set adaptive text color', () => {
        const table = createTable(1, 1);
        table.rows[0].cells[0].blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                block.segmentFormat = {
                    textColor: '#ABABAB',
                };
                block.segments.forEach(segment => {
                    segment.format = {
                        textColor: '#ABABAB',
                    };
                });
            }
        });

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: false,
            hasFirstColumn: false,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
        };

        // Try to apply default format black
        applyTableFormat(table as ReadonlyContentModelTable, format);

        //apply HeaderRowColor
        applyTableFormat(table as ReadonlyContentModelTable, { ...format, hasHeaderRow: true });

        //expect HeaderRowColor text color to be applied
        table.rows[0].cells[0].blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                expect(block.segmentFormat?.textColor).toBe('#ABABAB');
                block.segments.forEach(segment => {
                    expect(segment.format?.textColor).toBe('#ABABAB');
                });
            }
        });
    });

    it('Remove adaptive text color', () => {
        const table = createTable(1, 1);

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: false,
            hasFirstColumn: false,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
        };

        // Try to apply default format black
        applyTableFormat(table as ReadonlyContentModelTable, format);

        //apply HeaderRowColor
        applyTableFormat(table as ReadonlyContentModelTable, { ...format, hasHeaderRow: true });

        //Toggle HeaderRowColor
        applyTableFormat(table as ReadonlyContentModelTable, { ...format, hasHeaderRow: false });

        //expect HeaderRowColor text color to be applied
        table.rows[0].cells[0].blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                expect(block.segmentFormat?.textColor).toBe(undefined);
                block.segments.forEach(segment => {
                    expect(segment.format?.textColor).toBe(undefined);
                });
            }
        });
    });

    it('Apply first column', () => {
        const table = createTable(1, 1);

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: false,
            hasFirstColumn: true,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
        };

        // Try to apply default format black
        applyTableFormat(table as ReadonlyContentModelTable, format);

        //apply FirstColumn
        applyTableFormat(table as ReadonlyContentModelTable, { ...format, hasFirstColumn: true });

        table.rows.forEach(row => {
            row.cells.forEach((cell, index) => {
                if (index == 0) {
                    cell.blocks.forEach(block => {
                        if (block.blockType == 'Paragraph') {
                            block.segments.forEach(segment => {
                                expect(segment.format.fontWeight).toEqual('bold');
                            });
                        }
                    });
                }
            });
        });
    });

    it('Remove first column', () => {
        const table = createTable(1, 1);

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: false,
            hasFirstColumn: true,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
        };

        // Try to apply default format black
        applyTableFormat(table as ReadonlyContentModelTable, format);

        //apply FirstColumn
        applyTableFormat(table as ReadonlyContentModelTable, { ...format, hasFirstColumn: true });

        //apply FirstColumn
        applyTableFormat(table as ReadonlyContentModelTable, { ...format, hasFirstColumn: false });

        table.rows.forEach(row => {
            row.cells.forEach((cell, index) => {
                if (index == 0) {
                    cell.blocks.forEach(block => {
                        if (block.blockType == 'Paragraph') {
                            block.segments.forEach(segment => {
                                expect(segment.format.fontWeight).not.toEqual('bold');
                            });
                        }
                    });
                }
            });
        });
    });

    it('Apply format with segments with bold', () => {
        const table = createTable(1, 1);
        table.rows.forEach(row => {
            row.cells.forEach((cell, index) => {
                if (index == 0) {
                    cell.blocks.forEach(block => {
                        if (block.blockType == 'Paragraph') {
                            block.segments.forEach(segment => {
                                segment.format.fontWeight = 'bold';
                            });
                        }
                    });
                }
            });
        });

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: false,
            hasFirstColumn: true,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
        };

        // Try to apply default format black
        applyTableFormat(table as ReadonlyContentModelTable, format);

        table.rows.forEach(row => {
            row.cells.forEach((cell, index) => {
                if (index == 0) {
                    cell.blocks.forEach(block => {
                        if (block.blockType == 'Paragraph') {
                            block.segments.forEach(segment => {
                                expect(segment.format.fontWeight).toEqual('bold');
                            });
                        }
                    });
                }
            });
        });
    });

    it('Apply headerRowCustomStyles', () => {
        const table = createTable(2, 2);

        addTextToTable(table);

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: true,
            hasFirstColumn: false,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
            headerRowCustomStyles: {
                fontWeight: 'normal',
                italic: true,
                textAlign: 'center',
                borderBottomColor: 'red',
            },
        };

        applyTableFormat(table as ReadonlyContentModelTable, format);

        // Check header row cells have custom styles applied
        table.rows[0].cells.forEach(cell => {
            expect(cell.format.fontWeight).toBe('normal');
            expect(cell.format.textAlign).toBe('center');
            expect(cell.format.borderBottom).toBe('1px solid red');
            cell.blocks.forEach(block => {
                if (block.blockType == 'Paragraph') {
                    block.segments.forEach(segment => {
                        expect(segment.format.fontWeight).toBe('normal');
                        expect(segment.format.italic).toBe(true);
                    });
                }
            });
        });

        // Check non-header row cells don't have custom styles
        table.rows[1].cells.forEach(cell => {
            expect(cell.format.fontWeight).not.toBe('normal');
            expect(cell.format.textAlign).not.toBe('center');
        });
    });

    it('Apply firstColumnCustomStyles', () => {
        const table = createTable(2, 2);

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: false,
            hasFirstColumn: true,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
            firstColumnCustomStyles: {
                fontWeight: 'bold',
                italic: true,
                textAlign: 'end',
                borderRightColor: 'blue',
                backgroundColor: 'lightgray',
            },
        };

        applyTableFormat(table as ReadonlyContentModelTable, format);

        // Check first column cells have custom styles applied
        table.rows.forEach(row => {
            const firstCell = row.cells[0];
            expect(firstCell.format.textAlign).toBe('end');
            expect(firstCell.format.borderRight).toBe('1px solid blue');
            expect(firstCell.format.backgroundColor).toBe('lightgray');
            firstCell.blocks.forEach(block => {
                if (block.blockType == 'Paragraph') {
                    block.segments.forEach(segment => {
                        expect(segment.format.fontWeight).toBe('bold');
                        expect(segment.format.italic).toBe(true);
                    });
                }
            });
        });

        // Check non-first column cells don't have custom styles
        table.rows.forEach(row => {
            const secondCell = row.cells[1];
            expect(secondCell.format.textAlign).not.toBe('end');
            expect(secondCell.format.backgroundColor).not.toBe('lightgray');
        });
    });

    it('Apply both headerRowCustomStyles and firstColumnCustomStyles', () => {
        const table = createTable(2, 2);

        const format: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: true,
            hasFirstColumn: true,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
            headerRowCustomStyles: {
                fontWeight: 'bold',
                textAlign: 'center',
            },
            firstColumnCustomStyles: {
                fontWeight: 'bold',
                textAlign: 'end',
                backgroundColor: 'lightblue',
            },
        };

        applyTableFormat(table as ReadonlyContentModelTable, format);

        // Check header row (row 0) has header styles
        expect(table.rows[0].cells[0].isHeader).toBe(true);
        expect(table.rows[0].cells[1].isHeader).toBe(true);
        expect(table.rows[0].cells[0].format.fontWeight).toBe('bold');
        expect(table.rows[0].cells[1].format.fontWeight).toBe('bold');

        // Check first column cells have first column styles
        expect(table.rows[0].cells[0].format.backgroundColor).toBe('#000000');
        expect(table.rows[0].cells[0].format.textAlign).toBe('center');
        expect(table.rows[1].cells[0].format.backgroundColor).toBe('lightblue');
        expect(table.rows[1].cells[0].format.textAlign).toBe('end');
    });

    it('Apply first column alignment to the top-left cell when header has no alignment', () => {
        const table = createTable(2, 2);

        applyTableFormat(table as ReadonlyContentModelTable, {
            hasHeaderRow: true,
            hasFirstColumn: true,
            headerRowCustomStyles: {
                fontWeight: 'bold',
            },
            firstColumnCustomStyles: {
                textAlign: 'end',
            },
        });

        expect(table.rows[0].cells[0].format.textAlign).toBe('end');
        expect(table.rows[1].cells[0].format.textAlign).toBe('end');
    });

    it('Remove headerRowCustomStyles when hasHeaderRow is false', () => {
        const table = createTable(2, 2);

        const formatWithHeader: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: true,
            hasFirstColumn: false,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
            headerRowCustomStyles: {
                fontWeight: 'bold',
                italic: true,
            },
        };

        applyTableFormat(table as ReadonlyContentModelTable, formatWithHeader);

        // Verify header row has custom styles
        expect(table.rows[0].cells[0].format.fontWeight).toBe('bold');
        expect(table.rows[0].cells[0].isHeader).toBe(true);

        // Now apply format without header row
        const formatWithoutHeader: TableMetadataFormat = {
            ...formatWithHeader,
            hasHeaderRow: false,
        };

        applyTableFormat(table as ReadonlyContentModelTable, formatWithoutHeader);

        // Verify header styles are removed
        expect(table.rows[0].cells[0].isHeader).toBe(false);
    });

    it('Remove firstColumnCustomStyles when hasFirstColumn is false', () => {
        const table = createTable(2, 2);

        const formatWithFirstColumn: TableMetadataFormat = {
            topBorderColor: '#000000',
            bottomBorderColor: '#000000',
            verticalBorderColor: '#000000',
            hasHeaderRow: false,
            hasFirstColumn: true,
            hasBandedRows: false,
            hasBandedColumns: false,
            bgColorEven: null,
            bgColorOdd: '#00000020',
            headerRowColor: '#000000',
            tableBorderFormat: TableBorderFormat.Default,
            verticalAlign: null,
            firstColumnCustomStyles: {
                fontWeight: 'bold',
                textAlign: 'start',
            },
        };

        applyTableFormat(table as ReadonlyContentModelTable, formatWithFirstColumn);

        // Verify first column has custom styles
        expect(table.rows[0].cells[0].format.textAlign).toBe('start');
        table.rows[0].cells[0].blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                block.segments.forEach(segment => {
                    expect(segment.format.fontWeight).toBe('bold');
                });
            }
        });

        // Now apply format without first column
        const formatWithoutFirstColumn: TableMetadataFormat = {
            ...formatWithFirstColumn,
            hasFirstColumn: false,
        };

        applyTableFormat(table as ReadonlyContentModelTable, formatWithoutFirstColumn);

        // Verify first column styles are removed
        expect(table.rows[0].cells[0].format.textAlign).toBeUndefined();
        expect(table.rows[1].cells[0].format.textAlign).toBeUndefined();
        table.rows[0].cells[0].blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                block.segments.forEach(segment => {
                    expect(segment.format.fontWeight).not.toBe('bold');
                });
            }
        });
    });

    it('Preserve a different cell alignment when first column is disabled', () => {
        const table = createTable(2, 2);
        const format: TableMetadataFormat = {
            hasFirstColumn: true,
            firstColumnCustomStyles: {
                textAlign: 'end',
            },
        };

        applyTableFormat(table as ReadonlyContentModelTable, format);

        table.rows[0].cells[0].format.textAlign = 'center';

        applyTableFormat(table as ReadonlyContentModelTable, {
            ...format,
            hasFirstColumn: false,
        });

        expect(table.rows[0].cells[0].format.textAlign).toBe('center');
        expect(table.rows[1].cells[0].format.textAlign).toBeUndefined();
    });

    it('Clean previous custom text styles before applying new ones', () => {
        const table = createTable(2, 2);

        addTextToTable(table);

        applyTableFormat(table as ReadonlyContentModelTable, {
            hasHeaderRow: true,
            hasFirstColumn: true,
            headerRowCustomStyles: {
                fontWeight: 'bold',
                italic: true,
                textAlign: 'center',
            },
            firstColumnCustomStyles: {
                fontWeight: 'bold',
                italic: true,
                textAlign: 'end',
            },
        });

        applyTableFormat(table as ReadonlyContentModelTable, {
            hasHeaderRow: true,
            hasFirstColumn: true,
            headerRowCustomStyles: {
                fontWeight: 'normal',
                italic: false,
            },
            firstColumnCustomStyles: {
                fontWeight: 'normal',
                italic: false,
            },
        });

        expect(table.rows[0].cells[0].format.textAlign).toBeUndefined();
        expect(table.rows[0].cells[1].format.textAlign).toBeUndefined();
        expect(table.rows[1].cells[0].format.textAlign).toBeUndefined();

        table.rows.forEach((row, rowIndex) =>
            row.cells.forEach((cell, cellIndex) => {
                if (rowIndex == 0 || cellIndex == 0) {
                    const firstBlock = cell.blocks[0];

                    expect(cell.format.fontWeight).toBe('normal');
                    expect(firstBlock.blockType).toBe('Paragraph');

                    if (firstBlock.blockType == 'Paragraph') {
                        expect(firstBlock.segments[0].format.fontWeight).toBe('normal');
                        expect(firstBlock.segments[0].format.italic).toBeUndefined();
                    }
                }
            })
        );
    });

    describe('Banded rows and columns background color logic', () => {
        it('should apply bgColorOdd to odd rows when hasBandedRows is true (no header)', () => {
            const table = createTable(4, 2);
            const bgColorOdd = '#FF0000';
            const bgColorEven = '#00FF00';

            applyTableFormat(table as ReadonlyContentModelTable, {
                topBorderColor: '#ABABAB',
                bottomBorderColor: '#ABABAB',
                verticalBorderColor: '#ABABAB',
                hasHeaderRow: false,
                hasFirstColumn: false,
                hasBandedRows: true,
                hasBandedColumns: false,
                bgColorEven: bgColorEven,
                bgColorOdd: bgColorOdd,
                headerRowColor: '#ABABAB',
                tableBorderFormat: TableBorderFormat.Default,
                verticalAlign: null,
            });

            // With hasHeaderRow: false, bandedRowMod = 1
            // Row 0: rowIndex % 2 != 1 => 0 != 1 => true => bgColorOdd
            // Row 1: rowIndex % 2 != 1 => 0 != 1 => false => bgColorEven
            // Row 2: rowIndex % 2 != 1 => 0 != 1 => true => bgColorOdd
            // Row 3: rowIndex % 2 != 1 => 1 != 1 => false => bgColorEven
            expect(table.rows[0].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[0].cells[1].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[1].cells[0].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[1].cells[1].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[2].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[2].cells[1].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[3].cells[0].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[3].cells[1].format.backgroundColor).toBe(bgColorEven);
        });

        it('should apply bgColorOdd starting from row 1 when hasBandedRows and hasHeaderRow are true', () => {
            const table = createTable(4, 2);
            const bgColorOdd = '#FF0000';
            const bgColorEven = '#00FF00';

            applyTableFormat(table as ReadonlyContentModelTable, {
                topBorderColor: '#ABABAB',
                bottomBorderColor: '#ABABAB',
                verticalBorderColor: '#ABABAB',
                hasHeaderRow: true,
                hasFirstColumn: false,
                hasBandedRows: true,
                hasBandedColumns: false,
                bgColorEven: bgColorEven,
                bgColorOdd: bgColorOdd,
                headerRowColor: '#ABABAB',
                tableBorderFormat: TableBorderFormat.Default,
                verticalAlign: null,
            });

            // With hasHeaderRow: true, bandedRowMod = 0
            // Row 0: is header row, gets headerRowColor (#ABABAB)
            // Row 1: rowIndex % 2 != 0 => 1 != 0 => true => bgColorOdd
            // Row 2: rowIndex % 2 != 0 => 0 != 0 => false => bgColorEven
            // Row 3: rowIndex % 2 != 0 => 1 != 0 => true => bgColorOdd
            expect(table.rows[0].cells[0].format.backgroundColor).toBe('#ABABAB'); // header row
            expect(table.rows[1].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[1].cells[1].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[2].cells[0].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[2].cells[1].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[3].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[3].cells[1].format.backgroundColor).toBe(bgColorOdd);
        });

        it('should apply bgColorOdd to odd columns when hasBandedColumns is true (no first column)', () => {
            const table = createTable(2, 4);
            const bgColorOdd = '#FF0000';
            const bgColorEven = '#00FF00';

            applyTableFormat(table as ReadonlyContentModelTable, {
                topBorderColor: '#ABABAB',
                bottomBorderColor: '#ABABAB',
                verticalBorderColor: '#ABABAB',
                hasHeaderRow: false,
                hasFirstColumn: false,
                hasBandedRows: false,
                hasBandedColumns: true,
                bgColorEven: bgColorEven,
                bgColorOdd: bgColorOdd,
                headerRowColor: '#ABABAB',
                tableBorderFormat: TableBorderFormat.Default,
                verticalAlign: null,
            });

            // With hasFirstColumn: false, bandedColumnMod = 1
            // Col 0: colIndex % 2 != 1 => 0 != 1 => true => bgColorOdd
            // Col 1: colIndex % 2 != 1 => 1 != 1 => false => bgColorEven
            // Col 2: colIndex % 2 != 1 => 0 != 1 => true => bgColorOdd
            // Col 3: colIndex % 2 != 1 => 1 != 1 => false => bgColorEven
            expect(table.rows[0].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[0].cells[1].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[0].cells[2].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[0].cells[3].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[1].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[1].cells[1].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[1].cells[2].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[1].cells[3].format.backgroundColor).toBe(bgColorEven);
        });

        it('should apply bgColorOdd starting from col 1 when hasBandedColumns and hasFirstColumn are true', () => {
            const table = createTable(2, 4);
            const bgColorOdd = '#FF0000';
            const bgColorEven = '#00FF00';

            applyTableFormat(table as ReadonlyContentModelTable, {
                topBorderColor: '#ABABAB',
                bottomBorderColor: '#ABABAB',
                verticalBorderColor: '#ABABAB',
                hasHeaderRow: false,
                hasFirstColumn: true,
                hasBandedRows: false,
                hasBandedColumns: true,
                bgColorEven: bgColorEven,
                bgColorOdd: bgColorOdd,
                headerRowColor: '#ABABAB',
                tableBorderFormat: TableBorderFormat.Default,
                verticalAlign: null,
            });

            // With hasFirstColumn: true, bandedColumnMod = 0
            // Col 0: colIndex % 2 != 0 => 0 != 0 => false => bgColorEven
            // Col 1: colIndex % 2 != 0 => 1 != 0 => true => bgColorOdd
            // Col 2: colIndex % 2 != 0 => 0 != 0 => false => bgColorEven
            // Col 3: colIndex % 2 != 0 => 1 != 0 => true => bgColorOdd
            expect(table.rows[0].cells[0].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[0].cells[1].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[0].cells[2].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[0].cells[3].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[1].cells[0].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[1].cells[1].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[1].cells[2].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[1].cells[3].format.backgroundColor).toBe(bgColorOdd);
        });

        it('should combine banded rows and columns (bgColorOdd if either condition is true)', () => {
            const table = createTable(3, 3);
            const bgColorOdd = '#FF0000';
            const bgColorEven = '#00FF00';

            applyTableFormat(table as ReadonlyContentModelTable, {
                topBorderColor: '#ABABAB',
                bottomBorderColor: '#ABABAB',
                verticalBorderColor: '#ABABAB',
                hasHeaderRow: false,
                hasFirstColumn: false,
                hasBandedRows: true,
                hasBandedColumns: true,
                bgColorEven: bgColorEven,
                bgColorOdd: bgColorOdd,
                headerRowColor: '#ABABAB',
                tableBorderFormat: TableBorderFormat.Default,
                verticalAlign: null,
            });

            // With hasHeaderRow: false, bandedRowMod = 1
            // With hasFirstColumn: false, bandedColumnMod = 1
            // Cell gets bgColorOdd if (colIndex % 2 != 1) OR (rowIndex % 2 != 1)
            //
            // Row 0: rowIndex % 2 != 1 => true
            //   Col 0: (0 % 2 != 1) || true => true => bgColorOdd
            //   Col 1: (1 % 2 != 1) || true => true => bgColorOdd
            //   Col 2: (0 % 2 != 1) || true => true => bgColorOdd
            // Row 1: rowIndex % 2 != 1 => false
            //   Col 0: true || false => true => bgColorOdd
            //   Col 1: false || false => false => bgColorEven
            //   Col 2: true || false => true => bgColorOdd
            // Row 2: rowIndex % 2 != 1 => true
            //   Col 0: true || true => true => bgColorOdd
            //   Col 1: false || true => true => bgColorOdd
            //   Col 2: true || true => true => bgColorOdd
            expect(table.rows[0].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[0].cells[1].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[0].cells[2].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[1].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[1].cells[1].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[1].cells[2].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[2].cells[0].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[2].cells[1].format.backgroundColor).toBe(bgColorOdd);
            expect(table.rows[2].cells[2].format.backgroundColor).toBe(bgColorOdd);
        });

        it('should use bgColorEven as default when neither banded rows nor columns', () => {
            const table = createTable(2, 2);
            const bgColorOdd = '#FF0000';
            const bgColorEven = '#00FF00';

            applyTableFormat(table as ReadonlyContentModelTable, {
                topBorderColor: '#ABABAB',
                bottomBorderColor: '#ABABAB',
                verticalBorderColor: '#ABABAB',
                hasHeaderRow: false,
                hasFirstColumn: false,
                hasBandedRows: false,
                hasBandedColumns: false,
                bgColorEven: bgColorEven,
                bgColorOdd: bgColorOdd,
                headerRowColor: '#ABABAB',
                tableBorderFormat: TableBorderFormat.Default,
                verticalAlign: null,
            });

            // When hasBandedRows and hasBandedColumns are both false, bgColorEven is used
            expect(table.rows[0].cells[0].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[0].cells[1].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[1].cells[0].format.backgroundColor).toBe(bgColorEven);
            expect(table.rows[1].cells[1].format.backgroundColor).toBe(bgColorEven);
        });
    });
});
