import type { DragAndDropHandler } from '../../pluginUtils/DragAndDrop/DragAndDropHandler';
import type {
    HorizontalLineDimensions,
    HorizontalLineResizeContext,
    HorizontalLineResizeHandleContext,
} from '../types/HorizontalLineResizeContext';

/**
 * @internal
 * Shared mouse and touch resize handler.
 */
export const HorizontalLineResizer: DragAndDropHandler<
    HorizontalLineResizeHandleContext,
    HorizontalLineDimensions
> = {
    onDragStart: ({ context }) => ({ ...context.dimensions }),
    onDragging: (context, _event, initial, deltaX, deltaY) => {
        resizeHorizontalLine(context, initial, deltaX, deltaY);
        return false;
    },
    onDragEnd: () => true,
};

/**
 * @internal
 * Resize from a drag's initial dimensions or the current keyboard dimensions.
 */
export function resizeHorizontalLine(
    { context, horizontal, vertical, options }: HorizontalLineResizeHandleContext,
    initial: HorizontalLineDimensions,
    deltaX: number,
    deltaY: number
) {
    context.dimensions.width = horizontal
        ? Math.max(
              options.minWidth ?? 10,
              context.widthAdjustment,
              initial.width + deltaX * horizontal
          )
        : Math.max(context.widthAdjustment, initial.width);
    context.dimensions.height = vertical
        ? Math.max(
              options.minHeight ?? 2,
              2,
              context.heightAdjustment,
              initial.height + deltaY * vertical
          )
        : Math.max(context.heightAdjustment, initial.height);
    updateHorizontalLinePreview(context);
}

/**
 * @internal
 */
export function updateHorizontalLinePreview(context: HorizontalLineResizeContext) {
    const { wrapper, preview, line, dimensions, originalDimensions, defaultBorderFormat } = context;
    const resized =
        dimensions.width !== originalDimensions.width ||
        dimensions.height !== originalDimensions.height;
    wrapper.style.width = dimensions.width + 'px';
    wrapper.style.height = dimensions.height + 'px';
    (['borderTop', 'borderRight', 'borderBottom', 'borderLeft'] as const).forEach(key => {
        const value = defaultBorderFormat[key];
        if (value) {
            const styleKey = `${key}Style` as const;
            preview.style[key] = resized
                ? value
                : line.style[key] || (line.style[styleKey] == 'none' ? 'none' : '');
        }
    });
}
