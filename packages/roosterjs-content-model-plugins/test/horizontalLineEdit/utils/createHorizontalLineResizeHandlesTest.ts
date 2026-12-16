import { createHorizontalLineResizeHandles } from '../../../lib/horizontalLineEdit/utils/createHorizontalLineResizeHandles';
import { createResizeContext } from '../HorizontalLineEditTestHelper';
import type { HorizontalLineResizeContext } from '../../../lib/horizontalLineEdit/types/HorizontalLineResizeContext';
import type { EditorEnvironment, IEditor } from 'roosterjs-content-model-types';

describe('createHorizontalLineResizeHandles', () => {
    let context: HorizontalLineResizeContext;
    let editor: jasmine.SpyObj<IEditor>;

    beforeEach(() => {
        context = createResizeContext();
        editor = jasmine.createSpyObj<IEditor>('editor', ['getEnvironment']);
        editor.getEnvironment.and.returnValue(
            jasmine.createSpyObj<EditorEnvironment>('environment', [], {
                document,
                isMobileOrTablet: false,
                isTouchSupported: true,
            })
        );
    });

    afterEach(() => {
        context.helpers.forEach(helper => helper.dispose());
    });

    [
        { width: 10, height: 1 },
        { width: 10, height: 6 },
        { width: 200, height: 1 },
        { width: 200, height: 6 },
    ].forEach(dimensions => {
        it(
            'positions eight accessible handles outside the outline at ' +
                JSON.stringify(dimensions),
            () => {
                context.dimensions = dimensions;
                createHorizontalLineResizeHandles(
                    context,
                    editor,
                    { borderColor: 'red', resizeHandleLabel: 'Resize line' },
                    1
                );
                expect(context.handles.size).toBe(8);
                expect(context.helpers.length).toBe(8);
                const directions: Record<string, number[]> = {
                    nw: [-1, -1],
                    n: [0, -1],
                    ne: [1, -1],
                    e: [1, 0],
                    se: [1, 1],
                    s: [0, 1],
                    sw: [-1, 1],
                    w: [-1, 0],
                };
                Object.keys(directions).forEach(direction => {
                    const handle = getHandle(direction);
                    const [horizontal, vertical] = directions[direction];
                    expect(handle.tabIndex).toBe(0);
                    expect(handle.getAttribute('role')).toBe('button');
                    expect(handle.getAttribute('aria-label')).toBe('Resize line');
                    expect(handle.style.width).toBe('6px');
                    expect(handle.style.height).toBe('6px');
                    expect(handle.style.boxSizing).toBe('border-box');
                    expect(handle.style.borderColor).toBe('red');
                    expect(handle.style.cursor).toBe(direction + '-resize');
                    expect(handle.style.left).toBe(
                        horizontal < 0 ? '-4px' : horizontal > 0 ? 'calc(100% + 4px)' : '50%'
                    );
                    expect(vertical < 0 ? handle.style.bottom : handle.style.top).toBe(
                        vertical == 0 ? '50%' : 'calc(100% + 4px)'
                    );
                    expect(handle.style.transform).toBe(
                        vertical == 0 ? 'translate(-50%, -50%)' : 'translateX(-50%)'
                    );
                    expect(context.handles.get(handle)).toEqual({
                        context,
                        horizontal,
                        vertical,
                        options: { borderColor: 'red', resizeHandleLabel: 'Resize line' },
                    });
                });
            }
        );
    });

    function getHandle(direction = 'se') {
        return context.wrapper.querySelector<HTMLElement>(
            '[data-resize-handle="' + direction + '"]'
        )!;
    }

    function mouseDrag(deltaX: number, deltaY: number) {
        getHandle().dispatchEvent(
            new MouseEvent('mousedown', {
                bubbles: true,
                clientX: 100,
                clientY: 100,
            })
        );
        document.dispatchEvent(
            new MouseEvent('mousemove', {
                clientX: 100 + deltaX,
                clientY: 100 + deltaY,
            })
        );
        document.dispatchEvent(
            new MouseEvent('mouseup', {
                clientX: 100 + deltaX,
                clientY: 100 + deltaY,
            })
        );
    }

    it('wires real mouse events with zoom scaling and accumulates separate drags', () => {
        createHorizontalLineResizeHandles(context, editor, {}, 2);
        mouseDrag(40, 20);
        expect(context.dimensions).toEqual({ width: 222, height: 16 });
        mouseDrag(20, 10);
        expect(context.dimensions).toEqual({ width: 232, height: 21 });
        expect(context.wrapper.style.width).toBe('232px');
        expect(context.preview.style.height).toBe('21px');
        expect(context.host.parentNode).toBeNull();
    });

    it('wires touch events without relying on layout or physical hit testing', () => {
        createHorizontalLineResizeHandles(context, editor, {}, 1);
        const handle = getHandle();
        spyOn(document, 'elementFromPoint').and.returnValue(handle);
        function dispatch(type: string, target: EventTarget, x: number, y: number) {
            const touch = {
                identifier: 1,
                target: handle,
                clientX: x,
                clientY: y,
                pageX: x,
                pageY: y,
            };
            const event = new Event(type, { bubbles: true, cancelable: true });
            Object.defineProperties(event, {
                view: { value: window },
                targetTouches: { value: type == 'touchend' ? [] : [touch] },
                changedTouches: { value: [touch] },
            });
            target.dispatchEvent(event);
        }
        dispatch('touchstart', handle, 100, 100);
        dispatch('touchmove', document, 120, 110);
        dispatch('touchend', document, 120, 110);
        expect(context.dimensions).toEqual({ width: 222, height: 16 });
        expect(handle.style.touchAction).toBe('none');
    });

    it('stops an active drag and removes handle listeners when disposed', () => {
        createHorizontalLineResizeHandles(context, editor, {}, 1);
        getHandle().dispatchEvent(new MouseEvent('mousedown', { clientX: 100, clientY: 100 }));
        context.helpers.forEach(helper => helper.dispose());
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 140, clientY: 120 }));
        expect(context.dimensions).toEqual(context.originalDimensions);
        mouseDrag(20, 10);
        expect(context.dimensions).toEqual(context.originalDimensions);
        expect(getHandle().style.touchAction).toBe('');
    });
});
