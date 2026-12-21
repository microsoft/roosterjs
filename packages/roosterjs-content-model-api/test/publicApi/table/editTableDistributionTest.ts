import { editTable } from '../../../lib/publicApi/table/editTable';
import {
    contentModelToDom,
    createContentModelDocument,
    createDomToModelContext,
    createModelToDomContext,
    createParagraph,
    createSelectionMarker,
    createTable,
    createTableCell,
    normalizeTable,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelDocument,
    ContentModelTable,
    IEditor,
} from 'roosterjs-content-model-types';

describe('editTable distribution', () => {
    let editor: jasmine.SpyObj<IEditor>;
    let model: ContentModelDocument;
    let table: ContentModelTable;
    let result: boolean | undefined;

    /**
     * Render the table, then store its rendered sizes in the model like recalculateTableSize does
     */
    function renderAndMeasure(tableModel: ContentModelTable) {
        const doc = createContentModelDocument();
        const div = document.createElement('div');

        doc.blocks.push(tableModel);
        document.body.appendChild(div);

        try {
            contentModelToDom(document, div, doc, createModelToDomContext());

            const tableElement = div.querySelector('table')!;
            const rows = Array.from(tableElement.rows);
            const columnWidths = Array.from(rows[0].cells).map(
                cell => cell.getBoundingClientRect().width
            );
            const rowHeights = rows.map(row => row.getBoundingClientRect().height);

            tableModel.widths = [...columnWidths];
            tableModel.rows.forEach((row, index) => (row.height = rowHeights[index]));

            return {
                tableWidth: tableElement.getBoundingClientRect().width,
                columnWidths,
                rowHeights,
            };
        } finally {
            div.remove();
        }
    }

    beforeEach(() => {
        editor = jasmine.createSpyObj<IEditor>('editor', [
            'focus',
            'formatContentModel',
            'getEnvironment',
        ]);
        editor.getEnvironment.and.returnValue({
            document,
            domToModelSettings: {
                builtIn: {},
                customized: {},
                calculated: createDomToModelContext(),
            },
            modelToDomSettings: {
                builtIn: {},
                customized: {},
                calculated: createModelToDomContext(),
            },
        });
        model = createContentModelDocument();
        result = undefined;
        editor.formatContentModel.and.callFake(callback => {
            result = callback(model, {
                newEntities: [],
                deletedEntities: [],
                newImages: [],
            });
        });
    });

    function addCaret(row: number, column: number) {
        const paragraph = createParagraph();
        paragraph.segments.push(createSelectionMarker());
        table.rows[row].cells[column].blocks.push(paragraph);
    }

    it('does not change an empty document', () => {
        editTable(editor, 'distributeColumns');

        expect(result).toBeFalse();
        expect(model.blocks).toEqual([]);

        editTable(editor, 'distributeRows');

        expect(result).toBeFalse();
        expect(model.blocks).toEqual([]);
    });

    (['distributeColumns', 'distributeRows'] as const).forEach(operation => {
        it(`${operation} uses standard table normalization when sizes are unknown`, () => {
            table = createTable(2);
            table.widths = [0, 0];
            table.dataset.editingInfo = '{}';
            table.cachedElement = document.createElement('table');
            table.rows.forEach(row => {
                row.height = 0;
                row.cachedElement = document.createElement('tr');
                row.cells = [createTableCell(), createTableCell()];
                row.cells.forEach(cell => {
                    cell.isSelected = true;
                });
            });
            model.blocks.push(table);

            editTable(editor, operation);

            expect(result).toBeTrue();
            expect(table.widths).toEqual([0, 0]);
            expect(table.rows.map(row => row.height)).toEqual([22, 22]);
            expect(table.dataset.editingInfo).not.toBe('{}');
            expect(table.format.borderCollapse).toBeTrue();
            expect(table.cachedElement).toBeUndefined();
            table.rows.forEach(row => {
                expect(row.cachedElement).toBeUndefined();
                row.cells.forEach(cell => {
                    expect(cell.blocks.length).toBe(1);
                    expect(cell.format.useBorderBox).toBeTrue();
                    expect(cell.isSelected).toBeTrue();
                });
            });
        });
    });

    describe('columns', () => {
        beforeEach(() => {
            table = createTable(2);
            table.widths = [100, 200, 60, 140];
            table.rows.forEach(row => {
                row.height = 40;
                row.cells = [
                    createTableCell(),
                    createTableCell(),
                    createTableCell(),
                    createTableCell(),
                ];
            });
            model.blocks.push(table);
        });

        it('distributes the selected columns and keeps other columns and table width', () => {
            table.format.width = '500px';
            table.rows[0].cells[0].isSelected = true;
            table.rows[0].cells[1].isSelected = true;
            table.rows[0].cells[2].isSelected = true;

            editTable(editor, 'distributeColumns');

            expect(table.widths).toEqual([120, 120, 120, 140]);
            expect(table.rows.map(row => row.height)).toEqual([40, 40]);
            expect(table.format.width).toBe('500px');
            expect(table.rows[0].cells[0].isSelected).toBeTrue();
            expect(result).toBeTrue();
            expect(editor.focus).toHaveBeenCalledTimes(2);
            expect(editor.formatContentModel).toHaveBeenCalledWith(
                jasmine.any(Function),
                { apiName: 'editTable', selectionOverride: undefined },
                { recalculateTableSize: 'selected' }
            );
        });

        it('distributes whole columns when only some cells of the columns are selected', () => {
            table.rows[1].cells[1].isSelected = true;
            table.rows[1].cells[2].isSelected = true;

            editTable(editor, 'distributeColumns');

            expect(table.widths).toEqual([100, 130, 130, 140]);
        });

        it('distributes all columns for a caret in a cell', () => {
            addCaret(1, 2);

            editTable(editor, 'distributeColumns');

            expect(table.widths).toEqual([125, 125, 125, 125]);
            expect(result).toBeTrue();
        });

        it('distributes all columns when a single column is selected', () => {
            table.rows[0].cells[3].isSelected = true;
            table.rows[1].cells[3].isSelected = true;

            editTable(editor, 'distributeColumns');

            expect(table.widths).toEqual([125, 125, 125, 125]);
        });

        it('includes all columns covered by a selected merged cell', () => {
            table.rows[0].cells[2].spanLeft = true;
            table.rows[0].cells[1].isSelected = true;
            table.rows[0].cells[2].isSelected = true;
            table.rows[0].cells[3].isSelected = true;

            editTable(editor, 'distributeColumns');

            expect(table.widths).toEqual([100, 400 / 3, 400 / 3, 400 / 3]);
            expect(table.rows[0].cells[2].spanLeft).toBeTrue();
        });

        it('expands a selected merged cell to all the columns it covers', () => {
            table.rows[0].cells[2].spanLeft = true;
            table.rows[0].cells[0].isSelected = true;
            table.rows[0].cells[1].isSelected = true;

            editTable(editor, 'distributeColumns');

            expect(table.widths).toEqual([120, 120, 120, 140]);
        });

        it('distributes all columns for a caret in a merged cell spanning one column', () => {
            table.rows[1].cells[0].spanAbove = true;
            addCaret(0, 0);

            editTable(editor, 'distributeColumns');

            expect(table.widths).toEqual([125, 125, 125, 125]);
        });

        it('replaces explicit cell sizes with the table sizes in the DOM', () => {
            table.rows[0].cells[0].isSelected = true;
            table.rows[0].cells[1].isSelected = true;
            table.rows.forEach(row =>
                row.cells.forEach((cell, column) => {
                    cell.cachedElement = document.createElement('td');
                    cell.format.width = table.widths[column] + 'px';
                    cell.format.height = '40px';
                })
            );

            editTable(editor, 'distributeColumns');

            table.rows.forEach(row =>
                row.cells.forEach(cell => {
                    expect(cell.cachedElement).toBeUndefined();
                    expect(cell.format.useBorderBox).toBeTrue();
                    expect(cell.format.width).toBeUndefined();
                    expect(cell.format.height).toBeUndefined();
                })
            );

            const div = document.createElement('div');
            contentModelToDom(document, div, model, createModelToDomContext());
            const cells = div.querySelectorAll('td');

            expect(cells[0].style.width).toBe('150px');
            expect(cells[0].style.height).toBe('40px');
            expect(cells[1].style.width).toBe('150px');
            expect(cells[2].style.width).toBe('60px');
            expect(cells[4].style.width).toBe('150px');
            expect(cells[4].style.height).toBe('40px');
        });

        it('keeps explicit cell heights when row heights are unknown', () => {
            table.rows.forEach(row => {
                row.height = 0;
                row.cells.forEach(cell => (cell.format.height = '40px'));
            });
            addCaret(0, 0);

            editTable(editor, 'distributeColumns');

            table.rows.forEach(row =>
                row.cells.forEach(cell => {
                    expect(cell.format.width).toBeUndefined();
                    expect(cell.format.height).toBe('40px');
                })
            );
        });

        it('keeps the rendered row heights of cells with padding', () => {
            table.rows.forEach(row =>
                row.cells.forEach(cell => {
                    cell.format.height = '40px';
                    cell.format.paddingTop = '10px';
                    cell.format.paddingBottom = '10px';
                })
            );
            addCaret(0, 0);
            normalizeTable(table);

            const before = renderAndMeasure(table);

            editTable(editor, 'distributeColumns');

            const after = renderAndMeasure(table);

            expect(after.rowHeights).toEqual(before.rowHeights);
        });

        it('does not change a table without selection', () => {
            editTable(editor, 'distributeColumns');

            expect(result).toBeFalse();
            expect(table.widths).toEqual([100, 200, 60, 140]);
        });

        it('keeps widths when the table has a single column', () => {
            table.widths = [100];
            table.rows.forEach(row => (row.cells = [createTableCell()]));
            addCaret(0, 0);

            editTable(editor, 'distributeColumns');

            expect(result).toBeTrue();
            expect(table.widths).toEqual([100]);
        });

        it('keeps unknown column widths', () => {
            table.widths = [0, 0, 0, 0];
            addCaret(0, 0);

            editTable(editor, 'distributeColumns');

            expect(result).toBeTrue();
            expect(table.widths).toEqual([0, 0, 0, 0]);
        });
    });

    describe('rows', () => {
        beforeEach(() => {
            table = createTable(4);
            table.widths = [100, 120];
            table.rows.forEach(row => (row.cells = [createTableCell(), createTableCell()]));
            [30, 90, 60, 40].forEach((height, index) => (table.rows[index].height = height));
            model.blocks.push(table);
        });

        function getHeights() {
            return table.rows.map(row => row.height);
        }

        it('distributes the selected rows and keeps other rows and table height', () => {
            table.format.height = '220px';
            table.rows[0].cells[1].isSelected = true;
            table.rows[1].cells[1].isSelected = true;
            table.rows[2].cells[1].isSelected = true;

            editTable(editor, 'distributeRows');

            expect(getHeights()).toEqual([60, 60, 60, 40]);
            expect(table.widths).toEqual([100, 120]);
            expect(table.format.height).toBe('220px');
            expect(table.rows[0].cells[1].isSelected).toBeTrue();
            expect(result).toBeTrue();
            expect(editor.focus).toHaveBeenCalledTimes(2);
            expect(editor.formatContentModel).toHaveBeenCalledWith(
                jasmine.any(Function),
                { apiName: 'editTable', selectionOverride: undefined },
                { recalculateTableSize: 'selected' }
            );
        });

        it('distributes all rows for a caret in a cell', () => {
            addCaret(3, 0);

            editTable(editor, 'distributeRows');

            expect(getHeights()).toEqual([55, 55, 55, 55]);
            expect(result).toBeTrue();
        });

        it('distributes all rows when a single row is selected', () => {
            table.rows[1].cells[0].isSelected = true;
            table.rows[1].cells[1].isSelected = true;

            editTable(editor, 'distributeRows');

            expect(getHeights()).toEqual([55, 55, 55, 55]);
        });

        it('expands a selected merged cell to all the rows it covers', () => {
            table.rows[2].cells[0].spanAbove = true;
            table.rows[0].cells[0].isSelected = true;
            table.rows[1].cells[0].isSelected = true;

            editTable(editor, 'distributeRows');

            expect(getHeights()).toEqual([60, 60, 60, 40]);
            expect(table.rows[2].cells[0].spanAbove).toBeTrue();
        });

        it('includes all rows covered by a merged cell selected by a caret', () => {
            table.rows[1].cells[0].spanAbove = true;
            addCaret(0, 0);

            editTable(editor, 'distributeRows');

            expect(getHeights()).toEqual([60, 60, 60, 40]);
        });

        it('writes the new height as a minimum cell height and replaces explicit cell sizes', () => {
            table.rows[0].cells[0].isSelected = true;
            table.rows[1].cells[0].isSelected = true;
            table.rows.forEach(row =>
                row.cells.forEach((cell, column) => {
                    cell.cachedElement = document.createElement('td');
                    cell.format.width = table.widths[column] + 'px';
                    cell.format.height = row.height + 'px';
                })
            );

            editTable(editor, 'distributeRows');

            table.rows.forEach(row =>
                row.cells.forEach(cell => {
                    expect(cell.cachedElement).toBeUndefined();
                    expect(cell.format.useBorderBox).toBeTrue();
                    expect(cell.format.height).toBeUndefined();
                    expect(cell.format.width).toBeUndefined();
                })
            );

            const div = document.createElement('div');
            contentModelToDom(document, div, model, createModelToDomContext());
            const rows = div.querySelectorAll('tr');

            expect(rows[0].cells[0].style.height).toBe('60px');
            expect(rows[0].cells[0].style.width).toBe('100px');
            expect(rows[1].cells[1].style.height).toBe('60px');
            expect(rows[1].cells[1].style.width).toBe('120px');
            expect(rows[2].cells[0].style.height).toBe('60px');
            expect(rows[3].cells[0].style.height).toBe('40px');
        });

        it('keeps explicit cell widths when column widths are unknown', () => {
            table.widths = [0, 0];
            table.rows.forEach(row => row.cells.forEach(cell => (cell.format.width = '100px')));
            addCaret(0, 0);

            editTable(editor, 'distributeRows');

            table.rows.forEach(row =>
                row.cells.forEach(cell => {
                    expect(cell.format.height).toBeUndefined();
                    expect(cell.format.width).toBe('100px');
                })
            );
        });

        it('keeps the rendered table width of cells with padding', () => {
            table.rows.forEach(row =>
                row.cells.forEach((cell, column) => {
                    cell.format.width = [100, 200][column] + 'px';
                    cell.format.paddingLeft = '10px';
                    cell.format.paddingRight = '10px';
                })
            );
            addCaret(0, 0);
            normalizeTable(table);

            const before = renderAndMeasure(table);

            editTable(editor, 'distributeRows');

            const after = renderAndMeasure(table);

            expect(after.tableWidth).toBe(before.tableWidth);
            expect(after.columnWidths).toEqual(before.columnWidths);
        });

        it('lets a row grow beyond the distributed height when its content needs more room', () => {
            table.rows[0].cells[0].isSelected = true;
            table.rows[1].cells[0].isSelected = true;

            editTable(editor, 'distributeRows');

            const div = document.createElement('div');
            document.body.appendChild(div);

            try {
                contentModelToDom(document, div, model, createModelToDomContext());
                const td = div.querySelector('td')!;
                td.innerHTML = '<div style="height: 200px"></div>';

                expect(td.style.height).toBe('60px');
                expect(td.getBoundingClientRect().height).toBeGreaterThanOrEqual(200);
            } finally {
                div.remove();
            }
        });

        it('does not change a table without selection', () => {
            editTable(editor, 'distributeRows');

            expect(result).toBeFalse();
            expect(getHeights()).toEqual([30, 90, 60, 40]);
        });

        it('keeps heights when the table has a single row', () => {
            table.rows = [table.rows[0]];
            addCaret(0, 0);

            editTable(editor, 'distributeRows');

            expect(result).toBeTrue();
            expect(getHeights()).toEqual([30]);
        });

        it('normalizes unknown row heights without distributing them', () => {
            table.rows.forEach(row => (row.height = 0));
            addCaret(0, 0);

            editTable(editor, 'distributeRows');

            expect(result).toBeTrue();
            expect(getHeights()).toEqual([22, 22, 22, 22]);
        });
    });
});
