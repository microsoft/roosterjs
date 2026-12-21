import * as handleBlock from '../../../lib/modelToDom/handlers/handleBlock';
import * as reuseCachedElement from '../../../lib/domUtils/reuseCachedElement';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { createTable } from '../../../lib/modelApi/creators/createTable';
import { createTableCell } from '../../../lib/modelApi/creators/createTableCell';
import { createContentModelDocument } from '../../../lib/modelApi/creators/createContentModelDocument';
import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { tableProcessor } from '../../../lib/domToModel/processors/tableProcessor';
import { handleTable } from '../../../lib/modelToDom/handlers/handleTable';
import {
    DomIndexer,
    ContentModelTable,
    ContentModelTableRow,
    ModelToDomContext,
} from 'roosterjs-content-model-types';

describe('handleTable', () => {
    let context: ModelToDomContext;

    beforeEach(() => {
        spyOn(handleBlock, 'handleBlock');
        context = createModelToDomContext({ allowCacheElement: true });
    });

    function runTest(model: ContentModelTable, expectedInnerHTML: string) {
        const div = document.createElement('div');
        handleTable(document, div, model, context, null);
        expect(div.innerHTML).toBe(expectedInnerHTML);

        if (expectedInnerHTML) {
            expect((div.firstChild as HTMLElement).tagName).toBe('TABLE');
            expect(context.rewriteFromModel).toEqual({
                addedBlockElements: [div.firstChild as HTMLElement],
                removedBlockElements: [],
            });
        }
    }

    it('Empty table', () => {
        runTest(
            {
                blockType: 'Table',
                rows: [],
                format: {},
                widths: [],
                dataset: {},
            },
            ''
        );
    });

    it('renders window columns proportionally, including a merged cell', () => {
        const table = createTable(2, {
            width: '100%',
            tableLayout: 'fixed',
        });
        table.widths = [50, 100, 50];
        table.rows[0].cells = [createTableCell(), createTableCell(true), createTableCell()];
        table.rows[1].cells = [createTableCell(), createTableCell(), createTableCell()];
        const div = document.createElement('div');

        handleTable(document, div, table, context, null);

        const cells = div.querySelectorAll('td');
        expect(cells[0].colSpan).toBe(2);
        expect(cells[0].style.width).toBe('75%');
        expect(cells[1].style.width).toBe('25%');
        expect(cells[2].style.width).toBe('25%');
        expect(cells[3].style.width).toBe('50%');
        expect(Array.from(div.querySelectorAll('col')).map(col => col.style.width)).toEqual([
            '25%',
            '50%',
            '25%',
        ]);
    });

    it('does not add column tracks without a positive table width', () => {
        [undefined, 'auto', '0px'].forEach(width => {
            const table = createTable(1, { width, tableLayout: 'fixed' });
            table.widths = [50, 150];
            table.rows[0].cells = [createTableCell(), createTableCell()];
            const div = document.createElement('div');

            handleTable(document, div, table, context, null);

            expect(div.querySelector('colgroup')).toBeNull();
        });
    });

    it('does not reintroduce measured or parsed cell widths for content sizing', () => {
        const table = createTable(1, { width: 'auto', tableLayout: 'auto', maxWidth: '100%' });
        table.widths = [50, 150];
        table.rows[0].cells = [
            createTableCell(false, false, false, { width: 'auto' }),
            createTableCell(false, false, false, { width: 'auto' }),
        ];
        const div = document.createElement('div');

        handleTable(document, div, table, context, null);

        expect(div.querySelectorAll('td')[0].style.width).toBe('auto');
        expect(div.querySelectorAll('td')[1].style.width).toBe('auto');
    });

    it('keeps responsive column tracks through detached DOM/model round trips', () => {
        const table = createTable(1, {
            width: '100%',
            tableLayout: 'fixed',
        });
        table.widths = [50, 150];
        table.rows[0].cells = [createTableCell(), createTableCell()];
        const first = document.createElement('div');
        handleTable(document, first, table, context, null);
        const doc = createContentModelDocument();
        tableProcessor(doc, first.firstChild as HTMLTableElement, createDomToModelContext());
        const parsed = doc.blocks[0];
        expect(parsed.blockType).toBe('Table');

        if (parsed.blockType == 'Table') {
            const second = document.createElement('div');
            handleTable(document, second, parsed, createModelToDomContext(), null);
            expect(second.querySelector('table')?.style.width).toBe('100%');
            expect(Array.from(second.querySelectorAll('col')).map(col => col.style.width)).toEqual([
                '25%',
                '75%',
            ]);
        }
    });

    it('Table with all empty rows', () => {
        runTest(
            {
                blockType: 'Table',
                rows: [
                    { format: {}, height: 0, cells: [] },
                    { format: {}, height: 0, cells: [] },
                ],
                format: {},
                widths: [],
                dataset: {},
            },
            ''
        );
    });

    it('Regular 1 * 1 table', () => {
        runTest(
            {
                blockType: 'Table',
                rows: [{ format: {}, height: 0, cells: [createTableCell(1, 1, false)] }],
                format: {},
                widths: [],
                dataset: {},
            },
            '<table><tbody><tr><td></td></tr></tbody></table>'
        );
    });

    it('Regular 2 * 2 table', () => {
        const tdModel1 = createTableCell(1, 1, false);
        const tdModel2 = createTableCell(1, 1, false);
        const tdModel3 = createTableCell(1, 1, false);
        const tdModel4 = createTableCell(1, 1, false);
        runTest(
            {
                blockType: 'Table',
                rows: [
                    { format: {}, height: 0, cells: [tdModel1, tdModel2] },
                    { format: {}, height: 0, cells: [tdModel3, tdModel4] },
                ],
                format: {},
                widths: [],
                dataset: {},
            },
            '<table><tbody><tr><td></td><td></td></tr><tr><td></td><td></td></tr></tbody></table>'
        );
    });

    it('3 * 1 table with empty row', () => {
        const tdModel1 = createTableCell(1, 1, false);
        const tdModel2 = createTableCell(1, 1, false);
        runTest(
            {
                blockType: 'Table',
                rows: [
                    { format: {}, height: 0, cells: [tdModel1] },
                    { format: {}, height: 0, cells: [] },
                    { format: {}, height: 0, cells: [tdModel2] },
                ],
                format: {},
                widths: [],
                dataset: {},
            },
            '<table><tbody><tr><td></td></tr><tr><td></td></tr></tbody></table>'
        );
    });

    it('Table with spanLeft cell', () => {
        const tdModel1 = createTableCell(1, 1, false);
        const tdModel2 = createTableCell(1, 1, false);
        const tdModel3 = createTableCell(1, 1, false);
        runTest(
            {
                blockType: 'Table',
                rows: [
                    { format: {}, height: 0, cells: [tdModel1, createTableCell(2, 1, false)] },
                    { format: {}, height: 0, cells: [tdModel2, tdModel3] },
                ],
                format: {},
                widths: [],
                dataset: {},
            },
            '<table><tbody><tr><td colspan="2"></td></tr><tr><td></td><td></td></tr></tbody></table>'
        );
    });

    it('Table with spanAbove cell', () => {
        const tdModel1 = createTableCell(1, 1, false);
        const tdModel2 = createTableCell(1, 1, false);
        const tdModel3 = createTableCell(1, 1, false);
        runTest(
            {
                blockType: 'Table',
                rows: [
                    { format: {}, height: 0, cells: [tdModel1, tdModel2] },
                    { format: {}, height: 0, cells: [createTableCell(1, 2, false), tdModel3] },
                ],
                format: {},
                widths: [],
                dataset: {},
            },
            '<table><tbody><tr><td rowspan="2"></td><td></td></tr><tr><td></td></tr></tbody></table>'
        );
    });

    it('Table with spanAbove and spanLeft cell', () => {
        runTest(
            {
                blockType: 'Table',
                rows: [
                    {
                        format: {},
                        height: 0,
                        cells: [createTableCell(1, 1, false), createTableCell(2, 1, false)],
                    },
                    {
                        format: {},
                        height: 0,
                        cells: [createTableCell(1, 2, false), createTableCell(2, 2, false)],
                    },
                ],
                format: {},
                widths: [],
                dataset: {},
            },
            '<table><tbody><tr><td rowspan="2" colspan="2"></td></tr><tr></tr></tbody></table>'
        );
    });

    it('Complex table', () => {
        // +--+-----+
        // |  |     |
        // |  +--+--+
        // |  |  |  |
        // +--+--+  |
        // |     |  |
        // +-----+--+
        runTest(
            {
                blockType: 'Table',
                rows: [
                    {
                        format: {},
                        height: 0,
                        cells: [
                            createTableCell(1, 1, false),
                            createTableCell(1, 1, false),
                            createTableCell(2, 1, false),
                        ],
                    },
                    {
                        format: {},
                        height: 0,
                        cells: [
                            createTableCell(1, 2, false),
                            createTableCell(1, 1, false),
                            createTableCell(1, 1, false),
                        ],
                    },
                    {
                        format: {},
                        height: 0,
                        cells: [
                            createTableCell(1, 1, false),
                            createTableCell(2, 1, false),
                            createTableCell(1, 2, false),
                        ],
                    },
                ],
                format: {},
                widths: [],
                dataset: {},
            },
            '<table><tbody>' +
                '<tr><td rowspan="2"></td><td colspan="2"></td></tr>' +
                '<tr><td></td><td rowspan="2"></td></tr>' +
                '<tr><td colspan="2"></td></tr>' +
                '</tbody></table>'
        );
    });

    it('Table with header', () => {
        runTest(
            {
                blockType: 'Table',
                rows: [
                    { format: {}, height: 0, cells: [createTableCell(1, 1, true)] },
                    { format: {}, height: 0, cells: [createTableCell(1, 1, false)] },
                ],
                format: {},
                widths: [],
                dataset: {},
            },
            '<table><tbody><tr><th></th></tr><tr><td></td></tr></tbody></table>'
        );
    });

    it('Regular 1 * 1 table, handle dataset', () => {
        const datasetApplier = jasmine.createSpy('datasetApplier');
        context = createModelToDomContext(
            {
                darkColorHandler: context.darkColorHandler,
            },
            {
                formatApplierOverride: {
                    dataset: datasetApplier,
                },
            }
        );

        const div = document.createElement('div');
        handleTable(
            document,
            div,
            {
                blockType: 'Table',
                rows: [{ format: {}, height: 0, cells: [createTableCell(1, 1, false)] }],
                format: {},
                widths: [],
                dataset: {},
            },
            context,
            null
        );

        expect(div.innerHTML).toBe('<table><tbody><tr><td></td></tr></tbody></table>');

        const table = div.firstChild as HTMLTableElement;
        expect(datasetApplier).toHaveBeenCalledWith({}, table, context);
        expect(datasetApplier).toHaveBeenCalledWith({}, table.rows[0].cells[0], context);
    });

    it('Regular 1 * 1 table with refNode', () => {
        const div = document.createElement('div');
        const br = document.createElement('br');

        div.appendChild(br);

        const result = handleTable(
            document,
            div,
            {
                blockType: 'Table',
                rows: [{ format: {}, height: 0, cells: [createTableCell(1, 1, false)] }],
                format: {},
                widths: [],
                dataset: {},
            },
            context,
            br
        );

        expect(div.innerHTML).toBe('<table><tbody><tr><td></td></tr></tbody></table><br>');
        expect(result).toBe(br);
    });

    it('Regular 1 * 1 table with refNode and cached element', () => {
        const div = document.createElement('div');
        const table = document.createElement('table');
        const br = document.createElement('br');
        const td = document.createElement('td');

        table.id = 't1';
        td.id = 'd1';

        div.appendChild(table);
        div.appendChild(br);

        const cell = createTableCell(1, 1, false);
        cell.cachedElement = td;

        const result = handleTable(
            document,
            div,
            {
                blockType: 'Table',
                rows: [{ format: {}, height: 0, cells: [cell] }],
                format: {},
                widths: [],
                dataset: {},
                cachedElement: table,
            },
            context,
            table
        );

        expect(div.innerHTML).toBe(
            '<table id="t1"><tbody><tr><td id="d1"></td></tr></tbody></table><br>'
        );
        expect(result).toBe(br);
    });

    it('With onNodeCreated', () => {
        const parent = document.createElement('div');
        const tableCell1 = createTableCell(false, false, true);
        const tableCell2 = createTableCell();
        const table = createTable(2);

        table.rows[0].cells.push(tableCell1);
        table.rows[1].cells.push(tableCell2);

        const onNodeCreated = jasmine.createSpy('onNodeCreated');

        context.onNodeCreated = onNodeCreated;

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe(
            '<table><tbody><tr><th></th></tr><tr><td></td></tr></tbody></table>'
        );
        const tableNode = parent.querySelector('table') as HTMLTableElement;

        expect(onNodeCreated).toHaveBeenCalledTimes(5);
        expect(onNodeCreated.calls.argsFor(0)[0]).toBe(table);
        expect(onNodeCreated.calls.argsFor(0)[1]).toBe(tableNode);
        expect(onNodeCreated.calls.argsFor(1)[0]).toBe(table.rows[0]);
        expect(onNodeCreated.calls.argsFor(1)[1]).toBe(tableNode.rows[0]);
        expect(onNodeCreated.calls.argsFor(2)[0]).toBe(tableCell1);
        expect(onNodeCreated.calls.argsFor(2)[1]).toBe(parent.querySelector('th'));
        expect(onNodeCreated.calls.argsFor(3)[0]).toBe(table.rows[1]);
        expect(onNodeCreated.calls.argsFor(3)[1]).toBe(tableNode.rows[1]);
        expect(onNodeCreated.calls.argsFor(4)[0]).toBe(tableCell2);
        expect(onNodeCreated.calls.argsFor(4)[1]).toBe(parent.querySelector('td'));
    });

    it('With cached TABLE element, do not apply border styles', () => {
        const parent = document.createElement('div');
        const table = createTable(1);

        table.rows[0].cells.push(createTableCell());
        table.format.useBorderBox = true;
        table.format.borderCollapse = true;
        table.cachedElement = document.createElement('table');

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe('<table><tbody><tr><td></td></tr></tbody></table>');
    });

    it('Without cached TABLE element, apply border styles', () => {
        const parent = document.createElement('div');
        const table = createTable(1);

        table.rows[0].cells.push(createTableCell());
        table.format.useBorderBox = true;
        table.format.borderCollapse = true;

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe(
            '<table style="box-sizing: border-box; border-collapse: collapse; border-spacing: 0px;"><tbody><tr><td></td></tr></tbody></table>'
        );
    });

    it('Without cached TABLE element, apply margin', () => {
        const parent = document.createElement('div');
        const table = createTable(1);

        table.rows[0].cells.push(createTableCell());
        table.format.marginLeft = 'auto';
        table.format.marginRight = 'auto';

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe(
            '<table style="margin-right: auto; margin-left: auto;"><tbody><tr><td></td></tr></tbody></table>'
        );
    });

    it('Without cached TD, apply width and height', () => {
        const parent = document.createElement('div');
        const table = createTable(1);
        const cell = createTableCell();

        table.rows[0].cells.push(cell);
        table.widths.push(100);
        table.rows[0].height = 200;

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe(
            '<table><tbody><tr><td style="width: 100px; height: 200px;"></td></tr></tbody></table>'
        );
    });

    it('With cached TD, do not apply width and height', () => {
        const parent = document.createElement('div');
        const table = createTable(1);
        const cell = createTableCell();

        table.rows[0].cells.push(cell);
        table.widths.push(100);
        table.rows[0].height = 200;
        cell.cachedElement = document.createElement('td');

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe('<table><tbody><tr><td></td></tr></tbody></table>');
    });

    it('With cached TD and allow useBorderBox and has metadata, still apply width and height', () => {
        const parent = document.createElement('div');
        const table = createTable(1);
        const cell = createTableCell();

        table.rows[0].cells.push(cell);
        table.widths.push(100);
        table.rows[0].height = 200;
        cell.cachedElement = document.createElement('td');
        cell.format.useBorderBox = true;
        table.dataset.editingInfo = '{}';

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe(
            '<table data-editing-info="{}"><tbody><tr><td style="width: 100px; height: 200px;"></td></tr></tbody></table>'
        );
    });

    it('Without cached TD, apply table cell related styles', () => {
        const parent = document.createElement('div');
        const table = createTable(1);
        const cell = createTableCell();

        table.rows[0].cells.push(cell);
        table.widths.push(100);
        table.rows[0].height = 200;

        cell.format.backgroundColor = 'red';
        cell.format.textColor = 'blue';
        cell.format.wordBreak = 'break-all';
        cell.format.useBorderBox = true;
        cell.dataset.editingInfo = '{}';

        handleTable(document, parent, table, context, null);

        expect(
            [
                '<table><tbody><tr><td data-editing-info="{}" style="width: 100px; height: 200px; background-color: red; word-break: break-all; color: blue; box-sizing: border-box;"></td></tr></tbody></table>',
                '<table><tbody><tr><td style="width: 100px; height: 200px; background-color: red; word-break: break-all; color: blue; box-sizing: border-box;" data-editing-info="{}"></td></tr></tbody></table>',
            ].indexOf(parent.innerHTML) >= 0
        ).toBeTrue();
    });

    it('With cached TD, do not apply table cell related styles', () => {
        const parent = document.createElement('div');
        const table = createTable(1);
        const cell = createTableCell();

        table.rows[0].cells.push(cell);
        table.widths.push(100);
        table.rows[0].height = 200;

        cell.format.backgroundColor = 'red';
        cell.format.textColor = 'blue';
        cell.format.wordBreak = 'break-all';
        cell.format.useBorderBox = true;
        cell.dataset.editingInfo = '{}';
        cell.cachedElement = document.createElement('td');

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe('<table><tbody><tr><td></td></tr></tbody></table>');
    });

    it('Block format on TABLE and TD is respected', () => {
        const parent = document.createElement('div');
        const table = createTable(1, {
            whiteSpace: 'pre',
            lineHeight: '2',
            textAlign: 'center',
            direction: 'rtl',
        });
        const cell = createTableCell(false, false, false, {
            whiteSpace: 'normal',
            lineHeight: '1',
            textAlign: 'start',
            direction: 'ltr',
        });

        table.rows[0].cells.push(cell);
        table.widths.push(100);
        table.rows[0].height = 200;

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe(
            '<table style="direction: rtl; justify-self: flex-end; text-align: center; line-height: 2; white-space: pre;"><tbody><tr><td style="width: 100px; height: 200px; direction: ltr; text-align: left; line-height: 1; white-space: normal;"></td></tr></tbody></table>'
        );
    });

    it('TR has background color', () => {
        const parent = document.createElement('div');
        const table = createTable(1, {});
        const cell = createTableCell();

        table.rows[0].cells.push(cell);
        table.rows[0].format.backgroundColor = 'red';

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe(
            '<table><tbody><tr style="background-color: red;"><td></td></tr></tbody></table>'
        );
    });

    it('TR has cached element', () => {
        const parent = document.createElement('div');
        const table = createTable(1, {});
        const cell = createTableCell();
        const tr = document.createElement('tr');

        tr.id = 'tr1';
        table.rows[0].cells.push(cell);
        table.rows[0].cachedElement = tr;

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe('<table><tbody><tr id="tr1"><td></td></tr></tbody></table>');
    });

    it('TD already has width and height', () => {
        const parent = document.createElement('div');
        const table = createTable(1, {});
        const cell = createTableCell();

        table.rows[0].cells.push(cell);

        const td = document.createElement('td');
        cell.cachedElement = td;

        td.style.width = '20px';
        td.style.height = '40px';

        table.widths = [100];
        table.rows[0].height = 200;

        handleTable(document, parent, table, context, null);

        expect(parent.innerHTML).toBe(
            '<table><tbody><tr><td style="width: 20px; height: 40px;"></td></tr></tbody></table>'
        );
    });

    it('Regular 1 * 1 table with domIndexer', () => {
        const tableRow: ContentModelTableRow = {
            format: {},
            height: 0,
            cells: [createTableCell(1, 1, false)],
        };
        const tableModel: ContentModelTable = {
            blockType: 'Table',
            rows: [tableRow],
            format: {},
            widths: [],
            dataset: {},
        };
        const onTableSpy = jasmine.createSpy('onTable');
        const domIndexer: DomIndexer = {
            onParagraph: null!,
            onSegment: null!,
            onTable: onTableSpy,
            reconcileSelection: null!,
            reconcileChildList: null!,
            onBlockEntity: null!,
            reconcileElementId: null!,
            reconcileImageAttribute: null!,
            onMergeText: null!,
            clearIndex: null!,
        };

        context.domIndexer = domIndexer;

        const div = document.createElement('div');

        handleTable(document, div, tableModel, context, null);

        expect(div.innerHTML).toBe('<table><tbody><tr><td></td></tr></tbody></table>');
        expect(onTableSpy).toHaveBeenCalledWith(div.firstChild, tableModel);
    });

    it('handleTable with cache', () => {
        const cachedTable = document.createElement('table');
        const parent = document.createElement('div');
        const tableModel = createTable(1);
        const cell = createTableCell();
        const reuseCachedElementSpy = spyOn(
            reuseCachedElement,
            'reuseCachedElement'
        ).and.callThrough();

        cachedTable.id = 'table1';
        tableModel.rows[0].cells.push(cell);
        tableModel.cachedElement = cachedTable;
        context.allowCacheElement = true;

        handleTable(document, parent, tableModel, context, null);

        expect(parent.innerHTML).toBe(
            '<table id="table1"><tbody><tr><td></td></tr></tbody></table>'
        );
        expect(parent.firstChild).toBe(cachedTable);
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [],
            removedBlockElements: [],
        });
        expect(reuseCachedElementSpy).toHaveBeenCalledWith(
            parent,
            cachedTable,
            null,
            context.rewriteFromModel
        );
    });

    it('Cell with RTL direction propagates direction into implicitFormat for children', () => {
        const parent = document.createElement('div');
        const table = createTable(1);
        const cell = createTableCell(false, false, false, { direction: 'rtl' });
        table.rows[0].cells.push(cell);

        let capturedDirection: string | undefined;
        context.modelHandlers.blockGroupChildren = jasmine
            .createSpy('blockGroupChildren')
            .and.callFake(
                (_doc: Document, _node: Node, _group: unknown, ctx: ModelToDomContext) => {
                    capturedDirection = ctx.implicitFormat.direction;
                }
            );

        handleTable(document, parent, table, context, null);

        expect(capturedDirection).toBe('rtl');
        // implicitFormat must be restored after stackFormat
        expect(context.implicitFormat.direction).toBeUndefined();
    });

    it('Cell with LTR direction propagates direction into implicitFormat for children', () => {
        const parent = document.createElement('div');
        const table = createTable(1);
        const cell = createTableCell(false, false, false, { direction: 'ltr' });
        table.rows[0].cells.push(cell);

        let capturedDirection: string | undefined;
        context.implicitFormat.direction = 'rtl';
        context.modelHandlers.blockGroupChildren = jasmine
            .createSpy('blockGroupChildren')
            .and.callFake(
                (_doc: Document, _node: Node, _group: unknown, ctx: ModelToDomContext) => {
                    capturedDirection = ctx.implicitFormat.direction;
                }
            );

        handleTable(document, parent, table, context, null);

        expect(capturedDirection).toBe('ltr');
        // implicitFormat must be restored
        expect(context.implicitFormat.direction).toBe('rtl');
    });

    it('Cell without direction does not change implicitFormat for children', () => {
        const parent = document.createElement('div');
        const table = createTable(1);
        const cell = createTableCell();
        table.rows[0].cells.push(cell);

        let capturedDirection: string | undefined;
        context.implicitFormat.direction = 'rtl';
        context.modelHandlers.blockGroupChildren = jasmine
            .createSpy('blockGroupChildren')
            .and.callFake(
                (_doc: Document, _node: Node, _group: unknown, ctx: ModelToDomContext) => {
                    capturedDirection = ctx.implicitFormat.direction;
                }
            );

        handleTable(document, parent, table, context, null);

        expect(capturedDirection).toBe('rtl');
    });

    it('handleTable without cache', () => {
        const parent = document.createElement('div');
        const tableModel = createTable(1);
        const cell = createTableCell();
        const reuseCachedElementSpy = spyOn(
            reuseCachedElement,
            'reuseCachedElement'
        ).and.callThrough();

        tableModel.rows[0].cells.push(cell);
        context.allowCacheElement = true;

        handleTable(document, parent, tableModel, context, null);

        expect(parent.innerHTML).toBe('<table><tbody><tr><td></td></tr></tbody></table>');
        expect(context.rewriteFromModel).toEqual({
            addedBlockElements: [parent.firstChild as HTMLElement],
            removedBlockElements: [],
        });
        expect(reuseCachedElementSpy).not.toHaveBeenCalled();
    });
});
