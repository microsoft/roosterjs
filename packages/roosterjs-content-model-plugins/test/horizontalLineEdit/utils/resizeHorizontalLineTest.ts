import { createResizeContext } from '../HorizontalLineEditTestHelper';
import {
    getHorizontalLineHeightFormat,
    HorizontalLineResizer,
    resizeHorizontalLine,
    updateHorizontalLinePreview,
} from '../../../lib/horizontalLineEdit/utils/resizeHorizontalLine';
import type {
    HorizontalLineResizeContext,
    HorizontalLineResizeHandleContext,
} from '../../../lib/horizontalLineEdit/types/HorizontalLineResizeContext';

describe('resizeHorizontalLine', () => {
    let context: HorizontalLineResizeContext;

    beforeEach(() => {
        context = createResizeContext();
    });

    [
        { direction: 'nw', horizontal: -1, vertical: -1 },
        { direction: 'n', horizontal: 0, vertical: -1 },
        { direction: 'ne', horizontal: 1, vertical: -1 },
        { direction: 'e', horizontal: 1, vertical: 0 },
        { direction: 'se', horizontal: 1, vertical: 1 },
        { direction: 's', horizontal: 0, vertical: 1 },
        { direction: 'sw', horizontal: -1, vertical: 1 },
        { direction: 'w', horizontal: -1, vertical: 0 },
    ].forEach(({ direction, horizontal, vertical }) => {
        it('grows and shrinks from the ' + direction + ' handle', () => {
            const handle: HorizontalLineResizeHandleContext = {
                context,
                horizontal,
                vertical,
                options: {},
            };
            const initial = { ...context.dimensions };
            resizeHorizontalLine(handle, initial, horizontal * 20, vertical * 10);
            expect(context.dimensions).toEqual({
                width: horizontal ? 222 : 202,
                height: vertical ? 16 : 6,
            });
            expect(context.wrapper.style.width).toBe(horizontal ? '222px' : '202px');
            expect(context.wrapper.style.height).toBe(vertical ? '16px' : '6px');
            const grown = { ...context.dimensions };
            resizeHorizontalLine(handle, grown, -horizontal * 20, -vertical * 10);
            expect(context.dimensions).toEqual(initial);
            expect(context.preview.style.height).toBe('100%');
        });
    });

    [
        { options: {}, expected: { width: 10, height: 2 } },
        { options: { minWidth: 40, minHeight: 8 }, expected: { width: 40, height: 8 } },
        { options: { minWidth: 0, minHeight: 0 }, expected: { width: 2, height: 2 } },
    ].forEach(({ options, expected }) => {
        it('enforces minimum outer dimensions ' + JSON.stringify(options), () => {
            resizeHorizontalLine(
                { context, horizontal: 1, vertical: 1, options },
                context.originalDimensions,
                -1000,
                -1000
            );
            expect(context.dimensions).toEqual(expected);
            expect(context.preview.style.height).toBe(expected.height + 'px');
        });
    });

    [-1, 1].forEach(horizontal => {
        it('preserves height for a width-only handle ' + horizontal, () => {
            resizeHorizontalLine(
                { context, horizontal, vertical: 0, options: { minHeight: 20 } },
                context.originalDimensions,
                horizontal * 30,
                100
            );
            expect(context.dimensions).toEqual({ width: 232, height: 6 });
            expect(context.preview.style.height).toBe('100%');
            expect(context.preview.style.borderTop).toBe('1px solid black');
        });

        it('supports width-only corner movement followed by thickness-only movement', () => {
            resizeHorizontalLine(
                { context, horizontal: 1, vertical: 1, options: {} },
                context.originalDimensions,
                20,
                0
            );
            expect(context.dimensions).toEqual({ width: 222, height: 6 });
            expect(context.preview.style.borderTop).toBe('1px solid black');
            resizeHorizontalLine(
                { context, horizontal: 0, vertical: 1, options: {} },
                { ...context.dimensions },
                100,
                10
            );
            expect(context.dimensions).toEqual({ width: 222, height: 16 });
            expect(context.preview.style.height).toBe('16px');
        });

        it('does not shrink below the combined horizontal borders and padding', () => {
            context.widthAdjustment = 17;
            resizeHorizontalLine(
                { context, horizontal: 1, vertical: 0, options: {} },
                context.originalDimensions,
                -1000,
                0
            );
            expect(context.dimensions).toEqual({ width: 17, height: 6 });
        });
    });

    it('uses the drag initial dimensions without accumulating repeated move deltas', () => {
        const handle = { context, horizontal: 1, vertical: 1, options: {} };
        const event = {
            clientX: 100,
            clientY: 100,
            pageX: 100,
            pageY: 100,
            target: context.preview,
            shiftKey: false,
            altKey: false,
        };
        const initial = HorizontalLineResizer.onDragStart!(handle, event);
        expect(initial).not.toBe(context.dimensions);
        expect(HorizontalLineResizer.onDragging!(handle, event, initial, 20, 10)).toBeFalse();
        expect(HorizontalLineResizer.onDragging!(handle, event, initial, 30, 12)).toBeFalse();
        expect(context.dimensions).toEqual({ width: 232, height: 18 });
        expect(HorizontalLineResizer.onDragEnd!(handle, event, initial)).toBeTrue();
    });

    [false, true].forEach(useBorderBox => {
        it('normalizes vertical size with border-box=' + useBorderBox, () => {
            context.useBorderBox = useBorderBox;
            context.dimensions.height = 16;
            expect(getHorizontalLineHeightFormat(context)).toEqual({
                height: useBorderBox ? '16px' : '14px',
                paddingTop: '0px',
                paddingBottom: '0px',
                borderTop: '1px solid rgb(0, 0, 0)',
                borderRight: '1px solid rgb(0, 0, 0)',
                borderBottom: '1px solid rgb(0, 0, 0)',
                borderLeft: '1px solid rgb(0, 0, 0)',
            });
        });
    });

    ['red', 'transparent', ''].forEach(backgroundColor => {
        it('preserves background "' + backgroundColor + '" and restores original outline', () => {
            context.preview.style.backgroundColor = backgroundColor;
            context.originalVerticalFormat = {
                ...context.originalVerticalFormat,
                borderLeft: '3px dashed blue',
                borderRight: '4px dotted green',
                backgroundColor,
                paddingTop: '3px',
                paddingBottom: '4px',
            };
            context.dimensions.height = 16;
            updateHorizontalLinePreview(context);
            expect(context.preview.style.height).toBe('16px');
            expect(context.preview.style.paddingTop).toBe('0px');
            expect(context.preview.style.backgroundColor).toBe(backgroundColor);
            context.dimensions.height = 6;
            updateHorizontalLinePreview(context);
            expect(context.preview.style.height).toBe('100%');
            expect(context.preview.style.borderLeft).toBe('3px dashed blue');
            expect(context.preview.style.borderRight).toBe('4px dotted green');
            expect(context.preview.style.paddingTop).toBe('3px');
            expect(context.preview.style.paddingBottom).toBe('4px');
            expect(context.preview.style.backgroundColor).toBe(backgroundColor);
        });
    });

    it('preserves individual colors, resolving currentColor from the captured computed color', () => {
        context.originalBorderColors.borderLeft = 'rgb(12, 34, 56)';
        const format = {
            borderTop: '2px dashed red',
            borderRight: '3px dotted transparent',
            borderBottom: '4px double blue',
            borderLeft: '1px solid currentColor',
        };
        expect(getHorizontalLineHeightFormat(context, format)).toEqual(
            jasmine.objectContaining({
                borderTop: '1px solid red',
                borderRight: '1px solid transparent',
                borderBottom: '1px solid blue',
                borderLeft: '1px solid rgb(12, 34, 56)',
            })
        );
        expect(format.borderTop).toBe('2px dashed red');
    });
});
