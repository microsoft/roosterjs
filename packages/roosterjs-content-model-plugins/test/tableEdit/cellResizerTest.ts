import { ContentModelTable, EditorOptions, IEditor } from 'roosterjs-content-model-types';
import { Editor } from 'roosterjs-content-model-core';
import { getCMTableFromTable } from '../../lib/tableEdit/editors/utils/getTableFromContentModel';
import { getCurrentTable } from './TableEditTestHelper';
import { getModelTable } from './tableData';
import { TableEditPlugin } from '../../lib/tableEdit/TableEditPlugin';
import {
    CellResizerContext,
    CellResizerInitValue,
    createCellResizer,
    onDragStart,
    onDraggingHorizontal,
    onDraggingVertical,
} from '../../lib/tableEdit/editors/features/CellResizer';
import type { TableEditFeature } from '../../lib/tableEdit/editors/features/TableEditFeature';

describe('Cell resizer terminal row hit surface', () => {
    let root: HTMLDivElement;
    let editor: IEditor;
    let features: TableEditFeature[];

    beforeEach(() => {
        root = document.createElement('div');
        document.body.appendChild(root);
        editor = new Editor(root);
        features = [];
    });

    afterEach(() => {
        features.forEach(feature => {
            feature.featureHandler.dispose();
            feature.div.remove();
        });
        editor.dispose();
        root.remove();
    });

    function setup(heights: number[], rowSpan = 1, footer = false) {
        const table = document.createElement('table');
        table.style.cssText = 'border-collapse:collapse;width:240px';
        const body = table.createTBody();
        heights.forEach((height, index) => {
            const row = body.insertRow();
            row.style.height = height + 'px';
            if (index === 0) {
                const td = row.insertCell();
                td.rowSpan = rowSpan;
                td.style.cssText = 'padding:0;border:0';
            }
            const td = row.insertCell();
            td.style.cssText = 'padding:0;border:0';
        });
        if (footer) {
            const row = table.createTFoot().insertRow();
            row.style.height = '40px';
            row.insertCell().style.cssText = 'padding:0;border:0';
        }
        root.appendChild(table);
        return table;
    }

    function resizer(table: HTMLTableElement, horizontal = true, rtl = false) {
        const feature = createCellResizer(
            editor,
            table.rows[0].cells[0],
            table,
            rtl,
            horizontal,
            () => {},
            () => false
        )!;
        features.push(feature);
        return feature.div;
    }

    function checkTiny(table: HTMLTableElement, terminalRow: number) {
        const td = table.rows[0].cells[0];
        const cell = td.getBoundingClientRect();
        const row = table.rows[terminalRow].getBoundingClientRect();
        const trigger = resizer(table);
        const band = trigger.getBoundingClientRect();
        expect(band.height).toBeGreaterThan(0);
        expect(band.height).toBeLessThan(row.height / 4);
        expect(band.bottom).toBeCloseTo(cell.bottom, 1);
        expect(band.left).toBe(cell.left);
        expect(band.width).toBe(cell.width);
        [0.25, 0.5, 0.75].forEach(fraction => {
            const hit = document.elementFromPoint(
                cell.left + cell.width / 2,
                row.top + row.height * fraction
            );
            expect(td.contains(hit)).toBeTrue();
        });
        expect(document.elementFromPoint(band.left + band.width / 2, band.bottom - 0.5)).toBe(
            trigger
        );
    }

    it('leaves the interior of a visible eight-pixel row available', () => {
        checkTiny(setup([8]), 0);
    });

    it('uses the tiny terminal row instead of a tall spanning cell', () => {
        checkTiny(setup([24, 8], 2), 1);
    });

    it('clamps an oversized rowspan to its section, not the following footer', () => {
        checkTiny(setup([24, 8], 20, true), 1);
    });

    it('interprets rowspan zero as the remaining rows of this section', () => {
        checkTiny(setup([24, 8], 0, true), 1);
    });

    it('positions in viewport pixels under zoom without a second scale conversion', () => {
        root.style.setProperty('zoom', '1.5');
        root.style.marginTop = '35px';
        checkTiny(setup([8]), 0);
    });

    it('keeps the normal four-pixel horizontal band', () => {
        const table = setup([24]);
        const cell = table.rows[0].cells[0].getBoundingClientRect();
        const band = resizer(table).getBoundingClientRect();
        expect(band.height).toBe(4);
        expect(band.bottom).toBe(cell.bottom);
    });

    it('retains the existing bounded fallback for zero-height rows', () => {
        const table = setup([0]);
        expect(table.rows[0].getBoundingClientRect().height).toBe(0);
        expect(resizer(table).getBoundingClientRect().height).toBe(4);
    });

    [false, true].forEach(rtl => {
        it('preserves the vertical target and edge for RTL=' + rtl, () => {
            const table = setup([8]);
            const cell = table.rows[0].cells[0].getBoundingClientRect();
            const band = resizer(table, false, rtl).getBoundingClientRect();
            expect(band.width).toBe(4);
            expect(band.height).toBe(cell.height);
            expect(band.left).toBe((rtl ? cell.left : cell.right) - 3);
        });
    });
});

