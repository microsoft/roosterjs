import { clearModelFormat } from '../../modelApi/common/clearModelFormat';
import {
    getSelectedSegmentsAndParagraphs,
    normalizeContentModel,
} from 'roosterjs-content-model-dom';
import type {
    IEditor,
    ContentModelBlock,
    ContentModelBlockGroup,
    ContentModelSegment,
    ContentModelTable,
    ReadonlyContentModelBlock,
} from 'roosterjs-content-model-types';

const MAX_TRY = 3;

/**
 * Clear format of selection
 * @param editor The editor to clear format from
 */
export function clearFormat(editor: IEditor) {
    editor.focus();
    let accepted = true;

    editor.formatContentModel(
        model => {
            const reset = editor.getLineBreakReset?.();
            const hyphensReset = editor.getHyphensReset?.();
            if (
                getSelectedSegmentsAndParagraphs(model, true).some(
                    ([segment]) =>
                        (!reset?.isCurrent() && segment.format.lineBreak !== undefined) ||
                        (!hyphensReset?.isCurrent() && segment.format.hyphens !== undefined)
                )
            ) {
                accepted = false;
                return false;
            }
            let changed = false;
            let needtoRun = true;
            let triedTimes = 0;
            // List cleanup can repeat; retain the semantic shells from column extraction.
            const clearedColumnBlocks = new Set<ReadonlyContentModelBlock>();

            while (needtoRun && triedTimes++ < MAX_TRY) {
                const blocksToClear: [ContentModelBlockGroup[], ContentModelBlock][] = [];
                const segmentsToClear: ContentModelSegment[] = [];
                const tablesToClear: [ContentModelTable, boolean][] = [];

                needtoRun = clearModelFormat(
                    model,
                    blocksToClear,
                    segmentsToClear,
                    tablesToClear,
                    reset?.value,
                    hyphensReset?.value,
                    clearedColumnBlocks
                );

                normalizeContentModel(model);

                changed =
                    changed ||
                    blocksToClear.length > 0 ||
                    segmentsToClear.length > 0 ||
                    tablesToClear.length > 0;
            }

            return changed;
        },
        {
            apiName: 'clearFormat',
        }
    );
    return accepted;
}
