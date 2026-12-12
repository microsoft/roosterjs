import { borderFormatHandler } from '../common/borderFormatHandler';
import { borderColorFormatHandler } from '../common/borderColorFormatHandler';
import { paddingFormatHandler } from '../block/paddingFormatHandler';
import { isBlockElement } from '../../domToModel/utils/isBlockElement';
import { createTextFrame } from '../../modelApi/creators/createTextFrame';
import { applyFormat } from '../../modelToDom/utils/applyFormat';
import type { FormatHandler } from '../FormatHandler';
import type {
    BorderFormat,
    ContentModelSegmentFormat,
    PaddingFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 */
export const textFrameFormatHandler: FormatHandler<ContentModelSegmentFormat> = {
    parse: (format, element, context, defaultStyle) => {
        if (isBlockElement(element) || element.tagName == 'IMG' || element.tagName == 'A') {
            return;
        }

        const box: BorderFormat & PaddingFormat = {};
        borderFormatHandler.parse(box, element, context, defaultStyle);
        paddingFormatHandler.parse(box, element, context, defaultStyle);

        if (
            Object.keys(box).some(
                key =>
                    /^(border|padding)/.test(key) &&
                    !!box[key as keyof typeof box] &&
                    box[key as keyof typeof box] != '0px'
            )
        ) {
            borderColorFormatHandler.parse(box, element, context, defaultStyle);
            format.textFrames = [
                ...(format.textFrames || []),
                createTextFrame({
                    ...box,
                    fontFamily: format.fontFamily || context.segmentFormat.fontFamily,
                    fontSize: format.fontSize || context.segmentFormat.fontSize,
                    fontWeight: format.fontWeight || context.segmentFormat.fontWeight,
                    italic: format.italic ?? context.segmentFormat.italic,
                    textColor: format.textColor || context.segmentFormat.textColor,
                    backgroundColor: format.backgroundColor,
                }),
            ];
        }
    },
    apply: (format, element, context) => {
        const frame = format.textFrames?.[0];
        if (frame) {
            applyFormat(element, context.formatAppliers.styleBasedSegment, frame.format, context);
            if (frame.format.fontWeight) {
                element.style.fontWeight = frame.format.fontWeight;
            }
            if (frame.format.italic) {
                element.style.fontStyle = 'italic';
            }
            borderFormatHandler.apply(frame.format, element, context);
            borderColorFormatHandler.apply(frame.format, element, context);
            paddingFormatHandler.apply(frame.format, element, context);
        }
    },
};
