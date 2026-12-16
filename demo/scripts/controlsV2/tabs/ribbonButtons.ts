import { changeImageButton } from '../demoButtons/changeImageButton';
import { changeCapitalizationButton } from '../demoButtons/changeCapitalizationButton';
import { createFormatPainterButton } from '../demoButtons/formatPainterButton';
import { createImageEditButtons } from '../demoButtons/createImageEditButtons';
import { createTableCellSizeButtons } from '../demoButtons/tableCellSizeButtons';
import { FormatPainterPlugin } from '../plugins/FormatPainterPlugin';
import { createFormatHorizontalLineButton } from '../demoButtons/formatHorizontalLineButton';
import { formatTableButton } from '../demoButtons/formatTableButton';
import { imageBorderColorButton } from '../demoButtons/imageBorderColorButton';
import { imageBorderRemoveButton } from '../demoButtons/imageBorderRemoveButton';
import { imageBorderStyleButton } from '../demoButtons/imageBorderStyleButton';
import { imageBorderWidthButton } from '../demoButtons/imageBorderWidthButton';
import { imageBoxShadowButton } from '../demoButtons/imageBoxShadowButton';
import { imageSizeButton } from '../demoButtons/imageSizeButton';
import {
    imageTextWrapInlineButton,
    imageTextWrapSquareLeftButton,
    imageTextWrapSquareRightButton,
    imageTextWrapTopAndBottomButton,
} from '../demoButtons/imageTextWrapButtons';
import { ImageEditor } from 'roosterjs-content-model-types';
import type { HorizontalLineEditPlugin } from 'roosterjs-content-model-plugins';
import { insertHorizontalLineButton } from '../demoButtons/insertHorizontalLineButton';
import { listStartNumberButton } from '../demoButtons/listStartNumberButton';
import { pasteAsMarkdownButton } from '../demoButtons/pasteAsMarkdownButton';
import { pasteButton } from '../demoButtons/pasteButton';
import { setBulletedListStyleButton } from '../demoButtons/setBulletedListStyleButton';
import { setListLevelButton } from '../demoButtons/setListLevelButton';
import { setNumberedListStyleButton } from '../demoButtons/setNumberedListStyleButton';
import { setTableCellShadeButton } from '../demoButtons/setTableCellShadeButton';
import { spaceAfterButton, spaceBeforeButton } from '../demoButtons/spaceBeforeAfterButtons';
import { spacingButton } from '../demoButtons/spacingButton';
import { tableBorderApplyButton } from '../demoButtons/tableBorderApplyButton';
import { tableBorderColorButton } from '../demoButtons/tableBorderColorButton';
import { tableBorderStyleButton } from '../demoButtons/tableBorderStyleButton';
import { tableBorderWidthButton } from '../demoButtons/tableBorderWidthButton';
import {
    tableDistributeColumnsButton,
    tableDistributeRowsButton,
} from '../demoButtons/tableDistributeButtons';
import { tableOptionsButton } from '../demoButtons/tableOptionsButton';
import { tableTitleButton } from '../demoButtons/tableTitleButton';
import { tabNames } from './getTabs';
import {
    tableAlignCellButton,
    tableAlignTableButton,
    tableDeleteButton,
    tableInsertButton,
    tableMergeButton,
    tableSplitButton,
} from '../demoButtons/tableEditButtons';
import type { RibbonButton, RibbonPlugin } from 'roosterjs-react';
import {
    alignCenterButton,
    alignJustifyButton,
    alignLeftButton,
    alignRightButton,
    backgroundColorButton,
    blockQuoteButton,
    boldButton,
    bulletedListButton,
    clearFormatButton,
    codeButton,
    decreaseFontSizeButton,
    decreaseIndentButton,
    fontButton,
    fontSizeButton,
    increaseFontSizeButton,
    increaseIndentButton,
    insertImageButton,
    insertLinkButton,
    insertTableButton,
    italicButton,
    ltrButton,
    numberedListButton,
    removeLinkButton,
    rtlButton,
    setHeadingLevelButton,
    strikethroughButton,
    subscriptButton,
    superscriptButton,
    textColorButton,
    underlineButton,
} from 'roosterjs-react';

const textButtons: RibbonButton<any>[] = [
    boldButton,
    italicButton,
    underlineButton,
    fontButton,
    fontSizeButton,
    increaseFontSizeButton,
    decreaseFontSizeButton,
    textColorButton,
    backgroundColorButton,
    superscriptButton,
    subscriptButton,
    strikethroughButton,
    changeCapitalizationButton,
];

const tableButtons: RibbonButton<any>[] = [
    insertTableButton,
    formatTableButton,
    setTableCellShadeButton,
    tableTitleButton,
    tableOptionsButton,
    tableInsertButton,
    tableDeleteButton,
    tableBorderApplyButton,
    tableBorderColorButton,
    tableBorderWidthButton,
    tableBorderStyleButton,
    tableMergeButton,
    tableSplitButton,
    tableDistributeColumnsButton,
    tableDistributeRowsButton,
    tableAlignCellButton,
    tableAlignTableButton,
];

