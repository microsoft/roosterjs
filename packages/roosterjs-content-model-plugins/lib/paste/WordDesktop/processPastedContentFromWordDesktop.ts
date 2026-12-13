import { addParser } from '../utils/addParser';
import { createWordLigatureParser } from './createWordLigatureParser';
import { createWordKerningParser } from './createWordKerningParser';
import { createWordAutospaceParser } from './createWordAutospaceParser';
import { createWordLineBreakInitializer } from './createWordLineBreakInitializer';
import { createWordHyphensParser } from './createWordHyphensParser';
import { createWordFrameProcessor } from './createWordFrameProcessor';
import { createWordSectionColumnsInitializer } from './createWordSectionColumnsInitializer';
import { createWordTableLayoutProcessor } from './createWordTableLayoutProcessor';
import { adjustPercentileLineHeight } from '../parsers/adjustPercentileLineHeightParser';
import { createWordBodyLinkColorProcessor } from './createWordBodyLinkColorProcessor';
import { createWordImageSpacingParser } from './createWordImageSpacingParser';
import { createWordRuleColorProcessor } from './createWordRuleColorProcessor';
import { createWordProofingParser } from './createWordProofingParser';
import { createWordDecorationProcessor } from './createWordDecorationProcessor';
import { createWordPreservedText } from './createWordPreservedText';
import { createWordDistributedAlignmentParser } from './createWordDistributedAlignmentParser';
import { createWordOutlineHeadingParser } from './createWordOutlineHeadingParser';
import { createWordRubyAlignmentProcessor } from './createWordRubyAlignmentProcessor';
import { getStyleMetadata } from './getStyleMetadata';
import { getStyles } from '../utils/getStyles';
import { listLevelParser } from '../parsers/listLevelParser';
import { processWordComments } from './processWordComments';
import { processWordList } from './processWordLists';
import { adjustWordListMarginParser } from '../parsers/adjustWordListMarginParser';
import { removeNegativeTextIndentParser } from '../parsers/removeNegativeTextIndentParser';
import { setProcessor } from '../utils/setProcessor';
import { wordContainerParser } from '../parsers/wordContainerParser';
import { wordTableParser } from '../parsers/wordTableParser';
import { removeListParagraphMargins } from './removeListParagraphMargins';
import { wordBorderParser } from './wordBorderParser';
import type { WordMetadata } from './WordMetadata';
import type {
    CssRule,
    DOMCreator,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    ElementProcessor,
    ElementProcessorMap,
    FormatParser,
    ContentModelSegmentFormat,
} from 'roosterjs-content-model-types';

/**
 * @internal
 * Handles pasted content when the source is Word Desktop.
 * @param domToModelOption Options for DOM to Content Model conversion
 * @param htmlString The HTML string to process
 * @param globalCssRules Global CSS rules extracted from the pasted document
 * @param domCreator Editor-provided parser for document-level HTML defaults
 * @param defaultOptions Editor defaults for parser policy
 * @param fragment Unmodified supplied fragment for inline source ownership
 * @param rawHtml Complete clipboard HTML for fragment-boundary qualification
 */