describe('Cell Resizer tests', () => {
    let editor: IEditor;
    let id = 'tableCellResizerContainerId';
    let targetId = 'tableCellResizerTestId';
    let tableEdit: TableEditPlugin;
    let node: HTMLDivElement;
    let cmTable: ContentModelTable;

    beforeEach(() => {
        document.body.innerHTML = '';
        node = document.createElement('div');
        node.id = id;
        document.body.insertBefore(node, document.body.childNodes[0]);
        tableEdit = new TableEditPlugin();
        cmTable = getModelTable(targetId);

        let options: EditorOptions = {
            plugins: [tableEdit],
            initialModel: {
                blockGroupType: 'Document',
                blocks: [{ ...cmTable }],
                format: {},
            },
        };

        editor = new Editor(node, options);
    });

    afterEach(() => {
        editor.dispose();
        const div = document.getElementById(id);
        div?.parentNode?.removeChild(div);
        node.parentElement?.removeChild(node);
    });

    it('Resize - onDragStart', () => {
        //Arrange
        node.style.height = '500px';
        node.style.overflowX = 'auto';
        node.scrollTop = 0;
        const target = document.getElementById(targetId);
        editor.focus();

        if (!target) {
            fail('Table not found');
            return;
        }

        const targetTd = (target as HTMLTableElement).rows[0].cells[0];

        const onStartSpy = jasmine.createSpy('onStart');
        const context: CellResizerContext = {
            editor: editor,
            td: targetTd as HTMLTableCellElement,
            table: target as HTMLTableElement,
            isRTL: false,
            zoomScale: 1,
            onStart: onStartSpy,
            originalWidth: 0,
        };
        const editorCMTable = getCMTableFromTable(editor, target as HTMLTableElement);

        //Act
        const initvalue = onDragStart(context, {} as MouseEvent);

        //Assert
        expect(onStartSpy).toHaveBeenCalled();
        expect(initvalue.cmTable).toEqual(editorCMTable);
        expect(initvalue.allWidths).toEqual(editorCMTable.widths);
        expect(initvalue.anchorColumn).toEqual(0);
        expect(initvalue.anchorRow).toEqual(0);
        expect(initvalue.anchorRowHeight).toEqual(editorCMTable.rows[0].height);
    });

    describe('Resize - onDragging', () => {
        /************************ Resizing row related tests ************************/

        function resizeRowTest(
            growth: number,
            cellRow: number,
            cellColumn: number,
            nextColumn: number
        ) {
            //Arrange
            node.style.height = '500px';
            node.style.width = '500px';
            node.style.overflowX = 'auto';
            node.scrollTop = 0;
            const target = document.getElementById(targetId);
            editor.focus();

            if (!target) {
                fail('Table not found');
                return;
            }

            const initValue: CellResizerInitValue = {
                cmTable: cmTable,
                anchorColumn: cellColumn,
                anchorRow: cellRow,
                anchorRowHeight: cmTable.rows[cellRow].height,
                allWidths: cmTable.widths,
                nextColumn,
            };

            const targetTd = (target as HTMLTableElement).rows[cellRow].cells[cellColumn];

            const onStartSpy = jasmine.createSpy('onStart');
            const context: CellResizerContext = {
                editor: editor,
                td: targetTd as HTMLTableCellElement,
                table: target as HTMLTableElement,
                isRTL: false,
                zoomScale: 1,
                onStart: onStartSpy,
                originalWidth: 0,
            };
            const delta = 10 * growth;
            const beforeHeight = getCurrentTable(editor).rows[cellRow].getBoundingClientRect()
                .height;

            //Act
            const dragHResult = onDraggingHorizontal(
                context,
                {} as MouseEvent,
                initValue,
                0,
                delta
            );

            //Assert
            const afterHeight = getCurrentTable(editor).rows[cellRow].getBoundingClientRect()
                .height;
            expect(dragHResult).toBeTrue();
            growth > 0
                ? expect(afterHeight).toBeGreaterThan(beforeHeight)
                : expect(afterHeight).toBeLessThan(beforeHeight);
        }

        it('increases the height of the first row', () => {
            resizeRowTest(1, 0, 0, 1);
        });

        it('increases the height of the last row', () => {
            const MODEL_TABLE = cmTable;
            resizeRowTest(1, MODEL_TABLE.rows.length - 1, MODEL_TABLE.widths.length - 1, -1);
        });

        it('decreases the height of the first row', () => {
            resizeRowTest(-1, 0, 0, 1);
        });

        it('decreases the height of the last row', () => {
            const MODEL_TABLE = cmTable;
            resizeRowTest(-1, MODEL_TABLE.rows.length - 1, MODEL_TABLE.widths.length - 1, -1);
        });

        /************************ Resizing column related tests ************************/

        function resizeColumnTest(
            growth: number,
            cellRow: number,
            cellColumn: number,
            nextColumn: number
        ) {
            //Arrange
            node.style.height = '500px';
            node.style.width = '500px';
            node.style.overflowX = 'auto';
            node.scrollTop = 0;
            const target = document.getElementById(targetId);
            editor.focus();

            if (!target) {
                fail('Table not found');
                return;
            }

            const initValue: CellResizerInitValue = {
                cmTable: cmTable,
                anchorColumn: cellColumn,
                anchorRow: cellRow,
                anchorRowHeight: cmTable.rows[cellRow].height,
                allWidths: cmTable.widths,
                nextColumn,
            };

            const targetTd = (target as HTMLTableElement).rows[cellRow].cells[cellColumn];

            const onStartSpy = jasmine.createSpy('onStart');
            const context: CellResizerContext = {
                editor: editor,
                td: targetTd as HTMLTableCellElement,
                table: target as HTMLTableElement,
                isRTL: false,
                zoomScale: 1,
                onStart: onStartSpy,
                originalWidth: 0,
            };
            const delta = 10 * growth;
            const beforeWidth = getCurrentTable(editor).rows[cellRow].cells[
                cellColumn
            ].getBoundingClientRect().width;
            const beforeNextWidth =
                cellColumn < cmTable.widths.length - 1
                    ? getCurrentTable(editor).rows[cellRow].cells[
                          cellColumn + 1
                      ].getBoundingClientRect().width
                    : undefined;

            //Act
            const dragVResult = onDraggingVertical(context, {} as MouseEvent, initValue, delta);

            //Assert
            const afterWidth = getCurrentTable(editor).rows[cellRow].cells[
                cellColumn
            ].getBoundingClientRect().width;
            const afterNextWidth =
                cellColumn < cmTable.widths.length - 1
                    ? getCurrentTable(editor).rows[cellRow].cells[
                          cellColumn + 1
                      ].getBoundingClientRect().width
                    : undefined;
            expect(dragVResult).toBeTrue();
            growth > 0
                ? expect(afterWidth).toBeGreaterThan(beforeWidth)
                : expect(afterWidth).toBeLessThan(beforeWidth);

            if (beforeNextWidth && afterNextWidth) {
                growth > 0
                    ? expect(afterNextWidth).toBeLessThan(beforeNextWidth)
                    : expect(afterNextWidth).toBeGreaterThan(beforeNextWidth);
            }
        }

        it('increases the width of the first column', () => {
            resizeColumnTest(1, 0, 0, 1);
        });

        it('increases the width of the last column', () => {
            const MODEL_TABLE = cmTable;
            resizeColumnTest(1, MODEL_TABLE.rows.length - 1, MODEL_TABLE.widths.length - 1, -1);
        });

        it('decreases the width of the first column', () => {
            resizeColumnTest(-1, 0, 0, 1);
        });

        it('decreases the width of the last column', () => {
            const MODEL_TABLE = cmTable;
            resizeColumnTest(-1, MODEL_TABLE.rows.length - 1, MODEL_TABLE.widths.length - 1, -1);
        });
    });
});
