import { finalizeContainerSize } from '../../override/containerSizeFormatParser';
import { createPasteSectionColumnsFormatParser } from '../../override/pasteSectionColumnsFormatParser';
import {
    createContainerFormatAuthorizer,
    createPasteContainerFormatParser,
} from '../../override/pasteContainerFormatParser';
import { createPasteFragmentation } from '../../override/pasteFragmentation';
import { createPasteOpenTypeFormatParser } from '../../override/pasteOpenTypeFormatParser';
import { createPasteKerningFormatParser } from '../../override/pasteKerningFormatParser';
import { createPasteTextAutospaceFormatParser } from '../../override/pasteTextAutospaceFormatParser';
import { createPasteLineBreakFormatParser } from '../../override/pasteLineBreakFormatParser';
import { createPasteHyphensFormatParser } from '../../override/pasteHyphensFormatParser';
import { createDomToModelContext } from 'roosterjs-content-model-dom';
import { createPasteBrProcessor } from '../../override/pasteBrProcessor';
import { createPasteTableProcessor } from '../../override/pasteTableProcessor';
import { createPasteHrProcessor } from '../../override/pasteHrProcessor';
import { createPasteEntityProcessor } from '../../override/pasteEntityProcessor';
import { createPasteGeneralProcessor } from '../../override/pasteGeneralProcessor';
import { createPasteFontVariantCapsFormatParser } from '../../override/pasteFontVariantCapsFormatParser';
import { createPasteLinkFormatParser } from '../../override/pasteLinkFormatParser';
import { createPasteLanguageFormatParser } from '../../override/pasteLanguageFormatParser';
import { createPasteTableRowHeightParser } from '../../override/pasteTableRowHeightParser';
import { createPasteTextTransformFormatParser } from '../../override/pasteTextTransformFormatParser';
import { createPasteTextOffsetFormatParser } from '../../override/pasteTextOffsetFormatParser';
import { createPasteTextFrameFormatParser } from '../../override/pasteTextFrameFormatParser';
import { createPasteTextAlignFormatParser } from '../../override/pasteTextAlignFormatParser';
import { createPasteWordBreakFormatParser } from '../../override/pasteWordBreakFormatParser';
import { createPasteOverflowWrapFormatParser } from '../../override/pasteOverflowWrapFormatParser';
import { createPasteSpellCheckFormatParser } from '../../override/pasteSpellCheckFormatParser';
import { createPasteSemanticFormatParser } from '../../override/pasteSemanticFormatParser';
import { createPasteWritingModeFormatParser } from '../../override/pasteWritingModeFormatParser';
import { createPasteRubyAlignFormatParser } from '../../override/pasteRubyAlignFormatParser';
import { getRootComputedStyleForContext } from '../../coreApi/createEditorContext/getRootComputedStyleForContext';
import { pasteBlockEntityParser } from '../../override/pasteCopyBlockEntityParser';
import {
    createPasteDisplayFormatParser,
    createPasteHiddenFormatParser,
} from '../../override/pasteDisplayFormatParser';
import { pasteTextProcessor } from '../../override/pasteTextProcessor';
import { createPastePreservedText } from '../../override/createPastePreservedText';
import { pasteWhiteSpaceFormatParser } from '../../override/pasteWhiteSpaceFormatParser';
import type {
    ContentModelSegmentFormat,
    DOMHelper,
    DomToModelContext,
    DomToModelOption,
    DomToModelOptionForSanitizing,
    ExperimentalFeature,
    LineBreakReset,
    ReadonlyContentModelParagraph,
} from 'roosterjs-content-model-types';

const DefaultSanitizingOption: DomToModelOptionForSanitizing = {
    processorOverride: {},
    formatParserOverride: {},
    additionalFormatParsers: {},
    additionalAllowedTags: [],
    additionalDisallowedTags: [],
    styleSanitizers: {},
    attributeSanitizers: {},
    processNonVisibleElements: false,
};

/**
 * @internal
 */
