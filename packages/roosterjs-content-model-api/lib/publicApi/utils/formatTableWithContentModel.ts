import { ensureFocusableParagraphForTable } from '../../modelApi/table/ensureFocusableParagraphForTable';
import {
    createSelectionMarker,
    hasMetadata,
    setParagraphNotImplicit,
    hasSelectionInBlock,
    applyTableFormat,
    getFirstSelectedTable,
    normalizeTable,
    setSelection,
    mutateBlock,
} from 'roosterjs-content-model-dom';
import type {
    IEditor,
    ReadonlyContentModelTable,
    ShallowMutableContentModelTable,
    TableSelection,
} from 'roosterjs-content-model-types';

/**
 * Invoke a callback to format the selected table using Content Model
 * @param editor The editor object
 * @param apiName Name of API this calling this function. This is mostly for logging.
 * @param callback The callback to format the mutable table, returning false for a no-op. If no table is selected, it will not be called.
 * @param selectionOverride Override the current selection. If we want to format a table even currently it is not selected, we can use this parameter to override current selection
 */
export function formatTableWithContentModel(
    editor: IEditor,
    apiName: string,
    callback: (tableModel: ShallowMutableContentModelTable) => boolean | void,
    selectionOverride?: TableSelection
): void;
/**
 * Format a table without normalization for size-only operations.
 * The callback must mutate the readonly table only after determining that sizes can change.
 * @param editor The editor object
 * @param apiName Name of the calling API
 * @param callback The callback to format the table, returning false for a no-op
 * @param selectionOverride Override the current selection
 * @param skipNormalization Skip table normalization and style reapplication
 */
export function formatTableWithContentModel(
    editor: IEditor,
    apiName: string,
    callback: (tableModel: ReadonlyContentModelTable) => boolean | void,
    selectionOverride: TableSelection | undefined,
    skipNormalization: boolean
): void;
/**
 * Invoke the table formatter with the mutability required by its normalization mode.
 */
export function formatTableWithContentModel(
    editor: IEditor,
    apiName: string,
    ...args:
        | [(tableModel: ShallowMutableContentModelTable) => boolean | void, TableSelection?, false?]
        | [
              (tableModel: ReadonlyContentModelTable) => boolean | void,
              TableSelection | undefined,
              boolean
          ]
) {
    editor.focus();
    editor.formatContentModel(
        model => {
            const [readonlyTableModel, path] = getFirstSelectedTable(model);

            if (readonlyTableModel) {
                const result = args[2]
                    ? args[0](readonlyTableModel)
                    : args[0](mutateBlock(readonlyTableModel));

                if (result === false) {
                    return false;
                }

                if (args[2]) {
                    return true;
                }

                const tableModel = mutateBlock(readonlyTableModel);

                if (!hasSelectionInBlock(tableModel)) {
                    const paragraph = ensureFocusableParagraphForTable(model, path, tableModel);

                    if (paragraph) {
                        const marker = createSelectionMarker(model.format);

                        paragraph.segments.unshift(marker);
                        setParagraphNotImplicit(paragraph);
                        setSelection(model, marker);
                    }
                }

                normalizeTable(tableModel, model.format);

                if (hasMetadata(tableModel)) {
                    applyTableFormat(tableModel, undefined /*newFormat*/, true /*keepCellShade*/);
                }

                return true;
            } else {
                return false;
            }
        },
        {
            apiName,
            selectionOverride: args[1],
        },
        {
            recalculateTableSize: 'selected',
        }
    );
}