export function processPastedContentFromWordDesktop(
    domToModelOption: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    htmlString: string,
    globalCssRules: CssRule[] = [],
    domCreator?: DOMCreator,
    defaultOptions?: DomToModelOption,
    fragment?: DocumentFragment,
    rawHtml?: string
) {
    removeListParagraphMargins(globalCssRules);
    const owned: Partial<ElementProcessorMap> = {};
    const processFrame = createWordFrameProcessor(domToModelOption, defaultOptions, owned);
    const processElement =
        domToModelOption.processorOverride?.element === undefined
            ? defaultOptions?.processorOverride?.element
            : domToModelOption.processorOverride.element;

    const metadataMap: Map<string, WordMetadata> = getStyleMetadata(htmlString);
    const preservedText = createWordPreservedText(
        rawHtml || htmlString,
        domToModelOption,
        defaultOptions,
        fragment,
        domCreator
    );
    const underline = createWordDecorationProcessor(
        htmlString,
        domToModelOption,
        domCreator,
        false,
        preservedText.ownsText
    );
    const strike = createWordDecorationProcessor(htmlString, domToModelOption, domCreator, true);
    const ruleColor = createWordRuleColorProcessor(domToModelOption, defaultOptions);
    const ligatures = createWordLigatureParser(
        htmlString,
        domToModelOption,
        domCreator,
        defaultOptions
    );
    const kerning = createWordKerningParser(
        htmlString,
        domToModelOption,
        domCreator,
        defaultOptions
    );
    const autospace = createWordAutospaceParser(
        htmlString,
        domToModelOption,
        domCreator,
        defaultOptions
    );
    const initializeHyphens = createWordHyphensParser(
        htmlString,
        domToModelOption,
        domCreator,
        defaultOptions
    );
    const markerKerning = createWordKerningParser(
        htmlString,
        domToModelOption,
        domCreator,
        defaultOptions,
        true
    );
    const markerParser: FormatParser<ContentModelSegmentFormat> = (
        format,
        element,
        context,
        style
    ) => {
        ligatures(format, element, context, style);
        markerKerning(format, element, context, style);
        autospace(format, element, context, style);
    };
    for (const category of ['segment', 'segmentOnBlock', 'segmentOnTableCell'] as const) {
        addParser(domToModelOption, category, (format, element, context, style) => {
            if (element.tagName == 'BODY' || element.tagName == 'TD' || element.tagName == 'TH') {
                kerning(format, element, context, style);
                autospace(format, element, context, style);
            }
        });
    }

    setProcessor(
        domToModelOption,
        'element',
        preservedText.wrap(
            ruleColor.wrap(
                underline.wrap(
                    wordDesktopElementProcessor(
                        metadataMap,
                        createWordBodyLinkColorProcessor(htmlString, domToModelOption, domCreator),
                        createWordRubyAlignmentProcessor(htmlString, domToModelOption, domCreator),
                        ligatures,
                        kerning,
                        autospace,
                        createWordLineBreakInitializer(htmlString, globalCssRules, domCreator),
                        initializeHyphens,
                        markerParser,
                        domToModelOption,
                        processFrame,
                        createWordSectionColumnsInitializer(
                            htmlString,
                            domToModelOption,
                            domCreator,
                            fragment
                        ),
                        processElement
                    )
                )
            )
        )
    );
    owned.element = domToModelOption.processorOverride?.element;
    const tableProcessor =
        domToModelOption.processorOverride?.table === undefined
            ? defaultOptions?.processorOverride?.table
            : domToModelOption.processorOverride.table;
    owned.table = createWordTableLayoutProcessor(domToModelOption, tableProcessor);
    setProcessor(domToModelOption, 'table', owned.table);
    addParser(domToModelOption, 'divider', ruleColor.parse);
    addParser(domToModelOption, 'block', adjustPercentileLineHeight);
    addParser(
        domToModelOption,
        'block',
        createWordDistributedAlignmentParser(
            htmlString,
            domToModelOption,
            domCreator,
            defaultOptions
        )
    );
    addParser(domToModelOption, 'listItemElement', removeNegativeTextIndentParser);
    addParser(domToModelOption, 'listItemElement', adjustWordListMarginParser);
    addParser(domToModelOption, 'listLevel', listLevelParser);
    addParser(domToModelOption, 'container', wordContainerParser);
    addParser(
        domToModelOption,
        'container',
        createWordOutlineHeadingParser(htmlString, domToModelOption, domCreator, defaultOptions)
    );
    addParser(domToModelOption, 'table', wordTableParser);
    addParser(domToModelOption, 'tableBorder', wordBorderParser);
    addParser(domToModelOption, 'image', createWordImageSpacingParser(domToModelOption));
    const proofingParser = createWordProofingParser(htmlString, domToModelOption, domCreator);
    addParser(domToModelOption, 'segment', proofingParser);
    addParser(domToModelOption, 'segmentOnBlock', proofingParser);
    addParser(domToModelOption, 'segmentOnTableCell', proofingParser);
    addParser(domToModelOption, 'segment', underline.parse);
    addParser(domToModelOption, 'segmentOnBlock', underline.parseOnBlock);
    addParser(domToModelOption, 'segmentOnTableCell', underline.parse);
    addParser(domToModelOption, 'link', underline.parse);
    addParser(domToModelOption, 'segmentUnderLink', underline.parse);
    addParser(domToModelOption, 'segment', strike.parse);
    addParser(domToModelOption, 'segmentOnBlock', strike.parseOnBlock);
    addParser(domToModelOption, 'segmentOnTableCell', strike.parse);
    addParser(domToModelOption, 'segmentUnderLink', strike.parse);
}

const wordDesktopElementProcessor = (
    metadataKey: Map<string, WordMetadata>,
    processBodyLinkColor: (element: HTMLElement) => void,
    processRubyAlignment: (element: HTMLElement) => void,
    processLigatures: FormatParser<ContentModelSegmentFormat>,
    processKerning: ReturnType<typeof createWordKerningParser>,
    processAutospace: ReturnType<typeof createWordAutospaceParser>,
    initializeLineBreak: ReturnType<typeof createWordLineBreakInitializer>,
    initializeHyphens: ReturnType<typeof createWordHyphensParser>,
    markerParser: FormatParser<ContentModelSegmentFormat>,
    options: DomToModelOption &
        Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>,
    processFrame: ReturnType<typeof createWordFrameProcessor>,
    initializeColumns: ReturnType<typeof createWordSectionColumnsInitializer>,
    processElement?: ElementProcessor<HTMLElement>
): ElementProcessor<HTMLElement> => {
    return (group, element, context) => {
        const previousColumns = context.sectionColumnsProjection;
        context.sectionColumnsProjection = initializeColumns(element);
        initializeHyphens(element);
        processKerning.initializeBody(context);
        processAutospace.initializeBody(context, element);
        initializeLineBreak(context, element);
        processBodyLinkColor(element);
        processRubyAlignment(element);
        const styles = getStyles(element);
        const inheritedFormat = context.segmentFormat;
        context.segmentFormat = { ...inheritedFormat };
        processLigatures(context.segmentFormat, element, context, {});
        processKerning(context.segmentFormat, element, context, {});
        processAutospace(context.segmentFormat, element, context, {});
        // Process Word Lists or Word Commands, otherwise use the default processor on this element.
        try {
            if (processElement !== undefined) {
                processElement?.(group, element, context);
                return;
            }
            if (
                !(
                    processFrame(group, element, context) ||
                    processWordList(
                        styles,
                        group,
                        element,
                        context,
                        metadataKey,
                        options,
                        markerParser
                    ) ||
                    processWordComments(styles, element)
                )
            ) {
                context.defaultElementProcessors.element(group, element, context);
            }
        } finally {
            context.segmentFormat = inheritedFormat;
            context.sectionColumnsProjection = previousColumns;
        }
    };
};
