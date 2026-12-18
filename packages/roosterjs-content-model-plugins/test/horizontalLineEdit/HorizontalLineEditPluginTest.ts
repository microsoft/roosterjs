import * as createContext from '../../lib/horizontalLineEdit/utils/createHorizontalLineResizeContext';
import { createResizeContext } from './HorizontalLineEditTestHelper';
import { HorizontalLineEditPlugin } from '../../lib/horizontalLineEdit/HorizontalLineEditPlugin';
import { resizeHorizontalLine } from '../../lib/horizontalLineEdit/utils/resizeHorizontalLine';
import {
    createContentModelDocument,
    createDivider,
    createParagraph,
    createText,
} from 'roosterjs-content-model-dom';
import type { HorizontalLineEditOptions } from '../../lib/horizontalLineEdit/HorizontalLineEditOptions';
import type { HorizontalLineResizeContext } from '../../lib/horizontalLineEdit/types/HorizontalLineResizeContext';
import type {
    ContentModelDivider,
    ContentModelDocument,
    DOMEventRecord,
    DOMHelper,
    DOMSelection,
    EditorEnvironment,
    IEditor,
    PluginEvent,
} from 'roosterjs-content-model-types';

describe('HorizontalLineEditPlugin', () => {
    let editor: jasmine.SpyObj<IEditor>;
    let domHelper: jasmine.SpyObj<DOMHelper>;
    let plugin: HorizontalLineEditPlugin;
    let root: HTMLDivElement;
    let line: HTMLHRElement;
    let otherLine: HTMLHRElement;
    let divider: ContentModelDivider;
    let otherDivider: ContentModelDivider;
    let model: ContentModelDocument;
    let context: HorizontalLineResizeContext;
    let events: Record<string, DOMEventRecord>;
    let selection: DOMSelection | null;
    let disposeEvents: jasmine.Spy;
    let createContextSpy: jasmine.Spy;

    beforeEach(() => {
        root = document.createElement('div');
        line = document.createElement('hr');
        otherLine = document.createElement('hr');
        root.appendChild(line);
        root.appendChild(otherLine);
        [line, otherLine].forEach(element =>
            spyOnProperty(element, 'isContentEditable', 'get').and.returnValue(true)
        );
        divider = createDivider('hr', {
            width: '200px',
            height: '4px',
            borderTop: '1px solid black',
        });
        otherDivider = createDivider('hr', { width: '100px', height: '2px' });
        divider.cachedElement = line;
        otherDivider.cachedElement = otherLine;
        const paragraph = createParagraph();
        paragraph.segments.push(createText('Text'));
        model = createContentModelDocument();
        model.blocks.push(divider, paragraph, otherDivider);
        selection = null;
        domHelper = jasmine.createSpyObj<DOMHelper>('domHelper', [
            'isNodeInEditor',
            'calculateZoomScale',
        ]);
        domHelper.isNodeInEditor.and.callFake(node => !!node && root.contains(node));
        domHelper.calculateZoomScale.and.returnValue(1);
        editor = jasmine.createSpyObj<IEditor>('editor', [
            'attachDomEvent',
            'getDOMHelper',
            'getEnvironment',
            'setEditorStyle',
            'setDOMSelection',
            'getDOMSelection',
            'formatContentModel',
            'focus',
            'triggerEvent',
            'isDisposed',
        ]);
        disposeEvents = jasmine.createSpy('disposeEvents');
        editor.attachDomEvent.and.callFake(map => {
            events = map;
            return disposeEvents;
        });
        editor.getDOMHelper.and.returnValue(domHelper);
        editor.getEnvironment.and.returnValue(
            jasmine.createSpyObj<EditorEnvironment>('environment', [], {
                document,
                isMobileOrTablet: false,
                isTouchSupported: false,
            })
        );
        editor.isDisposed.and.returnValue(false);
        editor.setDOMSelection.and.callFake(value => {
            selection = value;
        });
        editor.getDOMSelection.and.callFake(() => selection);
        editor.formatContentModel.and.callFake(formatter => {
            formatter(model, { newEntities: [], deletedEntities: [], newImages: [] });
        });
        createContextSpy = spyOn(createContext, 'createHorizontalLineResizeContext').and.callFake(
            element => {
                context = createResizeContext(element);
                if (element === otherLine) {
                    context.dimensions = { width: 100, height: 2 };
                    context.originalDimensions = { width: 100, height: 2 };
                    context.widthAdjustment = context.horizontalBorderWidth = 0;
                }
                element.parentNode!.replaceChild(context.host, element);
                context.host.appendChild(element);
                return context;
            }
        );
        plugin = new HorizontalLineEditPlugin();
        plugin.initialize(editor);
    });

    afterEach(() => {
        plugin.dispose();
    });

    function selectLine(element: HTMLHRElement = line) {
        const event = new MouseEvent('mousedown', { button: 0, cancelable: true });
        Object.defineProperty(event, 'target', { value: element });
        plugin.onPluginEvent({ eventType: 'mouseDown', rawEvent: event });
        return event;
    }

    function key(name: string, fromHandle = true, shiftKey = false, direction = 'se') {
        const event = new KeyboardEvent('keydown', {
            key: name,
            shiftKey,
            cancelable: true,
        });
        const handle = context.wrapper.querySelector('[data-resize-handle="' + direction + '"]')!;
        spyOn(event, 'composedPath').and.returnValue(fromHandle ? [handle] : [root]);
        const stopPropagation = spyOn(event, 'stopPropagation');
        plugin.onPluginEvent({ eventType: 'keyDown', rawEvent: event });
        return { event, stopPropagation };
    }

    function resize(deltaX = 20, deltaY = 10) {
        resizeHorizontalLine(
            { context, horizontal: 1, vertical: 1, options: {} },
            { ...context.dimensions },
            deltaX,
            deltaY
        );
    }

    function expectCommitted() {
        expect(divider.format).toEqual(
            jasmine.objectContaining({
                width: '220px',
                height: '14px',
                borderTop: '1px solid black',
                borderRight: '1px solid rgb(0, 0, 0)',
                borderBottom: '1px solid rgb(0, 0, 0)',
                borderLeft: '1px solid rgb(0, 0, 0)',
            })
        );
        expect(otherDivider.format).toEqual({ width: '100px', height: '2px' });
        expect(root.querySelector('[data-horizontal-line-edit]')).toBeNull();
    }

    it('selects the editing host, hides the caret, and does not change content on selection', () => {
        const originalFormat = { ...divider.format };
        const event = selectLine();
        expect(event.defaultPrevented).toBeTrue();
        expect(editor.setEditorStyle).toHaveBeenCalledWith(
            'horizontalLineEditCaretColor',
            'caret-color: transparent;'
        );
        expect(context.host.firstChild).toBe(line);
        expect(context.handles.size).toBe(8);
        expect(selection?.type).toBe('range');
        if (selection?.type == 'range') {
            expect(selection.range.cloneContents().querySelector('hr')).not.toBeNull();
        }
        expect(divider.format).toEqual(originalFormat);
        expect(editor.formatContentModel).not.toHaveBeenCalled();
    });

    it('passes the configured zoom and options to the resize UI', () => {
        plugin.dispose();
        const options: HorizontalLineEditOptions = { minWidth: 40, minHeight: 8 };
        plugin = new HorizontalLineEditPlugin(options);
        plugin.initialize(editor);
        domHelper.calculateZoomScale.and.returnValue(2);
        selectLine();
        expect(createContextSpy).toHaveBeenCalledWith(line, 2, options);
    });

    it('keeps the existing context and accumulated dimensions when selecting the same line', () => {
        selectLine();
        const originalContext = context;
        resize();
        selectLine();
        expect(context).toBe(originalContext);
        expect(createContextSpy.calls.count()).toBe(1);
        expect(context.dimensions).toEqual({ width: 222, height: 16 });
        expect(editor.formatContentModel).not.toHaveBeenCalled();
    });

    it('commits pending edits before selecting another line', () => {
        selectLine();
        resize();
        const previousContext = context;
        selectLine(otherLine);
        expect(divider.format.width).toBe('220px');
        expect(divider.format.height).toBe('14px');
        expect(otherDivider.format).toEqual({ width: '100px', height: '2px' });
        expect(context).not.toBe(previousContext);
        expect(context.line).toBe(otherLine);
        expect(context.dimensions).toEqual({ width: 100, height: 2 });
        expect(previousContext.host.parentNode).toBeNull();
        expect(editor.setEditorStyle.calls.mostRecent().args).toEqual([
            'horizontalLineEditCaretColor',
            'caret-color: transparent;',
        ]);
        if (selection?.type == 'range') {
            expect(selection.range.startContainer).toBe(root);
            expect(selection.range.startOffset).toBe(1);
            expect(selection.range.endOffset).toBe(2);
        } else {
            fail('Expected a range selecting the new editing host');
        }
    });

    ['Enter', 'Tab', 'a', 'Backspace', 'Delete', 'ArrowRight'].forEach(name => {
        it('commits before forwarding the editor key ' + name, () => {
            selectLine();
            resize();
            editor.formatContentModel.and.callFake(formatter => {
                expect(editor.triggerEvent).not.toHaveBeenCalled();
                formatter(model, { newEntities: [], deletedEntities: [], newImages: [] });
            });
            key(name, false);
            expectCommitted();
            expect(editor.triggerEvent).toHaveBeenCalledTimes(1);
            expect(editor.triggerEvent).toHaveBeenCalledWith(
                'keyDown',
                jasmine.objectContaining({ eventType: 'keyDown' })
            );
        });
    });

    ['Enter', 'Tab', 'a'].forEach(name => {
        it('commits pending handle edits on ' + name, () => {
            selectLine();
            resize();
            key(name);
            expectCommitted();
            expect(editor.triggerEvent.calls.count()).toBe(name == 'Enter' ? 0 : 1);
        });
    });

    [true, false].forEach(fromHandle => {
        it(
            'cancels without formatting on Escape from ' + (fromHandle ? 'a handle' : 'the editor'),
            () => {
                selectLine();
                resize();
                const { event } = key('Escape', fromHandle);
                expect(event.defaultPrevented).toBeTrue();
                expect(editor.formatContentModel).not.toHaveBeenCalled();
                expect(divider.format.width).toBe('200px');
                expect(divider.format.height).toBe('4px');
                expect(root.firstChild).toBe(line);
            }
        );
    });

    it('consumes resize keys and accumulates keyboard edits across handles', () => {
        selectLine();
        const first = key('ArrowRight', true, true, 'e');
        key('ArrowLeft', true, true, 'w');
        key('ArrowDown', true, true, 's');
        resize(5, 2);
        expect(context.dimensions).toEqual({ width: 227, height: 18 });
        expect(first.event.defaultPrevented).toBeTrue();
        expect(first.stopPropagation).toHaveBeenCalled();
        expect(editor.triggerEvent).not.toHaveBeenCalled();
        expect(editor.formatContentModel).not.toHaveBeenCalled();
        key('Enter');
        expect(divider.format.width).toBe('225px');
        expect(divider.format.height).toBe('16px');
    });

    [
        { direction: 'e', keyName: 'ArrowRight', width: 203, height: 6 },
        { direction: 'w', keyName: 'ArrowLeft', width: 203, height: 6 },
        { direction: 'nw', keyName: 'ArrowUp', width: 202, height: 7 },
        { direction: 'nw', keyName: 'ArrowLeft', width: 203, height: 6 },
        { direction: 'n', keyName: 'ArrowUp', width: 202, height: 7 },
        { direction: 's', keyName: 'ArrowDown', width: 202, height: 7 },
    ].forEach(({ direction, keyName, width, height }) => {
        it('resizes one pixel with ' + keyName + ' on the ' + direction + ' handle', () => {
            plugin.dispose();
            plugin = new HorizontalLineEditPlugin(
                direction == 'e' || direction == 'w' ? { minHeight: 20 } : {}
            );
            plugin.initialize(editor);
            selectLine();
            key(keyName, true, false, direction);
            expect(context.dimensions).toEqual({ width, height });
            expect(editor.formatContentModel).not.toHaveBeenCalled();
        });
    });

    it('does not forward a consumed non-cancelable key', () => {
        selectLine();
        const event = new KeyboardEvent('keydown', { key: 'ArrowRight' });
        spyOn(event, 'composedPath').and.returnValue([context.handles.keys().next().value]);
        plugin.onPluginEvent({ eventType: 'keyDown', rawEvent: event });
        expect(editor.triggerEvent).not.toHaveBeenCalled();
        expect(editor.formatContentModel).not.toHaveBeenCalled();
    });

    [null, document.body].forEach(relatedTarget => {
        it(
            'commits on blur to ' + (relatedTarget ? 'outside content' : 'no related target'),
            () => {
                selectLine();
                resize();
                events.blur.beforeDispatch!(new FocusEvent('blur', { relatedTarget }));
                expectCommitted();
            }
        );
    });

    it('keeps pending edits when focus moves between handles', () => {
        selectLine();
        resize();
        events.blur.beforeDispatch!(
            new FocusEvent('blur', { relatedTarget: context.wrapper.firstChild })
        );
        expect(editor.formatContentModel).not.toHaveBeenCalled();
        expect(context.host.parentNode).toBe(root);
    });

    it('commits when clicking outside the line', () => {
        selectLine();
        resize();
        const event = new MouseEvent('mousedown');
        Object.defineProperty(event, 'target', { value: root });
        plugin.onPluginEvent({ eventType: 'mouseDown', rawEvent: event });
        expectCommitted();
    });

    ['beforeSetContent', 'beforeAddUndoSnapshot', 'contentChanged'].forEach(eventType => {
        it('cleans up without committing on ' + eventType, () => {
            selectLine();
            resize();
            const event: PluginEvent =
                eventType == 'beforeSetContent'
                    ? { eventType, newContent: '' }
                    : eventType == 'beforeAddUndoSnapshot'
                    ? { eventType, additionalState: {} }
                    : { eventType: 'contentChanged', source: 'test' };
            plugin.onPluginEvent(event);
            expect(editor.formatContentModel).not.toHaveBeenCalled();
            expect(root.firstChild).toBe(line);
            expect(editor.setEditorStyle).toHaveBeenCalledWith(
                'horizontalLineEditCaretColor',
                null
            );
        });
    });

    it('commits and releases events before a logical root change, then reattaches', () => {
        selectLine();
        resize();
        plugin.onPluginEvent({ eventType: 'beforeLogicalRootChange', logicalRoot: root });
        expectCommitted();
        expect(disposeEvents).toHaveBeenCalledTimes(1);
        plugin.onPluginEvent({ eventType: 'logicalRootChanged', logicalRoot: root });
        expect(editor.attachDomEvent).toHaveBeenCalledTimes(2);
    });

    it('does not commit an unchanged line', () => {
        selectLine();
        resize(0, 0);
        key('Enter');
        expect(editor.formatContentModel).not.toHaveBeenCalled();
        expect(root.firstChild).toBe(line);
    });

    it('removes wrappers from exported content without closing the editing UI', () => {
        selectLine();
        const clonedRoot = root.cloneNode(true) as HTMLDivElement;
        plugin.onPluginEvent({ eventType: 'extractContentWithDom', clonedRoot });
        expect(clonedRoot.querySelector('[data-horizontal-line-edit]')).toBeNull();
        expect(clonedRoot.querySelectorAll('hr').length).toBe(2);
        expect(context.host.parentNode).toBe(root);
    });

    it('ignores readonly lines, outside nodes, and non-primary clicks', () => {
        domHelper.isNodeInEditor.and.returnValue(false);
        selectLine();
        expect(createContextSpy).not.toHaveBeenCalled();
        domHelper.isNodeInEditor.and.returnValue(true);
        const readonlyLine = document.createElement('hr');
        root.appendChild(readonlyLine);
        selectLine(readonlyLine);
        expect(createContextSpy).not.toHaveBeenCalled();
        const event = new MouseEvent('mousedown', { button: 2 });
        Object.defineProperty(event, 'target', { value: line });
        plugin.onPluginEvent({ eventType: 'mouseDown', rawEvent: event });
        expect(createContextSpy).not.toHaveBeenCalled();
    });

    it('selects on touch pointerup but does not restart an active context', () => {
        const event = new PointerEvent('pointerup', { pointerType: 'touch', button: 0 });
        Object.defineProperty(event, 'target', { value: line });
        events.pointerup.beforeDispatch!(event);
        expect(context.line).toBe(line);
        events.pointerup.beforeDispatch!(event);
        expect(createContextSpy).toHaveBeenCalledTimes(1);
    });

    it('does not attach document-wide click or touch-start listeners when editing', () => {
        const addListener = spyOn(document, 'addEventListener').and.callThrough();
        selectLine();
        expect(
            addListener.calls
                .allArgs()
                .filter(([name]) => name == 'mousedown' || name == 'touchstart')
        ).toEqual([]);
    });

    it('releases drag helpers and stops handling events after disposal', () => {
        selectLine();
        const helpers = context.helpers.map(helper => spyOn(helper, 'dispose').and.callThrough());
        plugin.dispose();
        expect(disposeEvents).toHaveBeenCalledTimes(1);
        helpers.forEach(dispose => expect(dispose).toHaveBeenCalledTimes(1));
        expect(root.firstChild).toBe(line);
        editor.formatContentModel.calls.reset();
        plugin.onPluginEvent({
            eventType: 'keyDown',
            rawEvent: new KeyboardEvent('keydown', { key: 'Enter' }),
        });
        expect(editor.formatContentModel).not.toHaveBeenCalled();
        expect(
            plugin.willHandleEventExclusively({
                eventType: 'keyDown',
                rawEvent: new KeyboardEvent('keydown'),
            })
        ).toBeFalse();
    });

    it('requests exclusive key handling only while editing', () => {
        const event: PluginEvent = {
            eventType: 'keyDown',
            rawEvent: new KeyboardEvent('keydown'),
        };
        expect(plugin.willHandleEventExclusively(event)).toBeFalse();
        selectLine();
        expect(plugin.willHandleEventExclusively(event)).toBeTrue();
        expect(
            plugin.willHandleEventExclusively({
                eventType: 'logicalRootChanged',
                logicalRoot: root,
            })
        ).toBeFalse();
    });
});
