import type { ContentModelFormatContainerFormat } from 'roosterjs-content-model-types';

/**
 * @internal A preferred border-box width with an independent intrinsic minimum.
 */
export function isIntrinsicWidthContainer(
    format: Readonly<ContentModelFormatContainerFormat>,
    tagName: string
): boolean {
    return (
        tagName.toLowerCase() == 'div' &&
        format.display == 'flow-root' &&
        format.float == 'left' &&
        format.useBorderBox === true &&
        format.minWidth == 'min-content' &&
        !!format.width &&
        /^(?:\d+(?:\.\d+)?)(?:e[+-]?\d+)?px$/i.test(format.width) &&
        Number.isFinite(parseFloat(format.width)) &&
        parseFloat(format.width) > 0
    );
}
