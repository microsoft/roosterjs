import { getStyles } from '../utils/getStyles';
import { sanitizeWordValue } from './createWordStyleLookup';
import { processAsListItem, setupListFormat } from '../utils/customListUtils';
import { sanitizeWordAutospaceOutput } from './createWordAutospaceParser';
import {
    getListStyleTypeFromString,
    isElementOfType,
    isEmpty,
    isNodeOfType,
    parseFormat,
    writeLineBreak,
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
    DomToModelOption,
    DomToModelOptionForSanitizing,
    ContentModelSegmentFormat,
    FormatParser,
} from 'roosterjs-content-model-types';

/** Word list metadata style name */
const MSO_LIST = 'mso-list';
const MSO_LIST_IGNORE = 'ignore';
const WORD_FIRST_LIST = 'l0';
const TEMPLATE_VALUE_REGEX = /%[0-9a-zA-Z]+/g;
const BULLET_METADATA = 'bullet';

interface WordDesktopListFormat extends DomToModelListFormat {
    wordLineBreakSupplied?: boolean;
    wordLevel?: number | '';
    wordList?: string;
    wordKnownLevels?: Map<string, ContentModelListLevel[]>;
    wordPreservedMarkers?: WeakSet<HTMLElement>;
    wordMarkerNumbers?: Map<string, number>;
}

interface WordListFormat extends ContentModelListItemFormat {
    wordList?: string;
}