const imageButtons: RibbonButton<any>[] = [
    insertImageButton,
    imageBorderColorButton,
    imageBorderWidthButton,
    imageBorderStyleButton,
    imageBorderRemoveButton,
    changeImageButton,
    imageBoxShadowButton,
    imageSizeButton,
    imageTextWrapInlineButton,
    imageTextWrapSquareLeftButton,
    imageTextWrapSquareRightButton,
    imageTextWrapTopAndBottomButton,
];

const insertButtons: RibbonButton<any>[] = [
    insertLinkButton,
    removeLinkButton,
    insertTableButton,
    insertImageButton,
    insertHorizontalLineButton,
];

const paragraphButtons: RibbonButton<any>[] = [
    bulletedListButton,
    numberedListButton,
    decreaseIndentButton,
    increaseIndentButton,
    blockQuoteButton,
    alignLeftButton,
    alignCenterButton,
    alignRightButton,
    alignJustifyButton,
    setHeadingLevelButton,
    codeButton,
    ltrButton,
    rtlButton,
    clearFormatButton,
    setBulletedListStyleButton,
    setNumberedListStyleButton,
    listStartNumberButton,
    setListLevelButton,
    spacingButton,
    spaceBeforeButton,
    spaceAfterButton,
    pasteButton,
    pasteAsMarkdownButton,
];

const allButtons: RibbonButton<any>[] = [
    boldButton,
    italicButton,
    underlineButton,
    fontButton,
    fontSizeButton,
    increaseFontSizeButton,
    decreaseFontSizeButton,
    textColorButton,
    backgroundColorButton,
    bulletedListButton,
    numberedListButton,
    decreaseIndentButton,
    increaseIndentButton,
    blockQuoteButton,
    alignLeftButton,
    alignCenterButton,
    alignRightButton,
    alignJustifyButton,
    insertLinkButton,
    removeLinkButton,
    insertTableButton,
    insertImageButton,
    insertHorizontalLineButton,
    superscriptButton,
    subscriptButton,
    strikethroughButton,
    changeCapitalizationButton,
    setHeadingLevelButton,
    codeButton,
    ltrButton,
    rtlButton,
    clearFormatButton,
    setBulletedListStyleButton,
    setNumberedListStyleButton,
    listStartNumberButton,
    setListLevelButton,
    formatTableButton,
    setTableCellShadeButton,
    tableOptionsButton,
    tableInsertButton,
    tableDeleteButton,
    tableMergeButton,
    tableSplitButton,
    tableDistributeColumnsButton,
    tableDistributeRowsButton,
    tableTitleButton,
    tableAlignCellButton,
    tableAlignTableButton,
    tableBorderApplyButton,
    tableBorderColorButton,
    tableBorderWidthButton,
    tableBorderStyleButton,
    imageBorderColorButton,
    imageBorderWidthButton,
    imageBorderStyleButton,
    imageBorderRemoveButton,
    changeImageButton,
    imageBoxShadowButton,
    imageSizeButton,
    imageTextWrapInlineButton,
    imageTextWrapSquareLeftButton,
    imageTextWrapSquareRightButton,
    imageTextWrapTopAndBottomButton,
    spacingButton,
    spaceBeforeButton,
    spaceAfterButton,
    pasteButton,
    pasteAsMarkdownButton,
];
export function getButtons(
    id: tabNames,
    formatPlainerPlugin?: FormatPainterPlugin,
    imageEditor?: ImageEditor,
    ribbonPlugin?: RibbonPlugin,
    horizontalLineEditPlugin?: HorizontalLineEditPlugin
) {
    switch (id) {
        case 'text':
            return [createFormatPainterButton(formatPlainerPlugin), ...textButtons];
        case 'paragraph':
            return paragraphButtons;
        case 'insert':
            return horizontalLineEditPlugin
                ? [...insertButtons, createFormatHorizontalLineButton(horizontalLineEditPlugin)]
                : insertButtons;
        case 'image':
            return imageEditor
                ? [...imageButtons, ...createImageEditButtons(imageEditor)]
                : imageButtons;
        case 'table':
            return ribbonPlugin
                ? [
                      tableButtons[0],
                      ...createTableCellSizeButtons(ribbonPlugin),
                      ...tableButtons.slice(1),
                  ]
                : tableButtons;
        case 'all': {
            const buttons = [...allButtons];
            if (horizontalLineEditPlugin) {
                buttons.splice(
                    buttons.indexOf(insertHorizontalLineButton) + 1,
                    0,
                    createFormatHorizontalLineButton(horizontalLineEditPlugin)
                );
            }
            return [
                createFormatPainterButton(formatPlainerPlugin),
                ...buttons,
                ...(ribbonPlugin ? createTableCellSizeButtons(ribbonPlugin) : []),
            ];
        }
    }
}
