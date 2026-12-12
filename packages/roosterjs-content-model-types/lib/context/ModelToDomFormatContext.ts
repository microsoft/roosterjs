import type { ContentModelBlockFormat } from '../contentModel/format/ContentModelBlockFormat';
import type { ContentModelListLevel } from '../contentModel/decorator/ContentModelListLevel';
import type { ContentModelSegmentFormat } from '../contentModel/format/ContentModelSegmentFormat';

/**
 * Ephemeral model-driven kerning projection. Unresolved is not an on/off answer.
 */
export interface KerningProjection {
    /**
     * Effective inherited browser size, in points, when deterministically known.
     */
    sizePt?: number;
    /**
     * Effective canonical request.
     */
    format: ContentModelSegmentFormat;
    /**
     * Native result or authored CSS; unresolved presents auto without claiming equivalence.
     */
    value?: 'auto' | 'normal' | 'none' | 'unresolved';
}

/**
 * Represents a list stack item used by Content Model to DOM conversion
 */
export interface ModelToDomListStackItem extends Partial<ContentModelListLevel> {
    /**
     * DOM node of this list stack
     */
    node: Node;

    /**
     * Reference node to insert next list item under this list
     */
    refNode: Node | null;
}

/**
 * Represents context for list handling
 */
export interface ModelToDomListContext {
    /**
     * Current number of each level of current thread
     */
    threadItemCounts: number[];

    /**
     * A stack of current list element chain, start from the parent node of top level list
     */
    nodeStack: ModelToDomListStackItem[];

    /**
     * Current level of list item being processed, start from 0
     * This is used by metadata applier to determine which level of list item is being processed,
     * so it can apply correct list style for that level. It will be updated by list handler before processing each list item, and reset to 0 when processing a new list.
     */
    currentLevel: number;
}

/**
 * Represents format context used by Content Model to DOM conversion
 */
export interface ModelToDomFormatContext {
    /**
     * Host size supplied by the editor boundary; detached conversions omit it.
     */
    containerFontSize?: string;
    /**
     * Per-node render plan, never keyed by potentially shared format objects.
     */
    kerningPlan?: WeakMap<object, KerningProjection>;
    /**
     * Paragraphs whose native projection must not reuse cached presentation.
     */
    kerningParagraphs?: Set<object>;
    /**
     * Ancestor scopes containing native requests; their own styles must refresh too.
     */
    kerningScopes?: Set<object>;
    /**
     * Projection for the currently rendered model node.
     */
    kerningProjection?: KerningProjection;
    /**
     * Context for list handling
     */
    listFormat: ModelToDomListContext;

    /**
     * Existing format implicitly applied from parent element
     */
    implicitFormat: ContentModelSegmentFormat & ContentModelBlockFormat;
}
