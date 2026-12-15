import { DEFAULT_BORDER_COLOR, WRAPPER_ATTRIBUTE, WRAPPER_GAP } from '../constants';
import { wrap } from 'roosterjs-content-model-dom';
import { updateHorizontalLinePreview } from './resizeHorizontalLine';
import type { HorizontalLineEditOptions } from '../HorizontalLineEditOptions';
import type { HorizontalLineResizeContext } from '../types/HorizontalLineResizeContext';
import type { BorderFormat } from 'roosterjs-content-model-types';

/**
 * @internal
 * Measure the line and create its isolated editing UI without changing its styles.
 * Use default borders for sides with no visible border in the resize preview and commit.
 */
export function createHorizontalLineResizeContext(
    line: HTMLHRElement,
    zoomScale: number,
    options: HorizontalLineEditOptions
): HorizontalLineResizeContext {
    const doc = line.ownerDocument;
    const style = doc.defaultView!.getComputedStyle(line);
    const rect = line.getBoundingClientRect();
    const dimensions = { width: rect.width / zoomScale, height: rect.height / zoomScale };
    const wrapper = doc.createElement('div');
    const preview = line.cloneNode(false) as HTMLHRElement;

    preview.removeAttribute('id');
    // A cell-less table preview would inherit border-collapse from a table and hide its borders.
    preview.style.display = 'block';
    preview.style.position = 'absolute';
    preview.style.left = '0';
    preview.style.top = '0';
    preview.style.margin = '0';
    preview.style.boxSizing = 'border-box';
    preview.style.width = '100%';
    preview.style.height = '100%';
    preview.style.minWidth = preview.style.minHeight = '0';
    preview.style.maxWidth = preview.style.maxHeight = 'none';
    wrapper.style.cssText = 'position:relative;box-sizing:border-box;user-select:none;';
    wrapper.contentEditable = 'false';
    wrapper.style.marginTop = style.marginTop;
    wrapper.style.marginBottom = style.marginBottom;
    wrapper.style.marginLeft = style.marginLeft;
    wrapper.style.marginRight = style.marginRight;
    wrapper.style.outline = '1px solid ' + (options.borderColor ?? DEFAULT_BORDER_COLOR);
    wrapper.style.outlineOffset = WRAPPER_GAP + 'px';
    wrapper.appendChild(preview);

    const defaultBorderFormat: BorderFormat = {};
    const [top, right, bottom, left] = (['Top', 'Right', 'Bottom', 'Left'] as const).map(side => {
        const widthKey = `border${side}Width` as const;
        const borderKey = `border${side}` as const;
        const width = parseFloat(style[widthKey]);
        if (width == 0) {
            defaultBorderFormat[borderKey] = '1px solid gray';
            return 1;
        }
        return width;
    });
    const context: HorizontalLineResizeContext = {
        line,
        wrapper,
        preview,
        dimensions,
        originalDimensions: { ...dimensions },
        widthAdjustment:
            left + right + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight),
        heightAdjustment:
            top + bottom + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom),
        defaultBorderFormat,
        useBorderBox: style.boxSizing == 'border-box',
        host: wrap(doc, line, 'span'),
        handles: new Map(),
        helpers: [],
    };
    context.host.setAttribute(WRAPPER_ATTRIBUTE, '');
    context.host.style.display = 'contents';
    context.host.attachShadow({ mode: 'open' }).appendChild(wrapper);
    updateHorizontalLinePreview(context);
    return context;
}
