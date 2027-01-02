import { formatSegmentWithContentModel } from '../utils/formatSegmentWithContentModel';
import type { AnnouncingOption, IEditor } from 'roosterjs-content-model-types';

/**
 * Toggle underline style
 * @param editor The editor to operate on
 */
export function toggleUnderline(editor: IEditor, options?: AnnouncingOption) {
    editor.focus();

    formatSegmentWithContentModel(
        editor,
        'toggleUnderline',
        (format, isTurningOn, segment, paragraph) => {
            if (
                !isTurningOn &&
                paragraph?.decorator?.format.underline &&
                segment?.segmentType != 'SelectionMarker'
            ) {
                // A child cannot cancel an underline drawn by the heading. Keep it on the
                // remaining segments when the selection turns it off.
                delete paragraph.decorator.format.underline;
                paragraph.segments.forEach(item => {
                    if (!item.isSelected) {
                        item.format.underline = true;
                    }
                });
            }

            format.underline = !!isTurningOn;

            if (segment?.link) {
                segment.link.format.underline = !!isTurningOn;
            }
        },
        (format, segment, paragraph) =>
            !!format.underline ||
            !!segment?.link?.format?.underline ||
            // A marker can already have an explicit pending override for the next keystroke.
            (!!paragraph?.decorator?.format.underline &&
                (segment?.segmentType != 'SelectionMarker' || format.underline !== false)),
        false /*includingFormatHolder*/,
        (_model, isTurningOff, context) => {
            if (options?.announceFormatChange) {
                context.announceData = {
                    defaultStrings: isTurningOff ? 'announceUnderlineOff' : 'announceUnderlineOn',
                };
            }
        }
    );
}
