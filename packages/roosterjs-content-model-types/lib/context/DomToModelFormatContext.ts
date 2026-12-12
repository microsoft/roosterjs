import type { ContentModelBlockFormat } from '../contentModel/format/ContentModelBlockFormat';
import type { ContentModelBlockGroup } from '../contentModel/blockGroup/ContentModelBlockGroup';
import type { ContentModelCode } from '../contentModel/decorator/ContentModelCode';
import type { ContentModelData } from '../contentModel/decorator/ContentModelData';
import type { ContentModelLink } from '../contentModel/decorator/ContentModelLink';
import type { ContentModelListLevel } from '../contentModel/decorator/ContentModelListLevel';
import type { ContentModelParagraphDecorator } from '../contentModel/decorator/ContentModelParagraphDecorator';
import type { ContentModelSegmentFormat } from '../contentModel/format/ContentModelSegmentFormat';

/**
 * Represents the context object used when do DOM to Content Model conversion and processing a List
 */
export interface DomToModelListFormat {
    /**
     * Current number of each level of current thread
     */
    threadItemCounts: number[];

    /**
     * The list that is currently processing
     */
    listParent?: ContentModelBlockGroup;

    /**
     * Current list type stack
     */
    levels: ContentModelListLevel[];

    /**
     * This is used for handling an abnormal case where list items are not inside a ul or ol tag
     * It is not common and against the HTML specification, but we need to handle it for robustness
     */
    potentialListType?: 'OL' | 'UL';
}

/**
 * Represents format info used by DOM to Content Model conversion
 */
export interface DomToModelFormatContext {
    /**
     * Known size retained by a General scope, for resolving explicit relative
     * child sizes without materializing its inherited size on every child.
     */
    inheritedFontSize?: string;
    /**
     * Format of current block
     */
    blockFormat: ContentModelBlockFormat;

    /**
     * Format of current segment
     */
    segmentFormat: ContentModelSegmentFormat;

    /**
     * Context of list that is currently processing
     */
    listFormat: DomToModelListFormat;
}

/**
 * Represents decorator info used by DOM to Content Model conversion
 */
export interface DomToModelDecoratorContext {
    /**
     * Context of hyper link info
     */
    link: ContentModelLink;

    /**
     * Context of code info
     */
    code: ContentModelCode;

    /**
     * Context of data info, used by HTML &lt;data&gt; element
     */
    data: ContentModelData;

    /**
     * Context for paragraph decorator
     */
    blockDecorator: ContentModelParagraphDecorator;
}
