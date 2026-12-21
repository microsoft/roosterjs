import { alignTableAndDivider } from '../../modelApi/block/alignTableAndDivider';
import { deleteTable } from '../../modelApi/table/deleteTable';
import { deleteTableColumn } from '../../modelApi/table/deleteTableColumn';
import { deleteTableRow } from '../../modelApi/table/deleteTableRow';
import { distributeTableSize } from '../../modelApi/table/distributeTableSize';
import { formatTableWithContentModel } from '../utils/formatTableWithContentModel';
import { insertTableColumn } from '../../modelApi/table/insertTableColumn';
import { insertTableRow } from '../../modelApi/table/insertTableRow';
import { mergeTableCells } from '../../modelApi/table/mergeTableCells';
import { mergeTableColumn } from '../../modelApi/table/mergeTableColumn';
import { mergeTableRow } from '../../modelApi/table/mergeTableRow';
import { shiftCells } from '../../modelApi/table/shiftCells';
import { splitTableCellHorizontally } from '../../modelApi/table/splitTableCellHorizontally';
import { splitTableCellVertically } from '../../modelApi/table/splitTableCellVertically';
import { mutateBlock } from 'roosterjs-content-model-dom';
import type { TableOperation, IEditor } from 'roosterjs-content-model-types';
import {
    alignTableCellHorizontally,
    alignTableCellVertically,
} from '../../modelApi/table/alignTableCell';

/**
 * Format current focused table with the given format
 *
 * 'distributeColumns' and 'distributeRows' equalize the selected columns or rows.
 * A selection covering only one column or row distributes the whole table instead.
 * Merged cells include every column or row they span. Unselected sizes are preserved.
 * Distributed row heights are minimum heights, so content can still grow.
 * @param editor The editor instance
 * @param operation The table operation to apply
 */
export function editTable(editor: IEditor, operation: TableOperation) {
    editor.focus();

    const isDistribution = operation == 'distributeColumns' || operation == 'distributeRows';

    if (!isDistribution) {
        fixUpSafariSelection(editor);
    }

    formatTableWithContentModel(
        editor,
        'editTable',
        tableModel => {
            switch (operation) {
                case 'alignCellLeft':
                case 'alignCellCenter':
                case 'alignCellRight':
                    alignTableCellHorizontally(mutateBlock(tableModel), operation);
                    break;
                case 'alignCellTop':
                case 'alignCellMiddle':
                case 'alignCellBottom':
                    alignTableCellVertically(mutateBlock(tableModel), operation);
                    break;
                case 'alignCenter':
                case 'alignLeft':
                case 'alignRight':
                    alignTableAndDivider(mutateBlock(tableModel), operation);
                    break;

                case 'deleteColumn':
                    deleteTableColumn(mutateBlock(tableModel));
                    break;

                case 'deleteRow':
                    deleteTableRow(mutateBlock(tableModel));
                    break;

                case 'deleteTable':
                    deleteTable(mutateBlock(tableModel));
                    break;

                case 'distributeColumns':
                case 'distributeRows':
                    return distributeTableSize(tableModel, operation);

                case 'insertAbove':
                case 'insertBelow':
                    insertTableRow(mutateBlock(tableModel), operation);
                    break;

                case 'insertLeft':
                case 'insertRight':
                    insertTableColumn(mutateBlock(tableModel), operation);
                    break;

                case 'mergeAbove':
                case 'mergeBelow':
                    mergeTableRow(mutateBlock(tableModel), operation);
                    break;

                case 'mergeCells':
                    mergeTableCells(mutateBlock(tableModel));
                    break;

                case 'mergeLeft':
                case 'mergeRight':
                    mergeTableColumn(mutateBlock(tableModel), operation);
                    break;

                case 'splitHorizontally':
                    splitTableCellHorizontally(mutateBlock(tableModel));
                    break;

                case 'splitVertically':
                    splitTableCellVertically(mutateBlock(tableModel));
                    break;

                case 'shiftCellsUp':
                case 'shiftCellsLeft':
                    shiftCells(mutateBlock(tableModel), operation);
                    break;
            }
        },
        undefined /*selectionOverride*/,
        isDistribution
    );
}

// In safari, when open context menu under a table, it may expand the range selection to the beginning of next table cell.
// So we make a workaround here to collapse the selection when need, to avoid unexpected table editing behavior
// (e.g. insert two columns but actually need one only)
function fixUpSafariSelection(editor: IEditor) {
    if (editor.getEnvironment().isSafari) {
        const selection = editor.getDOMSelection();

        if (selection?.type == 'range' && !selection.range.collapsed) {
            selection.range.collapse(true /*toStart*/);
            editor.setDOMSelection({
                type: 'range',
                range: selection.range,
                isReverted: false,
            });
        }
    }
}