export function createDomToModelContextForSanitizing(
    document: Document,
    defaultFormat?: ContentModelSegmentFormat,
    defaultOption?: DomToModelOption,
    additionalSanitizingOption?: Partial<DomToModelOptionForSanitizing>,
    domHelper?: DOMHelper,
    experimentalFeatures?: ExperimentalFeature[],
    lineBreakReset?: LineBreakReset,
    sourceBody?: HTMLElement,
    getInsertParagraph?: () => ReadonlyContentModelParagraph | undefined
): DomToModelContext {
    const sanitizingOption: DomToModelOptionForSanitizing = {
        ...DefaultSanitizingOption,
        ...additionalSanitizingOption,
    };
    const fragmentation = createPasteFragmentation(
        sanitizingOption,
        sanitizingOption.formatParserOverride.fragmentation === undefined
            ? defaultOption?.formatParserOverride?.fragmentation
            : sanitizingOption.formatParserOverride.fragmentation,
        sanitizingOption.processorOverride.child || defaultOption?.processorOverride?.child,
        sourceBody,
        getInsertParagraph
    );
    const sectionColumnsParser =
        sanitizingOption.formatParserOverride.sectionColumns === undefined
            ? defaultOption?.formatParserOverride?.sectionColumns
            : sanitizingOption.formatParserOverride.sectionColumns;
    sanitizingOption.formatParserOverride = {
        ...sanitizingOption.formatParserOverride,
        fragmentation: fragmentation.parse,
        sectionColumns: createPasteSectionColumnsFormatParser(
            sanitizingOption,
            sectionColumnsParser
        ),
    };
    sanitizingOption.processorOverride = {
        ...sanitizingOption.processorOverride,
        child: fragmentation.processChildren,
    };
    for (const key of [
        'size',
        'float',
        'borderBox',
        'display',
        'padding',
        'border',
        'htmlAlign',
        'textAlign',
    ] as const) {
        const selected =
            sanitizingOption.formatParserOverride[key] === undefined
                ? defaultOption?.formatParserOverride?.[key]
                : sanitizingOption.formatParserOverride[key];
        Object.assign(sanitizingOption.formatParserOverride, {
            [key]: createPasteContainerFormatParser(sanitizingOption, key, selected),
        });
    }

    const context = createDomToModelContext(
        {
            ...(lineBreakReset ? { lineBreakReset } : {}),
            defaultFormat,
            ...getRootComputedStyleForContext(document),
            experimentalFeatures: experimentalFeatures ?? [],
            editorViewWidth: domHelper?.getClientWidth(),
        },
        defaultOption,
        {
            processorOverride: {
                br: createPasteBrProcessor(sanitizingOption),
                hr: createPasteHrProcessor(sanitizingOption, defaultOption?.processorOverride?.hr),
                table: createPasteTableProcessor(sanitizingOption),
                '#text':
                    defaultOption?.processorOverride?.['#text'] === undefined
                        ? pasteTextProcessor
                        : defaultOption.processorOverride['#text'],
                entity: createPasteEntityProcessor(sanitizingOption),
                '*': createPasteGeneralProcessor(sanitizingOption, fragmentation.mapSource),
            },
            formatParserOverride: {
                hyphens: createPasteHyphensFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.hyphens
                ),
                lineBreak: createPasteLineBreakFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.lineBreak
                ),
                textAutospace: createPasteTextAutospaceFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.textAutospace
                ),
                kerning: createPasteKerningFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.kerning
                ),
                openType: createPasteOpenTypeFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.openType
                ),
                rubyAlign: createPasteRubyAlignFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.rubyAlign
                ),
                writingMode: createPasteWritingModeFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.writingMode
                ),
                role: createPasteSemanticFormatParser(
                    sanitizingOption,
                    'role',
                    defaultOption?.formatParserOverride?.role
                ),
                aria: createPasteSemanticFormatParser(
                    sanitizingOption,
                    'aria',
                    defaultOption?.formatParserOverride?.aria
                ),
                display: createPasteDisplayFormatParser(sanitizingOption),
                hidden: createPasteHiddenFormatParser(sanitizingOption),
                link: createPasteLinkFormatParser(
                    sanitizingOption,
                    'link',
                    defaultOption?.formatParserOverride?.link
                ),
                linkTitle: createPasteLinkFormatParser(
                    sanitizingOption,
                    'linkTitle',
                    defaultOption?.formatParserOverride?.linkTitle
                ),
                whiteSpace: pasteWhiteSpaceFormatParser,
                tableRowHeight: createPasteTableRowHeightParser(sanitizingOption),
                textTransform: createPasteTextTransformFormatParser(sanitizingOption),
                textOffset: createPasteTextOffsetFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.textOffset
                ),
                textFrame: createPasteTextFrameFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.textFrame
                ),
                textAlign: createPasteTextAlignFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.textAlign
                ),
                fontVariantCaps: createPasteFontVariantCapsFormatParser(sanitizingOption),
                wordBreak: createPasteWordBreakFormatParser(sanitizingOption),
                overflowWrap: createPasteOverflowWrapFormatParser(
                    sanitizingOption,
                    defaultOption?.formatParserOverride?.overflowWrap
                ),
                spellCheck: createPasteSpellCheckFormatParser(sanitizingOption),
                language: createPasteLanguageFormatParser(sanitizingOption),
            },
            additionalFormatParsers: {
                container: [
                    (format, element, context, style) => {
                        if (context.containerProjection?.target === element) {
                            sanitizingOption.formatParserOverride.textAlign?.(
                                format,
                                element,
                                context,
                                style
                            );
                        }
                    },
                ],
                entity: [pasteBlockEntityParser],
            },
        },
        sanitizingOption.processorOverride.table || sanitizingOption.processorOverride.hr
            ? {
                  ...sanitizingOption,
                  processorOverride: {
                      ...sanitizingOption.processorOverride,
                      ...(sanitizingOption.processorOverride.hr
                          ? {
                                hr: createPasteHrProcessor(
                                    sanitizingOption,
                                    sanitizingOption.processorOverride.hr
                                ),
                            }
                          : {}),
                      ...(sanitizingOption.processorOverride.table
                          ? {
                                table: createPasteTableProcessor(
                                    sanitizingOption,
                                    sanitizingOption.processorOverride.table
                                ),
                            }
                          : {}),
                  },
              }
            : sanitizingOption
    );
    context.authorizeContainerFormat = createContainerFormatAuthorizer(
        document,
        sanitizingOption,
        sectionColumnsParser === null
    );
    context.finalizeContainerFormat = finalizeContainerSize;
    context.getPreservedText = createPastePreservedText(
        sanitizingOption,
        sanitizingOption.formatParserOverride.whiteSpace === undefined
            ? defaultOption?.formatParserOverride?.whiteSpace
            : sanitizingOption.formatParserOverride.whiteSpace
    );
    for (const key of ['#text', 'textWithSelection', 'span', 'child'] as const) {
        const selected =
            additionalSanitizingOption?.processorOverride?.[key] === undefined
                ? defaultOption?.processorOverride?.[key]
                : additionalSanitizingOption.processorOverride[key];
        if (selected === null) {
            context.elementProcessors[key] = () => {};
        }
    }
    return context;
}