type WordListOptions = DomToModelOption &
    Partial<Pick<DomToModelOptionForSanitizing, 'attributeSanitizers' | 'styleSanitizers'>>;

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
    options: WordListOptions = {},
    parseMarkerFormat?: FormatParser<ContentModelSegmentFormat>
) {
    if (!styles[MSO_LIST]) {
        return false;
    }

    const listFormat = context.listFormat as WordDesktopListFormat;
    if (!listFormat.wordKnownLevels) {
        listFormat.wordKnownLevels = new Map<string, ContentModelListLevel[]>();
    }
    const rawStyle = element.getAttribute('style') || '';
    const acceptedStyle = sanitizeWordValue(
        rawStyle,
        options.attributeSanitizers,
        'style',
        element.tagName
    );
    const source = element.ownerDocument.createElement('span');
    source.setAttribute('style', acceptedStyle || '');
    const acceptedStyles = acceptedStyle == rawStyle ? styles : getStyles(source);
    const wordListStyle =
        sanitizeWordValue(
            acceptedStyles[MSO_LIST] || '',
            options.styleSanitizers,
            MSO_LIST,
            element.tagName
        ) || '';

    if (wordListStyle.toLowerCase() === MSO_LIST_IGNORE) {
        return !listFormat.wordPreservedMarkers?.has(element);
    }

    const [lNumber, level, listOverride] = wordListStyle.split(' ');
    // Try get the list metadata from word, which follows this format: l1 level1 lfo2
    // If we are able to get the level property means we can process this element to be a list
    listFormat.wordLevel = level && parseInt(level.substr('level'.length));
    // LFO identifies a list instance; independent instances can share a definition.
    const listDefinition = lNumber || WORD_FIRST_LIST;
    listFormat.wordList = listOverride ? `${listDefinition}:${listOverride}` : listDefinition;

    if (listFormat.levels.length == 0) {
        listFormat.levels = listFormat.wordKnownLevels.get(listFormat.wordList) || [];
    }

    if (wordListStyle && group && typeof listFormat.wordLevel === 'number') {
        const { wordLevel, wordList } = listFormat;
        const isHeading = /^H[1-6]$/.test(element.tagName);
        // Retrieve the Fake bullet on the element and also the list type
        let listMetadata = metadata.get(`${lNumber}:${level}`);
        const overrideMetadata = listOverride
            ? metadata.get(`${lNumber}:${level} ${listOverride}`)
            : undefined;

        if (overrideMetadata) {
            listMetadata = {
                'mso-level-number-format':
                    overrideMetadata['mso-level-number-format'] ??
                    listMetadata?.['mso-level-number-format'],
                'mso-level-start-at':
                    overrideMetadata['mso-level-start-at'] ??
                    listMetadata?.['mso-level-start-at'] ??
                    '1',
                'mso-level-text':
                    overrideMetadata['mso-level-text'] ?? listMetadata?.['mso-level-text'],
                'mso-level-legal-format':
                    overrideMetadata['mso-level-legal-format'] ??
                    listMetadata?.['mso-level-legal-format'],
            };
        }

        const numberFormat = listMetadata?.['mso-level-number-format'];
        if (numberFormat) {
            listMetadata = {
                ...listMetadata,
                'mso-level-number-format':
                    sanitizeWordValue(
                        numberFormat,
                        options.styleSanitizers,
                        'mso-level-number-format',
                        element.tagName
                    ) ?? undefined,
            };
        }
        const legalFormat = sanitizeWordValue(
            listMetadata?.['mso-level-legal-format'] || '',
            options.styleSanitizers,
            'mso-level-legal-format',
            element.tagName
        );
        const resolvedNumberFormat = resolveNumberFormat(listMetadata, legalFormat);
        const legal =
            legalFormat?.trim().toLowerCase() == 'yes' &&
            resolvedNumberFormat != BULLET_METADATA &&
            resolvedNumberFormat != 'none';

        const bulletElement = getBulletElement(element);
        const decimalMarker = !listMetadata
            ? bulletElement?.textContent?.trim().match(/^([1-9]\d*)([.)])$/)
            : undefined;
        const markerNumber = decimalMarker ? Number(decimalMarker[1]) : undefined;

        if (
            !listMetadata &&
            bulletElement &&
            (element.closest('li') || !Number.isSafeInteger(markerNumber))
        ) {
            // Native lists already supply a replacement marker; incomplete pseudo-lists do not.
            if (!element.closest('li')) {
                if (!listFormat.wordPreservedMarkers) {
                    listFormat.wordPreservedMarkers = new WeakSet<HTMLElement>();
                }

                const preservedMarkers = listFormat.wordPreservedMarkers;

                [
                    bulletElement,
                    ...Array.from(bulletElement.querySelectorAll<HTMLElement>('*')),
                ].forEach(marker => preservedMarkers.add(marker));
            }

            return false;
        }

        if (decimalMarker?.[2] == ')') {
            listMetadata = { 'mso-level-text': '%1)' };
        }

        const listType = resolvedNumberFormat != BULLET_METADATA ? 'OL' : 'UL';

        // Create the new level of the list item and parse the format
        setupListFormat(listType, element, context, wordLevel, listFormat, group, [
            wordListPaddingParser,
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

        const numberless = resolvedNumberFormat == 'none' && !listMetadata?.['mso-level-text'];
        const { style: nativeStyle, isDefault } = getListStyleFromMetadata(
            listMetadata,
            resolvedNumberFormat,
            wordLevel
        );
        const leadingZero = nativeStyle == 'decimal-leading-zero';
        const preset = getListStyleTypeFromString(listType, nativeStyle);
        const literalText =
            listType == 'UL' && preset === undefined && listMetadata?.['mso-level-text']
                ? sanitizeWordValue(
                      listMetadata['mso-level-text'],
                      options.styleSanitizers,
                      'mso-level-text',
                      element.tagName
                  )
                : undefined;
        const literal = literalText ? quoteLiteralBullet(decodeCssEscapes(literalText)) : undefined;
        // Standard CSS and policies are authoritative over native default presentation.
        // Legal templates use only existing dynamic presets, not a composite renderer.
        const hasStandardStyle = !!element.style.listStyleType;
        const nativePresetStyle =
            (legal || isDefault) && preset !== undefined ? nativeStyle : undefined;
        const nativeFallback =
            literal || nativePresetStyle || (leadingZero ? 'decimal-leading-zero' : 'none');
        const usesStyle =
            hasStandardStyle || numberless || leadingZero || !!nativePresetStyle || !!literal;
        const styleEnabled = options.formatParserOverride?.listStyle !== null;
        if (usesStyle || !styleEnabled) {
            currentLevelFormat.listStyleType = styleEnabled
                ? resolveListStyle(
                      options.formatParserOverride?.listStyle
                          ? currentLevelFormat.listStyleType || ''
                          : hasStandardStyle
                          ? source.style.listStyleType
                          : nativeFallback,
                      element,
                      listType,
                      options
                  )
                : undefined;
        }
        const bullet =
            (leadingZero || legal || isDefault) &&
            styleEnabled &&
            !hasStandardStyle &&
            !options.formatParserOverride?.listStyle &&
            currentLevelFormat.listStyleType == nativeStyle
                ? preset
                : usesStyle || !styleEnabled
                ? undefined
                : preset;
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
                bulletElement && !numberless
                    ? getBulletFormatElements(bulletElement, element)
                    : undefined,
                listItem => {
                    if (usesStyle || !styleEnabled) {
                        listItem.format.listStyleType = currentLevelFormat.listStyleType;
                    }
                    // A generated list marker is not editable text. Its proofing flag must
                    // not become the LI's inherited proofing policy for the source body.
                    if (context.segmentFormat.spellCheck === undefined) {
                        delete listItem.formatHolder.format.spellCheck;
                    } else {
                        listItem.formatHolder.format.spellCheck = context.segmentFormat.spellCheck;
                    }

                    const markerAutospace = listItem.formatHolder.format.textAutospace;
                    // This paragraph's policy must not govern a subsequent reconstructed LI.
                    delete listItem.formatHolder.format.hyphens;
                    listFormat.wordLineBreakSupplied =
                        listFormat.wordLineBreakSupplied ||
                        !!context.segmentFormat.lineBreak ||
                        !!listItem.formatHolder.format.lineBreak;
                    if (
                        listFormat.wordLineBreakSupplied &&
                        context.lineBreakReset?.isCurrent() &&
                        !context.segmentFormat.lineBreak
                    ) {
                        // Source siblings may become nested LIs. An absent source body
                        // must not acquire an earlier marker/LI's supplied policy.
                        const owner = element.ownerDocument.createElement('span');
                        const reset: ContentModelSegmentFormat = {};
                        writeLineBreak(owner.style, context.lineBreakReset.value);
                        parseFormat(owner, context.formatParsers.segment, reset, context);
                        if (reset.lineBreak === context.lineBreakReset.value) {
                            context.segmentFormat.lineBreak = reset.lineBreak;
                            if (!listItem.formatHolder.format.lineBreak) {
                                listItem.formatHolder.format.lineBreak = reset.lineBreak;
                            }
                        }
                    }
                    if (markerAutospace) {
                        const accepted = sanitizeWordAutospaceOutput(
                            element,
                            markerAutospace,
                            options,
                            ['li']
                        );
                        if (accepted) {
                            listItem.formatHolder.format.textAutospace = accepted;
                        } else {
                            delete listItem.formatHolder.format.textAutospace;
                        }
                    }

                    const markerWeight = listItem.formatHolder.format.fontWeight;

                    if (
                        context.segmentFormat.lang === undefined &&
                        listItem.formatHolder.format.lang !== undefined
                    ) {
                        // The marker's language on LI must not become the source body's language.
                        context.segmentFormat.lang = '';
                    }

                    if (
                        context.segmentFormat.fontWeight === undefined &&
                        markerWeight &&
                        markerWeight != 'normal' &&
                        markerWeight != '400'
                    ) {
                        // The marker becomes the LI's implicit weight, not the source body's.
                        context.segmentFormat.fontWeight = 'normal';
                    }

                    if (
                        context.segmentFormat.italic === undefined &&
                        listItem.formatHolder.format.italic
                    ) {
                        // Keep the source body's normal style when the marker makes the LI italic.
                        context.segmentFormat.italic = false;
                    }

                    if (
                        context.segmentFormat.textTransform === undefined &&
                        listItem.formatHolder.format.textTransform
                    ) {
                        // A marker's case presentation must not become the ordinary body's.
                        context.segmentFormat.textTransform = 'none';
                    }
                    if (
                        context.segmentFormat.fontVariantCaps === undefined &&
                        listItem.formatHolder.format.fontVariantCaps
                    ) {
                        context.segmentFormat.fontVariantCaps = 'normal';
                    }
                    if (isHeading && listType == 'OL') {
                        listItem.format.marginLeft = '0px';
                        listItem.format.marginRight = '0px';
                        listItem.format.listStylePosition = 'inside';

                        // Preserve Word's rendered number when its outline template is unsupported.
                        const number = bulletElement?.textContent?.trim();
                        if (
                            !usesStyle &&
                            styleEnabled &&
                            bullet === undefined &&
                            number &&
                            /^\d+(?:\.\d+)*[.)]?$/.test(number)
                        ) {
                            listItem.format.listStyleType = '"' + number + ' "';
                        }
                    } else if (wordLevel > 1 && !isHeading) {
                        delete listItem.format.marginLeft;
                        delete listItem.format.marginRight;
                    }

                    if (listType == 'OL') {
                        setStartNumber(listItem, context, listMetadata, element);

                        if (markerNumber !== undefined) {
                            if (!listFormat.wordMarkerNumbers) {
                                listFormat.wordMarkerNumbers = new Map<string, number>();
                            }

                            const previous = listFormat.wordMarkerNumbers.get(wordListStyle) || 0;

                            if (markerNumber != previous + 1) {
                                listItem.levels[
                                    listItem.levels.length - 1
                                ].format.startNumberOverride = markerNumber;
                            }

                            listFormat.wordMarkerNumbers.set(wordListStyle, markerNumber);
                        }
                    }
                },
                parseMarkerFormat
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

function resolveListStyle(
    value: string,
    element: HTMLElement,
    listType: 'OL' | 'UL',
    options: WordListOptions
): string | undefined {
    const probe = element.ownerDocument.createElement('span');
    let style: string | null = value;

    // Both the source paragraph and synthesized list owners must accept the style.
    for (const tag of [element.tagName, listType, 'LI'].filter(
        (tag, index, tags) => tags.indexOf(tag) == index
    )) {
        if (!style) {
            return undefined;
        }
        style = sanitizeWordValue(style, options.styleSanitizers, 'list-style-type', tag);
        probe.style.listStyleType = '';
        probe.style.listStyleType = style || '';
        if (tag != element.tagName) {
            probe.setAttribute(
                'style',
                sanitizeWordValue(
                    probe.getAttribute('style') || '',
                    options.attributeSanitizers,
                    'style',
                    tag
                ) || ''
            );
        }
        style = probe.style.listStyleType;
    }

    return style || undefined;
}

function resolveNumberFormat(listMetadata: WordMetadata | undefined, legalFormat: string | null) {
    const format = listMetadata?.['mso-level-number-format']?.trim().toLowerCase() || 'decimal';

    // Word coerces each numeric reference, including itself, except ArabicLZ.
    return legalFormat?.trim().toLowerCase() == 'yes' &&
        format != BULLET_METADATA &&
        format != 'none' &&
        format != 'arabic-leading-zero'
        ? 'decimal'
        : format;
}

function getListStyleFromMetadata(
    listMetadata: WordMetadata | undefined,
    templateType: string,
    wordLevel: number
) {
    let templateFinal: string;
    const template = listMetadata?.['mso-level-text']
        ? decodeCssEscapes(listMetadata['mso-level-text'])
        : '';
    // Word normally omits this default, but an LFO can force its explicit export.
    // Only the actual current Word counter is equivalent to the primitive.
    const isDefault =
        template == `%${wordLevel}.` && templateType != BULLET_METADATA && templateType != 'none';

    if (listMetadata?.['mso-level-text'] && !isDefault) {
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
        const expandedTemplate = template.replace(TEMPLATE_VALUE_REGEX, '${' + templateValue + '}');

        templateFinal = '"' + expandedTemplate + ' "';
    } else {
        switch (templateType) {
            case 'arabic-leading-zero':
                templateFinal = 'decimal-leading-zero';
                break;
            case 'alpha-upper':
                templateFinal = 'upper-alpha';
                break;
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

    return { style: templateFinal, isDefault };
}

function decodeCssEscapes(value: string): string {
    return value.replace(
        /\\(?:([0-9a-f]{1,6})(?:\r\n|[ \t\n\r\f])?|\r\n|[\n\r\f]|([\s\S]))/gi,
        (_match, hex: string | undefined, character: string | undefined) => {
            if (!hex) {
                return character || '';
            }

            const codePoint = parseInt(hex, 16);
            return codePoint == 0 ||
                codePoint > 0x10ffff ||
                (codePoint >= 0xd800 && codePoint <= 0xdfff)
                ? '\uFFFD'
                : String.fromCodePoint(codePoint);
        }
    );
}

function quoteLiteralBullet(value: string): string {
    // CSS strings need their own escaping, not identifier or HTML escaping.
    return (
        '"' +
        Array.from(value)
            .map(character =>
                character == '"' || character == '\\'
                    ? '\\' + character
                    : character.charCodeAt(0) < 32 || character.charCodeAt(0) == 127
                    ? '\\' + character.charCodeAt(0).toString(16) + ' '
                    : character
            )
            .join('') +
        '"'
    );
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
    element: HTMLElement
): void {
    if (element.style.marginLeft && parseInt(element.style.marginLeft) != 0) {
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
    let node: Node | null = element.firstChild;

    while (node) {
        if (
            isNodeOfType(node, 'COMMENT_NODE') ||
            (isNodeOfType(node, 'TEXT_NODE') && !node.textContent?.trim())
        ) {
            node = node.nextSibling;
        } else if (isNodeOfType(node, 'ELEMENT_NODE')) {
            if (getStyles(node)[MSO_LIST]?.toLowerCase() === MSO_LIST_IGNORE) {
                return node;
            }

            // Only descend the leading content path, never search past the body for Ignore.
            node = node.firstChild;
        } else {
            break;
        }
    }
}

function getBulletFormatElements(marker: HTMLElement, element: HTMLElement): HTMLElement[] {
    const walker = marker.ownerDocument.createTreeWalker(marker, NodeFilter.SHOW_TEXT);
    let text = walker.nextNode();

    while (text && !text.textContent?.trim()) {
        text = walker.nextNode();
    }

    // Follow the marker glyph, not a trailing font-sized gutter or a sibling body run.
    let wrapper: HTMLElement | null = text?.parentElement || marker;
    const elements: HTMLElement[] = [];

    while (wrapper && wrapper != element) {
        elements.unshift(wrapper);
        wrapper = wrapper.parentElement;
    }

    return elements;
}
