import { addDecorators } from './addDecorators';
import { addSegment } from './addSegment';
import { createText } from '../creators/createText';
import { ensureParagraph } from './ensureParagraph';
import { hasSpacesOnly } from './hasSpacesOnly';
import { isWhiteSpacePreserved } from '../../domUtils/isWhiteSpacePreserved';
import { stripInvisibleUnicode } from './stripInvisibleUnicode';
import type {
    ContentModelBlockGroup,
    ContentModelText,
    DomToModelContext,
} from 'roosterjs-content-model-types';

/**
 * Add a new text segment to current paragraph
 * @param group Current BlockGroup that the paragraph belong to
 * @param text Text content of the text segment
 * @param context Current DOM to Model context
 * @param preserveSpaces Keep literal whitespace in this imported text run
 * @returns A new Text segment, or undefined if the input text is empty
 */
export function addTextSegment(
    group: ContentModelBlockGroup,
    text: string,
    context: DomToModelContext,
    preserveSpaces?: boolean
): ContentModelText | undefined {
    let textModel: ContentModelText | undefined;

    if (text) {
        const paragraph = ensureParagraph(group, context.blockFormat);

        if (
            preserveSpaces ||
            !hasSpacesOnly(text) ||
            (paragraph?.segments.length ?? 0) > 0 ||
            isWhiteSpacePreserved(paragraph?.format.whiteSpace)
        ) {
            const filteredText =
                context.experimentalFeatures &&
                context.experimentalFeatures.indexOf('FilterInvisibleUnicode') > -1
                    ? stripInvisibleUnicode(text)
                    : text;

            textModel = createText(filteredText, context.segmentFormat);
            if (preserveSpaces) {
                textModel.preserveSpaces = true;
            }

            if (context.isInSelection) {
                textModel.isSelected = true;
            }

            addDecorators(textModel, context);

            addSegment(group, textModel, context.blockFormat);
        }
    }

    return textModel;
}
