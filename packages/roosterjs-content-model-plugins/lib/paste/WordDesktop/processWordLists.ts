import { getStyles } from '../utils/getStyles';
import { processAsListItem, setupListFormat } from '../utils/customListUtils';
import {
    getListStyleTypeFromString,
    isElementOfType,
    isEmpty,
    isNodeOfType,
    parseValueWithUnit,
} from 'roosterjs-content-model-dom';
import type { WordMetadata } from './WordMetadata';
import type {
    ContentModelBlockGroup,
    ContentModelListItem,
    ContentModelListItemFormat,
    ContentModelListItemLevelFormat,
    ContentModelListLevel,
    DomToModelContext,
    DomToModelListFormat,
} from 'roosterjs-content-model-types';

/** Word list metadata style name */
const MSO_LIST = 'mso-list';
const MSO_LIST_IGNORE = 'ignore';
const WORD_FIRST_LIST = 'l0';
const TEMPLATE_VALUE_REGEX = /%[0-9a-zA-Z]+/g;
const OUTLINE_NUMBER_REGEX = /^\d+(?:\.\d+)*[.)]?$/;
const BULLET_METADATA = 'bullet';

interface WordDesktopListFormat extends DomToModelListFormat {
    wordLevel?: number | '';
    wordList?: string;
    wordKnownLevels?: Map<string, ContentModelListLevel[]>;
}

interface WordListFormat extends ContentModelListItemFormat {
    wordList?: string;
}

/**
 * @internal
 * @param styles
 * @param group
 * @param element
 * @param context
 * @returns
 */
export function processWordList(
    styles: Record<string, string>,
    group: ContentModelBlockGroup,
    element: HTMLElement,
    context: DomToModelContext,
    metadata: Map<string, WordMetadata>,
    listParagraphStyles: Record<string, string> = {}
) {
    const listFormat = context.listFormat as WordDesktopListFormat;
    if (!listFormat.wordKnownLevels) {
        listFormat.wordKnownLevels = new Map<string, ContentModelListLevel[]>();
    }
    const wordListStyle = styles[MSO_LIST] || '';

    // If the element contains Ignore style, do not process it,
    // Usually this element contains the fake bullet used in Word Desktop.
    if (wordListStyle.toLowerCase() === MSO_LIST_IGNORE) {
        return true;
    }

    const [lNumber, level] = wordListStyle.split(' ');
    // Try get the list metadata from word, which follows this format: l1 level1 lfo2
    // If we are able to get the level property means we can process this element to be a list
    listFormat.wordLevel = level && parseInt(level.substr('level'.length));
    listFormat.wordList = lNumber || WORD_FIRST_LIST;

    if (listFormat.levels.length == 0) {
        listFormat.levels =
            (listFormat.wordList && listFormat.wordKnownLevels.get(listFormat.wordList)) || [];
    }

    if (wordListStyle && group && typeof listFormat.wordLevel === 'number') {
        const { wordLevel, wordList } = listFormat;
        const isHeading = /^H[1-6]$/.test(element.tagName);
        const hasDefaultMargin =
            !isHeading &&
            wordLevel == 1 &&
            hasDefaultListParagraphMargin(
                element,
                listParagraphStyles[element.tagName.toLowerCase()]
            );
        // Retrieve the Fake bullet on the element and also the list type
        const listMetadata = metadata.get(`${lNumber}:${level}`);
        const listType =
            listMetadata?.['mso-level-number-format']?.toLowerCase() != BULLET_METADATA
                ? 'OL'
                : 'UL';

        // Create the new level of the list item and parse the format
        setupListFormat(listType, element, context, wordLevel, listFormat, group, [
            (format, listElement) => wordListPaddingParser(format, listElement, hasDefaultMargin),
        ]);
        const currentLevelFormat = listFormat.levels[listFormat.levels.length - 1]
            .format as WordListFormat;
        currentLevelFormat.wordList = wordList;

        if (isHeading) {
            // Keep Word's heading spacing on the item, not on synthesized list wrappers.
            currentLevelFormat.paddingLeft = '0px';
            currentLevelFormat.paddingRight = '0px';
            currentLevelFormat.marginTop = '0px';
            currentLevelFormat.marginBottom = '0px';
        } else if (wordLevel > 1) {
            delete currentLevelFormat.paddingLeft;
            delete currentLevelFormat.paddingRight;
        }

        const bullet = getBulletFromMetadata(listMetadata, listType);
        const bulletElement = getBulletElement(element);
        const listFormatMetadata = bullet
            ? {
                  unorderedStyleType: listType == 'UL' ? bullet : undefined,
                  orderedStyleType: listType == 'OL' ? bullet : undefined,
              }
            : undefined;

        const originalSegmentFormat = context.segmentFormat;

        try {
            context.segmentFormat = { ...originalSegmentFormat };
            processAsListItem(
                context,
                element,
                group,
                listFormatMetadata,
                bulletElement,
                listItem => {
                    if (isHeading && listType == 'OL') {
                        listItem.format.marginLeft = '0px';
                        listItem.format.marginRight = '0px';
                        listItem.format.listStylePosition = 'inside';

                        // Preserve Word's rendered number when its outline template is unsupported.
                        if (bullet === undefined) {
                            // Read the bullet element first, so every heading it labels keeps that label even where the number
                            // element's text differs. When its text isn't a number, for example when Word's number is nested
                            // deeper or shares a wrapper with the heading's text, read the number element itself
                            const number =
                                getOutlineNumber(bulletElement) ??
                                getOutlineNumber(getNumberElement(element));

                            if (number) {
                                listItem.format.listStyleType = '"' + number + ' "';
                            }
                        }
                    } else if (wordLevel > 1 && !isHeading) {
                        delete listItem.format.marginLeft;
                        delete listItem.format.marginRight;
                    } else if (hasDefaultMargin) {
                        // The list wrapper already provides the normalized paragraph indentation.
                        delete listItem.format.marginLeft;
                    }

                    if (listType == 'OL') {
                        setStartNumber(listItem, context, listMetadata, element);
                    }
                }
            );
        } finally {
            context.segmentFormat = originalSegmentFormat;
        }

        if (
            listFormat.levels.length > 0 &&
            listFormat.wordKnownLevels.get(wordList) != listFormat.levels
        ) {
            listFormat.wordKnownLevels.set(wordList, [...listFormat.levels]);
        }
        return true;
    }

    return false;
}

