import type { ContentModelSegmentFormat } from '../contentModel/format/ContentModelSegmentFormat';
import type { ContentModelFormatBase } from '../contentModel/format/ContentModelFormatBase';
import type { ContentModelFormatContainerFormat } from '../contentModel/format/ContentModelFormatContainerFormat';
import type { ContentModelFormatMap } from '../contentModel/format/ContentModelFormatMap';
import type { SectionColumnsFormat } from '../contentModel/format/formatParts/SectionColumnsFormat';
import type { DomToModelContext } from './DomToModelContext';
import type { ElementProcessor } from './ElementProcessor';
import type { FormatHandlerTypeMap, FormatKey } from '../contentModel/format/FormatHandlerTypeMap';

/**
 * A type of Default style map, from tag name string (in upper case) to a static style object
 */
export type DefaultStyleMap = {
    [key in keyof HTMLElementDeprecatedTagNameMap]?: Readonly<Partial<CSSStyleDeclaration>>;
} &
    {
        [key in keyof HTMLElementTagNameMap]?: Readonly<Partial<CSSStyleDeclaration>>;
    } & {
        // Workaround typescript 4.4.4 which does not have these elements in its declaration file
        center?: Partial<CSSStyleDeclaration>;
        strike?: Partial<CSSStyleDeclaration>;
    };

/**
 * Parse format from the given HTML element and default style
 * @param format The format object to parse into
 * @param element The HTML element to parse format from
 * @param context The context object that provide related context information
 * @param defaultStyle Default CSS style of the given HTML element
 */
export type FormatParser<TFormat extends ContentModelFormatBase> = (
    format: TFormat,
    element: HTMLElement,
    context: DomToModelContext,
    defaultStyle: Readonly<Partial<CSSStyleDeclaration>>
) => void;

/**
 * Parse format from the given text node
 * @param format The format object to parse into
 * @param textNode The text node to parse format from
 * @param context The context object that provide related context information
 */
export type TextFormatParser<
    TFormat extends ContentModelSegmentFormat = ContentModelSegmentFormat
> = (format: TFormat, textNode: Text, context: DomToModelContext) => void;

/**
 * All format parsers
 */
export type FormatParsers = {
    [Key in FormatKey]: FormatParser<FormatHandlerTypeMap[Key]> | null;
};

/**
 * A map from format parser category name to an array of parsers. This is for HTML Element only
 */
export type ElementFormatParserPerCategory = {
    [Key in keyof ContentModelFormatMap]: (FormatParser<ContentModelFormatMap[Key]> | null)[];
};

/**
 * A map from format parser category name to an array of parsers
 */
export type FormatParsersPerCategory = ElementFormatParserPerCategory & {
    text: TextFormatParser[];
};

/**
 * A map from element processor name to its processor type
 */
export type ElementProcessorMap = {
    [key in keyof HTMLElementDeprecatedTagNameMap]?: ElementProcessor<
        HTMLElementDeprecatedTagNameMap[key]
    >;
} &
    {
        [key in keyof HTMLElementTagNameMap]?: ElementProcessor<HTMLElementTagNameMap[key]>;
    } & {
        /**
         * Processors for all other HTML elements
         */
        '*': ElementProcessor<HTMLElement>;

        /**
         * Processor for text node
         */
        '#text': ElementProcessor<Text>;

        /**
         * Processor for text node with selection.
         * This is an internal processor used by #text processor
         */
        textWithSelection: ElementProcessor<Text>;

        /**
         * Processor for entity
         */
        entity: ElementProcessor<HTMLElement>;

        /**
         * Common processor dispatch for all elements
         */
        element: ElementProcessor<HTMLElement>;

        /**
         * Common processor for child nodes of a given element
         */
        child: ElementProcessor<ParentNode>;

        /**
         * Workaround for typescript 4.4.4 that doesn't have element "strike" in its element type
         */
        strike?: ElementProcessor<HTMLElement>;

        /**
         * Workaround for typescript 4.4.4 that doesn't have element "center" in its element type
         */
        center?: ElementProcessor<HTMLElement>;

        /**
         * Processor for Inline Readonly Delimiters
         */
        delimiter?: ElementProcessor<Node>;
    };

/**
 * Represents settings to customize DOM to Content Model conversion
 */
export interface DomToModelSettings {
    /**
     * Map of element processors
     */
    elementProcessors: ElementProcessorMap;

    /**
     * Map of format parsers
     */
    formatParsers: FormatParsersPerCategory;

    /**
     * Default DOM to Content Model processors before overriding.
     * This provides a way to call original processor from an overridden processor function
     */
    defaultElementProcessors: Readonly<ElementProcessorMap>;

    /**
     * Default format parsers before overriding.
     * This provides a way to call original format parser from an overridden parser function
     */
    defaultFormatParsers: Readonly<FormatParsers>;

    /**
     * If true elements that has display:none style will be processed
     */
    processNonVisibleElements?: boolean;

    /**
     * @internal Resolve policy-authorized literal text during external conversion.
     * Undefined declines preservation; absence of this hook is trusted hydration.
     * Requested is used by native adapters that create literal text without a DOM marker.
     */
    getPreservedText?: (
        node: Text,
        context: DomToModelContext,
        requested?: boolean
    ) => string | undefined;

    /**
     * When set to true, if a container element could be represented by a FormatContainer, always keep the
     * FormatContainer and never fall back to a paragraph, even when it only has a single child.
     * Set this when the intermediate FormatContainer is persisted during DOM to Content Model conversion
     * and is later used during formatting.
     */
    skipFormatContainerFallbackCheck?: boolean;

    /**
     * @internal Authorize the complete parsed container at its generated owner.
     * Runs before terminal retention and after all caller parsers.
     */
    authorizeContainerFormat?: (
        format: ContentModelFormatContainerFormat,
        tagName: string,
        requiresAuthorization?: boolean
    ) => void;

    /**
     * @internal Apply terminal paste constraints after every configured container parser.
     * This hook can retain or remove final parsed values, but cannot recover source values.
     */
    finalizeContainerFormat?: (format: ContentModelFormatContainerFormat, tagName: string) => void;

    /**
     * @internal Conversion-local source and output owners for a structural projection.
     * Source formatting is authorized before it is moved to the output owner.
     */
    sectionColumnsProjection?: {
        target: HTMLElement;
        format: Readonly<SectionColumnsFormat>;
        style: string;
    };

    /**
     * @internal Source and output owners of a frame projection.
     */
    containerProjection?: {
        sources: readonly HTMLElement[];
        target: HTMLElement;
    };
}
