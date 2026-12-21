import { applyFormat } from '../utils/applyFormat';
import { hasMetadata } from '../../modelApi/metadata/updateMetadata';
import { isBlockEmpty } from '../../modelApi/common/isEmpty';
import { moveChildNodes } from '../../domUtils/moveChildNodes';
import { reuseCachedElement } from '../../domUtils/reuseCachedElement';
import { stackFormat } from '../utils/stackFormat';
import type {
    ContentModelBlockHandler,
    ContentModelTable,
    ModelToDomContext,
    TableSelection,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const handleTable: ContentModelBlockHandler<ContentModelTable> = (
    doc: Document,
    parent: Node,
    table: ContentModelTable,
    context: ModelToDomContext,
    refNode: Node | null
) => {
    if (isBlockEmpty(table)) {
        // Empty table, do not create TABLE element and just return
        return refNode;
    }

    const autoFit = table.format.tableAutoFit;
    const totalWidth = table.widths.reduce((sum, width) => sum + width, 0);
    const tableFormat =
        autoFit == 'window' || (autoFit == 'fixed' && totalWidth > 0)
            ? {
                  ...table.format,
                  width: autoFit == 'window' ? '100%' : totalWidth + 'px',
              }
            : table.format;
    let tableNode = context.allowCacheElement ? table.cachedElement : undefined;

    if (tableNode) {
        refNode = reuseCachedElement(parent, tableNode, refNode, context.rewriteFromModel);

        moveChildNodes(tableNode);
    } else {
        tableNode = doc.createElement('table');

        if (context.allowCacheElement) {
            table.cachedElement = tableNode;
        }

        parent.insertBefore(tableNode, refNode);
        context.rewriteFromModel.addedBlockElements.push(tableNode);

        applyFormat(tableNode, context.formatAppliers.block, table.format, context);
        applyFormat(tableNode, context.formatAppliers.table, tableFormat, context);
        applyFormat(tableNode, context.formatAppliers.tableBorder, table.format, context);
        applyFormat(tableNode, context.formatAppliers.dataset, table.dataset, context);
    }

    context.onNodeCreated?.(table, tableNode);

    if ((autoFit == 'window' || autoFit == 'fixed') && totalWidth > 0) {
        const colGroup = doc.createElement('colgroup');
        tableNode.appendChild(colGroup);

        for (const width of table.widths) {
            const col = doc.createElement('col');
            colGroup.appendChild(col);
            applyFormat(
                col,
                context.formatAppliers.tableColumn,
                {
                    width: autoFit == 'window' ? (width / totalWidth) * 100 + '%' : width + 'px',
                },
                context
            );
        }
    }

    const tbody = doc.createElement('tbody');
    tableNode.appendChild(tbody);

    for (let row = 0; row < table.rows.length; row++) {
        const tableRow = table.rows[row];

        if (tableRow.cells.length == 0) {
            // Skip empty row
            continue;
        }

        const tr = (context.allowCacheElement && tableRow.cachedElement) || doc.createElement('tr');
        tbody.appendChild(tr);
        moveChildNodes(tr);

        if (!tableRow.cachedElement) {
            if (context.allowCacheElement) {
                tableRow.cachedElement = tr;
            }

            applyFormat(tr, context.formatAppliers.tableRow, tableRow.format, context);
        }

        context.onNodeCreated?.(tableRow, tr);

        for (let col = 0; col < tableRow.cells.length; col++) {
            const cell = tableRow.cells[col];

            if (cell.isSelected) {
                const tableSelection: TableSelection = context.tableSelection || {
                    type: 'table',
                    table: tableNode,
                    firstColumn: col,
                    lastColumn: col,
                    firstRow: row,
                    lastRow: row,
                };

                if (tableSelection.table == tableNode) {
                    tableSelection.lastColumn = Math.max(tableSelection.lastColumn, col);
                    tableSelection.lastRow = Math.max(tableSelection.lastRow, row);
                }

                context.tableSelection = tableSelection;
            }

            if (!cell.spanAbove && !cell.spanLeft) {
                const tag = cell.isHeader ? 'th' : 'td';
                const td =
                    (context.allowCacheElement && cell.cachedElement) || doc.createElement(tag);

                tr.appendChild(td);

                let rowSpan = 1;
                let colSpan = 1;
                let width = table.widths[col];
                let height = tableRow.height;

                for (; table.rows[row + rowSpan]?.cells[col]?.spanAbove; rowSpan++) {
                    height += table.rows[row + rowSpan].height;
                }
                for (; tableRow.cells[col + colSpan]?.spanLeft; colSpan++) {
                    width += table.widths[col + colSpan];
                }

                if (rowSpan > 1) {
                    td.rowSpan = rowSpan;
                }

                if (colSpan > 1) {
                    td.colSpan = colSpan;
                }

                if (!cell.cachedElement || (cell.format.useBorderBox && hasMetadata(table))) {
                    if (width > 0 && !td.style.width && autoFit != 'contents') {
                        td.style.width =
                            autoFit == 'window' && totalWidth > 0
                                ? (width / totalWidth) * 100 + '%'
                                : width + 'px';
                    }

                    if (height > 0 && !td.style.height) {
                        td.style.height = height + 'px';
                    }
                }

                stackFormat(context, tag, () => {
                    if (!cell.cachedElement) {
                        if (context.allowCacheElement) {
                            cell.cachedElement = td;
                        }

                        applyFormat(td, context.formatAppliers.block, cell.format, context);
                        applyFormat(
                            td,
                            context.formatAppliers.tableCell,
                            autoFit == 'contents' || (autoFit && width > 0)
                                ? { ...cell.format, width: undefined }
                                : cell.format,
                            context
                        );
                        applyFormat(
                            td,
                            context.formatAppliers.tableCellBorder,
                            cell.format,
                            context
                        );
                        applyFormat(td, context.formatAppliers.dataset, cell.dataset, context);
                    }

                    stackFormat(
                        context,
                        cell.format.direction ? { direction: cell.format.direction } : null,
                        () => {
                            context.modelHandlers.blockGroupChildren(doc, td, cell, context);
                        }
                    );
                });

                context.onNodeCreated?.(cell, td);
            }
        }
    }

    context.domIndexer?.onTable(tableNode, table);

    return refNode;
};
