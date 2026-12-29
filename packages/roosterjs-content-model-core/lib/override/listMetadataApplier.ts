import {
    ListMetadataDefinition,
    OrderedListStyleMap,
    UnorderedListStyleMap,
    getAutoListStyleType,
    getOrderedListNumberStr,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelListItemFormat,
    ContentModelListItemLevelFormat,
    ListMetadataFormat,
    MetadataApplier,
} from 'roosterjs-content-model-types';

const OrderedMapPlaceholderRegex = /\$\{(\w+)\}/;

function getListStyleValue(
    listType: 'OL' | 'UL',
    listStyleType: number,
    listNumber?: number
): string | undefined {
    if (listType == 'OL') {
        const numberStr = getOrderedListNumberStr(listStyleType, listNumber ?? 1);
        const template = OrderedListStyleMap[listStyleType];

        return template ? template.replace(OrderedMapPlaceholderRegex, numberStr) : undefined;
    } else {
        return UnorderedListStyleMap[listStyleType];
    }
}

function shouldApplyToItem(listStyleType: number, listType: 'OL' | 'UL') {
    const style =
        listType == 'OL'
            ? OrderedListStyleMap[listStyleType]
            : UnorderedListStyleMap[listStyleType];

    return style?.indexOf('"') >= 0;
}

/**
 * Get the list-style-type value of a custom marker: the marker text as a CSS string, followed by a space that
 * separates the marker from the item text. Backslashes and quotes are escaped, and control characters are encoded
 * as CSS hex escapes, so the value is always a valid CSS string
 */
function getCustomMarkerStyleValue(customMarkerStyle: string): string {
    let escapedMarker = '';

    for (let i = 0; i < customMarkerStyle.length; i++) {
        const char = customMarkerStyle[i];
        const charCode = customMarkerStyle.charCodeAt(i);

        if (char == '\\' || char == '"') {
            escapedMarker += '\\' + char;
        } else if (charCode < 0x20 || charCode == 0x7f) {
            escapedMarker += '\\' + charCode.toString(16) + ' ';
        } else {
            escapedMarker += char;
        }
    }

    return `"${escapedMarker} "`;
}

/**
 * @internal
 */
export const listItemMetadataApplier: MetadataApplier<
    ListMetadataFormat,
    ContentModelListItemFormat
> = {
    metadataDefinition: ListMetadataDefinition,
    applierFunction: (metadata, format, context) => {
        const depth = context.listFormat.currentLevel;

        if (depth >= 0) {
            const customMarkerStyle = metadata?.customMarkerStyle;

            if (customMarkerStyle) {
                format.listStyleType = getCustomMarkerStyleValue(customMarkerStyle);
            } else {
                const listType = context.listFormat.nodeStack[depth + 1]?.listType ?? 'OL';
                const listStyleType = getAutoListStyleType(listType, metadata ?? {}, depth);

                if (listStyleType !== undefined) {
                    if (shouldApplyToItem(listStyleType, listType)) {
                        format.listStyleType = getListStyleValue(
                            listType,
                            listStyleType,
                            context.listFormat.threadItemCounts[depth]
                        );
                    } else {
                        delete format.listStyleType;
                    }
                }
            }
        }
    },
};

/**
 * @internal
 */
export const listLevelMetadataApplier: MetadataApplier<
    ListMetadataFormat,
    ContentModelListItemLevelFormat
> = {
    metadataDefinition: ListMetadataDefinition,
    applierFunction: (metadata, format, context) => {
        const depth = context.listFormat.currentLevel;

        if (depth >= 0) {
            if (metadata?.customMarkerStyle) {
                // The marker is rendered on each list item, so the level must not keep its own list style
                delete format.listStyleType;
            } else {
                const listType = context.listFormat.nodeStack[depth + 1]?.listType ?? 'OL';
                const listStyleType = getAutoListStyleType(listType, metadata ?? {}, depth);

                if (listStyleType !== undefined) {
                    if (!shouldApplyToItem(listStyleType, listType)) {
                        const listNumber =
                            context.listFormat.threadItemCounts[depth] > 0
                                ? context.listFormat.threadItemCounts[depth]
                                : 1;
                        const listStyleTypeFormat = getListStyleValue(
                            listType,
                            listStyleType,
                            listNumber
                        );

                        if (listStyleTypeFormat) {
                            format.listStyleType = listStyleTypeFormat;
                        }
                    } else {
                        delete format.listStyleType;
                    }
                }
            }
        }
    },
};