function hasDefaultListParagraphMargin(element: HTMLElement, paragraphStyles: string | undefined) {
    if (!paragraphStyles || !element.style.marginLeft) {
        return false;
    }

    const defaultParagraph = element.ownerDocument.createElement(element.tagName);
    defaultParagraph.style.cssText = paragraphStyles;
    const defaultMargin = parseValueWithUnit(defaultParagraph.style.marginLeft, element);

    return (
        defaultMargin > 0 && parseValueWithUnit(element.style.marginLeft, element) == defaultMargin
    );
}

function getBulletFromMetadata(listMetadata: WordMetadata | undefined, listType: 'OL' | 'UL') {
    const templateType = listMetadata?.['mso-level-number-format'] || 'decimal';
    let templateFinal: string;

    if (listMetadata?.['mso-level-text']) {
        let templateValue: string = '';
        switch (templateType) {
            case 'alpha-upper':
                templateValue = 'UpperAlpha';
                break;
            case 'alpha-lower':
                templateValue = 'LowerAlpha';
                break;
            case 'roman-lower':
                templateValue = 'LowerRoman';
                break;
            case 'roman-upper':
                templateValue = 'UpperRoman';
                break;
            default:
                templateValue = 'Number';
                break;
        }
        const template = (listMetadata['mso-level-text'] || '')
            .replace('\\', '')
            .replace('"', '')
            .replace(TEMPLATE_VALUE_REGEX, '${' + templateValue + '}');

        templateFinal = '"' + template + ' "';
    } else {
        switch (templateType) {
            case 'alpha-lower':
                templateFinal = 'lower-alpha';
                break;
            case 'roman-lower':
                templateFinal = 'lower-roman';
                break;
            case 'roman-upper':
                templateFinal = 'upper-roman';
                break;
            default:
                templateFinal = 'decimal';
                break;
        }
    }

    return getListStyleTypeFromString(listType, templateFinal);
}

function setStartNumber(
    listItem: ContentModelListItem,
    context: DomToModelContext,
    listMetadata: WordMetadata | undefined,
    element: HTMLElement
) {
    const {
        listParent,
        wordList,
        wordKnownLevels,
        wordLevel,
        levels,
    } = context.listFormat as WordDesktopListFormat;

    const block = getLastNotEmptyBlock(listParent);
    if (
        (block?.blockType != 'BlockGroup' ||
            block.blockGroupType != 'ListItem' ||
            (wordLevel &&
                (block.levels[wordLevel]?.format as WordListFormat)?.wordList != wordList)) &&
        wordList
    ) {
        const start = listMetadata?.['mso-level-start-at']
            ? parseInt(listMetadata['mso-level-start-at'])
            : NaN;
        const knownLevel = wordKnownLevels?.get(wordList) || [];

        if (start != undefined && !isNaN(start) && knownLevel.length != levels.length) {
            listItem.levels[listItem.levels.length - 1].format.startNumberOverride = start;
        } else if (
            isElementOfType(element, 'li') &&
            isNodeOfType(element.parentElement, 'ELEMENT_NODE') &&
            isElementOfType(element.parentElement, 'ol') &&
            element.parentElement.firstElementChild == element &&
            knownLevel.length != element.parentElement.start
        ) {
            listItem.levels[listItem.levels.length - 1].format.startNumberOverride =
                element.parentElement.start;
        }
    }
}

