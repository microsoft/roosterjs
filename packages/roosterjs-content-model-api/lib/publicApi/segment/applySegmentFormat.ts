import { formatSegmentWithContentModel } from '../utils/formatSegmentWithContentModel';
import type { ContentModelSegmentFormat, IEditor } from 'roosterjs-content-model-types';

/**
 * Bulk apply segment format to all selected content. This is usually used for format painter.
 * @param editor The editor to operate on
 * @param newFormat The segment format to apply
 */
export function applySegmentFormat(
    editor: IEditor,
    newFormat: Readonly<ContentModelSegmentFormat>
) {
    formatSegmentWithContentModel(
        editor,
        'applySegmentFormat',
        (format, _, segment) => {
            format.backgroundColor = newFormat.backgroundColor;
            format.fontFamily = newFormat.fontFamily;
            format.fontSize = newFormat.fontSize;
            format.fontWeight = newFormat.fontWeight;
            format.italic = newFormat.italic;
            format.strikethrough = newFormat.strikethrough;
            format.superOrSubScriptSequence = newFormat.superOrSubScriptSequence;
            format.textColor = newFormat.textColor;
            format.underline = newFormat.underline;
            if (newFormat.underline && newFormat.underlineStyle) {
                format.underlineStyle = newFormat.underlineStyle;
            } else {
                delete format.underlineStyle;
            }
            if (segment?.link) {
                if (format.underlineStyle) {
                    segment.link.format.underlineStyle = format.underlineStyle;
                } else {
                    delete segment.link.format.underlineStyle;
                }
            }
        },
        undefined /* segmentHasStyleCallback*/,
        true /*includingFormatHandler*/
    );
}
