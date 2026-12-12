import { createDomToModelContextForSanitizing } from '../createModelFromHtml/createDomToModelContextForSanitizing';
import { createPasteLanguageFormatParser } from '../../override/pasteLanguageFormatParser';
import { createPasteOverflowWrapFormatParser } from '../../override/pasteOverflowWrapFormatParser';
import { createPasteHyphensFormatParser } from '../../override/pasteHyphensFormatParser';
import { reconcilePasteBookmarks } from './reconcilePasteBookmarks';
import {
    ChangeSource,
    EmptySegmentFormat,
    domToContentModel,
    getSegmentTextFormat,
    getSelectedSegments,
    mergeModel,
    cloneModelForPaste,
    deleteSelection,
} from 'roosterjs-content-model-dom';
import type {
    BeforePasteEvent,
    ContentModelDocument,
    ContentModelSegmentFormat,
    IEditor,
    InsertPoint,
    MergeModelOption,
    PasteType,
    ShallowMutableContentModelDocument,
} from 'roosterjs-content-model-types';

const BlackColor = 'rgb(0,0,0)';

/**
 * @internal
 */
export function mergePasteContent(
    editor: IEditor,
    eventResult: BeforePasteEvent,
    isFirstPaste: boolean,
    sourceBody?: HTMLElement
) {
    const {
        fragment,
        domToModelOption,
        customizedMerge,
        pasteType,
        clipboardData,
        containsBlockElements,
    } = eventResult;

    const isImageOnly = isImageOnlyFragment(fragment);
    const shouldScrollCaretIntoView = !isImageOnly;

    editor.formatContentModel(
        (model, context) => {
            if (!isFirstPaste && clipboardData.modelBeforePaste) {
                const clonedModel = cloneModelForPaste(clipboardData.modelBeforePaste);
                model.blocks = clonedModel.blocks;
            }

            let insertPosition: InsertPoint | null | undefined;
            const domToModelContext = createDomToModelContextForSanitizing(
                editor.getDocument(),
                undefined /*defaultFormat*/,
                editor.getEnvironment().domToModelSettings.customized,
                domToModelOption,
                editor.getDOMHelper(),
                editor.getExperimentalFeatures(),
                editor.getLineBreakReset?.(),
                sourceBody,
                () => insertPosition?.paragraph
            );

            domToModelContext.segmentFormat = getSegmentFormatForPaste(
                model,
                pasteType,
                isImageOnly
            );

            // BODY may precede StartFragment. Carry its language through the live paste policy,
            // not by wrapping the fragment or borrowing the destination document's language.
            if (sourceBody && !isImageOnly) {
                // HTML source ancestry is not the selected destination run's policy.
                // Plain-text typing still uses the pending insertion format.
                delete domToModelContext.segmentFormat.hyphens;
                const hyphensOverride = domToModelOption.formatParserOverride.hyphens;
                const hyphensParser =
                    hyphensOverride === undefined
                        ? createPasteHyphensFormatParser(
                              domToModelOption,
                              editor.getEnvironment().domToModelSettings.customized
                                  ?.formatParserOverride?.hyphens
                          )
                        : hyphensOverride;
                for (const owner of [sourceBody.ownerDocument.documentElement, sourceBody]) {
                    hyphensParser?.(domToModelContext.segmentFormat, owner, domToModelContext, {});
                }
                const override = domToModelOption.formatParserOverride.language;
                const parser =
                    override === undefined
                        ? createPasteLanguageFormatParser(domToModelOption)
                        : override;

                parser?.(domToModelContext.segmentFormat, sourceBody, domToModelContext, {});

                const overflowParser =
                    domToModelOption.formatParserOverride.overflowWrap === undefined
                        ? createPasteOverflowWrapFormatParser(
                              domToModelOption,
                              editor.getEnvironment().domToModelSettings.customized
                                  ?.formatParserOverride?.overflowWrap
                          )
                        : domToModelOption.formatParserOverride.overflowWrap;
                overflowParser?.(domToModelContext.blockFormat, sourceBody, domToModelContext, {});
            }

            // Resolve the real default-merge owner before output policy. In particular,
            // an undecorated source paragraph can retain the destination P/heading tag.
            if (!customizedMerge) {
                insertPosition = deleteSelection(model, [], context).insertPoint;
            }
            const pasteModel = domToContentModel(fragment, domToModelContext);
            reconcilePasteBookmarks(editor.getDocument(), model, pasteModel, !!customizedMerge);
            const mergeOption: MergeModelOption = {
                mergeFormat: pasteType == 'mergeFormat' ? 'keepSourceEmphasisFormat' : 'none',
                mergeTable: shouldMergeTable(pasteModel),
                addParagraphAfterMergedContent: containsBlockElements,
                insertPosition: insertPosition || undefined,
            };

            const insertPoint = customizedMerge
                ? customizedMerge(model, pasteModel)
                : mergeModel(model, pasteModel, context, mergeOption);

            if (insertPoint) {
                context.newPendingFormat = {
                    ...EmptySegmentFormat,
                    ...model.format,
                    ...(pasteType == 'normal' && !containsBlockElements
                        ? getLastSegmentFormat(pasteModel)
                        : insertPoint.marker.format),
                };
                // A hidden trailing run is retained content, not a typing format.
                delete context.newPendingFormat.isHidden;
                if (
                    !context.newPendingFormat.underline ||
                    !context.newPendingFormat.underlineStyle
                ) {
                    delete context.newPendingFormat.underlineStyle;
                }
                if (
                    !context.newPendingFormat.underline ||
                    !context.newPendingFormat.underlineColor
                ) {
                    delete context.newPendingFormat.underlineColor;
                }
                if (
                    !context.newPendingFormat.strikethrough ||
                    !context.newPendingFormat.strikethroughStyle
                ) {
                    delete context.newPendingFormat.strikethroughStyle;
                }
                if (
                    !context.newPendingFormat.strikethrough ||
                    !context.newPendingFormat.strikethroughColor
                ) {
                    delete context.newPendingFormat.strikethroughColor;
                }
            }

            return true;
        },
        {
            changeSource: ChangeSource.Paste,
            getChangeData: () => clipboardData,
            scrollCaretIntoView: shouldScrollCaretIntoView,
            apiName: 'paste',
        }
    );
}