function getLastNotEmptyBlock(listParent: ContentModelBlockGroup | undefined) {
    for (let index = (listParent?.blocks.length || 0) - 1; index > 0; index--) {
        const result = listParent?.blocks[index];
        if (result && !isEmpty(result)) {
            return result;
        }
    }

    return undefined;
}

function wordListPaddingParser(
    format: ContentModelListItemLevelFormat,
    element: HTMLElement,
    hasDefaultMargin: boolean
): void {
    if (!hasDefaultMargin && element.style.marginLeft && parseInt(element.style.marginLeft) != 0) {
        format.paddingLeft = '0px';
    }
    if (element.style.marginRight && parseInt(element.style.marginRight) != 0) {
        format.paddingRight = '0px';
    }
}
/**
 * Get the bullet element from word list item.
 * The first element of the list contains the bullet element, which contains the mso-list:ignore style.
 * @example
 *  <p class=MsoListParagraphCxSpFirst style='text-indent:-18.0pt;mso-list:l0 level1 lfo1'>
 *      <![if !supportLists]>
 *          <span lang=EN-US style='mso-fareast-font-family:Aptos;mso-fareast-theme-font:minor-latin; mso-bidi-font-family:Aptos;mso-bidi-theme-font:minor-latin;color:#C00000; mso-ansi-language:EN-US'>
 *              <span style='mso-list:Ignore'> <-- This is the bullet element
 *                  1.
 *                  <span style='font:7.0pt "Times New Roman"'>
 *                      &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
 *                  </span>
 *              </span>
 *          </span>
 *      <![endif]>
 *      <span lang=EN-US style='color:#C00000; mso-ansi-language:EN-US'>
 *          Content in list<o:p></o:p>
 *      </span>
 *  </p>
 * @returns
 */
function getBulletElement(element: HTMLElement): HTMLElement | undefined {
    const firstChild = element.firstElementChild;
    let isBulletElement = false;

    if (isNodeOfType(firstChild, 'ELEMENT_NODE') && isWordListMarker(firstChild)) {
        return firstChild;
    }

    if (firstChild) {
        for (let i = 0; i < firstChild.childNodes.length; i++) {
            const child = firstChild.childNodes[i];

            if (isNodeOfType(child, 'ELEMENT_NODE') && isWordListMarker(child)) {
                isBulletElement = true;
                break;
            }
        }
    }

    return firstChild && isBulletElement ? (firstChild as HTMLElement) : undefined;
}

/**
 * Whether element holds Word's list number or bullet, which Word marks with mso-list:Ignore
 */
function isWordListMarker(element: HTMLElement): boolean {
    return getStyles(element)[MSO_LIST]?.toLowerCase() === MSO_LIST_IGNORE;
}

/**
 * Get the element's text if it's an outline number, like 1, 1.1, or 1.1.1, and undefined otherwise
 */
function getOutlineNumber(element: HTMLElement | undefined): string | undefined {
    const text = element?.textContent?.trim();

    return text && OUTLINE_NUMBER_REGEX.test(text) ? text : undefined;
}

/**
 * Get Word's number in a list paragraph: the element with mso-list:Ignore around the paragraph's first
 * non-whitespace text. Unlike getBulletElement, this looks through any number of wrappers, since Word can write
 * <font><span><span style='mso-list:Ignore'>1.1</span></span></font>, with an <i> or a table-of-contents bookmark
 * <a> around it. getBulletElement still looks only two levels deep: its element also sets the number's format, so
 * looking deeper would change how numbers look in Word lists whose numbers are nested deeper.
 */
function getNumberElement(element: HTMLElement): HTMLElement | undefined {
    for (
        let node = getFirstNonWhitespaceText(element)?.parentElement;
        node && node != element;
        node = node.parentElement
    ) {
        if (isWordListMarker(node)) {
            return node;
        }
    }

    return undefined;
}

function getFirstNonWhitespaceText(node: Node): Text | undefined {
    for (let child = node.firstChild; child; child = child.nextSibling) {
        if (isNodeOfType(child, 'TEXT_NODE')) {
            if (child.nodeValue?.trim()) {
                return child;
            }
        } else if (isNodeOfType(child, 'ELEMENT_NODE')) {
            const text = getFirstNonWhitespaceText(child);

            if (text) {
                return text;
            }
        }
    }

    return undefined;
}
