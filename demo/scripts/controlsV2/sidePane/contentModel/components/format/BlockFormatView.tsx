import * as React from 'react';
import { BackgroundColorFormatRenderer } from './formatPart/BackgroundColorFormatRenderer';
import { BorderFormatRenderers } from './formatPart/BorderFormatRenderers';
import { ContentModelBlockFormat, ContentModelSegmentFormat } from 'roosterjs-content-model-types';
import { DirectionFormatRenderer } from './formatPart/DirectionFormatRenderer';
import { FormatRenderer } from './utils/FormatRenderer';
import { FormatView } from './FormatView';
import { HtmlAlignFormatRenderer } from './formatPart/HtmlAlignFormatRenderer';
import { IdFormatRenderer } from './formatPart/IdFormatRenderer';
import { LineHeightFormatRenderer } from './formatPart/LineHeightFormatRenderer';
import { MarginFormatRenderer } from './formatPart/MarginFormatRenderer';
import { PaddingFormatRenderer } from './formatPart/PaddingFormatRenderer';
import { TextAlignFormatRenderer } from './formatPart/TextAlignFormatRenderer';
import { TextIndentFormatRenderer } from './formatPart/TextIndentFormatRenderer';
import { WhiteSpaceFormatRenderer } from './formatPart/WhiteSpaceFormatRenderer';
import { WordBreakFormatRenderer } from './formatPart/WordBreakFormatRenderer';

const BlockFormatRenders: FormatRenderer<ContentModelBlockFormat>[] = [
    IdFormatRenderer,
    BackgroundColorFormatRenderer,
    DirectionFormatRenderer,
    TextAlignFormatRenderer,
    HtmlAlignFormatRenderer,
    MarginFormatRenderer,
    PaddingFormatRenderer,
    LineHeightFormatRenderer,
    WhiteSpaceFormatRenderer,
    WordBreakFormatRenderer,
    TextIndentFormatRenderer,
    ...BorderFormatRenderers,
];

export function BlockFormatView(props: { format: ContentModelSegmentFormat }) {
    const { format } = props;
    return <FormatView format={format} renderers={BlockFormatRenders} />;
}