function getSegmentFormatForPaste(
    model: ShallowMutableContentModelDocument,
    pasteType: PasteType,
    isImageOnly: boolean
): ContentModelSegmentFormat {
    const selectedSegment = getSelectedSegments(model, true /*includeFormatHolder*/)[0];

    if (selectedSegment) {
        const result = getSegmentTextFormat(selectedSegment);
        if (pasteType == 'normal' && !isImageOnly) {
            // When using normal paste (Keep source formatting) set the default text color to black when creating the
            // Model from the clipboard content, so the elements that do not contain any text color in their style
            // Are set to black. Otherwise, These segments would get the selected segments format or the default text set in the content.
            // Skip this when pasting an image only, since there is no text to apply the default color to, and forcing
            // black here would incorrectly become the pending format used for text typed right after the pasted image.
            result.textColor = BlackColor;
        }

        return result;
    }

    return {};
}

function shouldMergeTable(pasteModel: ContentModelDocument): boolean | undefined {
    // If model contains a table and a paragraph element after the table with a single BR segment, remove the Paragraph after the table
    if (
        pasteModel.blocks.length == 2 &&
        pasteModel.blocks[0].blockType === 'Table' &&
        pasteModel.blocks[1].blockType === 'Paragraph' &&
        pasteModel.blocks[1].segments.length === 1 &&
        pasteModel.blocks[1].segments[0].segmentType === 'Br'
    ) {
        pasteModel.blocks.splice(1);
    }
    // Only merge table when the document contain a single table.
    return pasteModel.blocks.length === 1 && pasteModel.blocks[0].blockType === 'Table';
}

function getLastSegmentFormat(pasteModel: ContentModelDocument): ContentModelSegmentFormat {
    if (pasteModel.blocks.length == 1) {
        const [firstBlock] = pasteModel.blocks;

        if (firstBlock.blockType == 'Paragraph') {
            const segment = firstBlock.segments[firstBlock.segments.length - 1];

            return {
                ...segment.format,
            };
        }
    }

    return {};
}

function isImageOnlyFragment(pasteFragment: DocumentFragment): boolean {
    const images = pasteFragment.querySelectorAll('img');
    return (
        images.length === 1 &&
        pasteFragment.childNodes.length === 1 &&
        pasteFragment.textContent?.trim() === ''
    );
}
