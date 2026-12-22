import { autoFitTable } from '../../../lib/modelApi/table/autoFitTable';
import {
    contentModelToDom,
    createContentModelDocument,
    createDomToModelContext,
    createModelToDomContext,
    createParagraph,
    createTable,
    createTableCell,
    createText,
    domToContentModel,
} from 'roosterjs-content-model-dom';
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
            maxWidth: '100%',
        });
        expect(table.widths).toEqual([50, 150]);
        expect(table.rows[0].cells[0].format).toEqual({
            useBorderBox: true,
            width: 'auto',
            wordBreak: 'break-all',
        });
        expect(table.rows[0].cells[0].cachedElement).toBeUndefined();
    });

    it('fills the container while retaining the measured column proportions', () => {
        autoFitTable(table, 'autoFitWindow');

        expect(table.format).toEqual({
            width: '100%',
            tableLayout: 'fixed',
        });
        expect(table.widths).toEqual([50, 150]);
    });

    it('locks the measured widths when switching from window to fixed', () => {
        autoFitTable(table, 'autoFitWindow');
        autoFitTable(table, 'fixedColumnWidth');

        expect(table.format).toEqual({
            width: '200px',
            tableLayout: 'fixed',
        });
        expect(table.widths).toEqual([50, 150]);
    });

    (['autoFitContents', 'autoFitWindow', 'fixedColumnWidth'] as const).forEach(operation => {
        it('preserves explicit and inherited wrapping when applying ' + operation, () => {
            const explicitFormat = table.rows[0].cells[0].format;
            explicitFormat.overflowWrap = 'anywhere';

            autoFitTable(table, operation);

            expect(table.rows[0].cells[0].format.wordBreak).toBe('break-all');
            expect(table.rows[0].cells[0].format.overflowWrap).toBe('anywhere');
            expect(table.rows[0].cells[1].format.wordBreak).toBeUndefined();
            expect(table.rows[0].cells[1].format.overflowWrap).toBeUndefined();
        });
    });

    describe('rendered sizing', () => {
        let host: HTMLDivElement;

        beforeEach(() => {
            host = document.createElement('div');
            host.style.cssText = 'width:600px;font:16px Arial;overflow-wrap:break-word';
            document.body.appendChild(host);
            table = createTable(1);
            table.widths = [50, 100, 150, 300];
            table.rows[0].cells = ['ID', 'Status', 'Task Description', 'Notes'].map(text => {
                const cell = createTableCell();
                const paragraph = createParagraph();
                paragraph.segments.push(createText(text));
                cell.blocks.push(paragraph);
                return cell;
            });
        });

        afterEach(() => {
            host.remove();
        });

        function render() {
            const model = createContentModelDocument();
            model.blocks.push(table);
            host.textContent = '';
            contentModelToDom(document, host, model, createModelToDomContext());
            return host.querySelector('table')!;
        }

        function reparse() {
            const model = domToContentModel(
                host,
                createDomToModelContext({ recalculateTableSize: true })
            );
            const parsed = model.blocks[0];
            if (parsed.blockType != 'Table') {
                throw new Error('Expected rendered table');
            }
            table = parsed;
        }

        function appendText(column: number, text: string) {
            const paragraph = createParagraph();
            paragraph.segments.push(createText(text));
            table.rows[0].cells[column].blocks.push(paragraph);
        }

        it('sizes short values narrowly and grows to the container before ordinary text wraps', () => {
            appendText(3, 'Review the implementation details');
            autoFitTable(table, 'autoFitContents');
            const initial = render();
            const cells = initial.rows[0].cells;
            expect(cells[0].offsetWidth).toBeLessThan(cells[2].offsetWidth);
            expect(cells[1].offsetWidth).toBeLessThan(cells[3].offsetWidth);
            expect(initial.offsetWidth).toBeLessThan(600);
            const initialHeight = initial.offsetHeight;

            reparse();
            appendText(2, 'Longer ordinary task description text that must wrap. '.repeat(12));
            const expanded = render();
            expect(expanded.offsetWidth).toBeLessThanOrEqual(600);
            expect(expanded.offsetWidth).toBeGreaterThan(590);
            expect(expanded.offsetHeight).toBeGreaterThan(initialHeight);

            reparse();
            const roundTripped = render();
            expect(roundTripped.rows[0].cells[0].offsetWidth).toBeLessThan(80);
            expect(roundTripped.offsetWidth).toBeLessThanOrEqual(600);
        });

        it('inherits wrapping for long unbroken content in window sizing', () => {
            appendText(2, 'x'.repeat(200));
            autoFitTable(table, 'autoFitWindow');

            const rendered = render();
            const cell = rendered.rows[0].cells[2];

            expect(cell.style.wordBreak).toBe('');
            expect(cell.style.overflowWrap).toBe('');
            expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth);
            expect(cell.offsetHeight).toBeGreaterThan(50);
        });

        it('keeps merged first-row column proportions responsive through conversion', () => {
            table.rows[0].cells[1].spanLeft = true;
            autoFitTable(table, 'autoFitWindow');
            const initial = render();
            expect(initial.offsetWidth).toBe(600);
            const initialWidths = Array.from(initial.rows[0].cells).map(cell => cell.offsetWidth);

            reparse();
            const converted = render();
            host.style.width = '400px';
            expect(converted.offsetWidth).toBe(400);
            Array.from(converted.rows[0].cells).forEach((cell, index) => {
                expect(Math.abs(cell.offsetWidth / initialWidths[index] - 2 / 3)).toBeLessThan(
                    0.03
                );
            });
        });

        it('freezes current responsive widths and wraps more text without widening columns', () => {
            autoFitTable(table, 'autoFitWindow');
            render();
            host.style.width = '400px';
            reparse();
            autoFitTable(table, 'fixedColumnWidth');
            const initial = render();
            const widths = Array.from(initial.rows[0].cells).map(cell => cell.offsetWidth);
            const tableWidth = initial.offsetWidth;
            const height = initial.offsetHeight;

            reparse();
            appendText(
                2,
                'Additional ordinary text should wrap inside the fixed column. '.repeat(8)
            );
            host.style.width = '800px';
            const expanded = render();
            expect(expanded.offsetWidth).toBe(tableWidth);
            expect(Array.from(expanded.rows[0].cells).map(cell => cell.offsetWidth)).toEqual(
                widths
            );
            expect(expanded.offsetHeight).toBeGreaterThan(height);
            const expandedHeight = expanded.offsetHeight;

            reparse();
            appendText(2, 'x'.repeat(200));
            const wrapped = render().rows[0].cells[2];
            expect(wrapped.offsetWidth).toBe(widths[2]);
            expect(wrapped.scrollWidth).toBeLessThanOrEqual(wrapped.clientWidth);
            expect(wrapped.offsetHeight).toBeGreaterThan(expandedHeight);
        });
    });
});
