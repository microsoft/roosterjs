import { applyHorizontalLineResize } from '../../../lib/horizontalLineEdit/utils/applyHorizontalLineResize';
import { createResizeContext } from '../HorizontalLineEditTestHelper';
import {
    createContentModelDocument,
    createDivider,
    createFormatContainer,
    createGeneralSegment,
    createParagraph,
    createTable,
    createTableCell,
} from 'roosterjs-content-model-dom';
import type { HorizontalLineResizeContext } from '../../../lib/horizontalLineEdit/types/HorizontalLineResizeContext';
import type {
    ContentModelDivider,
    ContentModelDocument,
    DOMHelper,
    IEditor,
} from 'roosterjs-content-model-types';

describe('applyHorizontalLineResize', () => {
    let editor: jasmine.SpyObj<IEditor>;
    let domHelper: jasmine.SpyObj<DOMHelper>;
    let context: HorizontalLineResizeContext;
    let model: ContentModelDocument;
    let divider: ContentModelDivider;
    let changed: boolean | undefined;

    beforeEach(() => {
        context = createResizeContext();
        divider = createDivider('hr', {
            width: '200px',
            height: '4px',
            borderTop: '1px solid black',
            minWidth: '200px',
            maxWidth: '200px',
            minHeight: '4px',
            maxHeight: '4px',
        });
        divider.cachedElement = context.line;
        divider.isSelected = true;
        model = createContentModelDocument();
        model.blocks.push(divider);
        domHelper = jasmine.createSpyObj<DOMHelper>('domHelper', ['isNodeInEditor']);
        domHelper.isNodeInEditor.and.returnValue(true);
        editor = jasmine.createSpyObj<IEditor>('editor', [
            'formatContentModel',
            'getDOMHelper',
            'isDisposed',
        ]);
        editor.getDOMHelper.and.returnValue(domHelper);
        editor.isDisposed.and.returnValue(false);
        editor.formatContentModel.and.callFake(formatter => {
            changed = formatter(model, { newEntities: [], deletedEntities: [], newImages: [] });
        });
        changed = undefined;
    });

    [undefined, 'block', 'table'].forEach(display => {
        [false, true].forEach(useBorderBox => {
            [
                { name: 'width', width: 30, height: 0 },
                { name: 'height', width: 0, height: 20 },
                { name: 'both dimensions', width: 30, height: 20 },
                { name: 'shrinking width', width: -30, height: 0 },
                { name: 'shrinking height', width: 0, height: -2 },
                { name: 'shrinking both dimensions', width: -30, height: -2 },
            ].forEach(delta => {
                it(`commits ${delta.name}, display=${display}, border-box=${useBorderBox}`, () => {
                    divider.format.display = display;
                    context.useBorderBox = useBorderBox;
                    context.dimensions = { width: 202 + delta.width, height: 6 + delta.height };
                    const unselected = createDivider('hr', { width: '100px', height: '2px' });
                    model.blocks.push(unselected);

                    applyHorizontalLineResize(editor, context);

                    expect(changed).toBeTrue();
                    expect(divider.format).toEqual(
                        jasmine.objectContaining({
                            display: display ?? 'block',
                            useBorderBox,
                            width: (useBorderBox ? 202 : 200) + delta.width + 'px',
                            height: delta.height
                                ? 6 + delta.height - (useBorderBox ? 0 : 2) + 'px'
                                : '4px',
                            minWidth: '0',
                            maxWidth: 'none',
                            minHeight: delta.height ? '0' : '4px',
                            maxHeight: delta.height ? 'none' : '4px',
                            borderTop: '1px solid black',
                        })
                    );
                    expect(divider.isSelected).toBeTrue();
                    expect(divider.cachedElement).toBeUndefined();
                    expect(unselected).toEqual(
                        createDivider('hr', { width: '100px', height: '2px' })
                    );
                    expect(editor.formatContentModel.calls.mostRecent().args.length).toBe(2);
                    expect(editor.formatContentModel.calls.mostRecent().args[1]?.apiName).toBe(
                        'HorizontalLineEdit'
                    );
                });
            });
        });
    });

    it('adjusts content width for new borders and preserves horizontal padding', () => {
        divider.format.paddingLeft = '5px';
        divider.format.paddingRight = '5px';
        divider.format.paddingTop = '3px';
        divider.format.paddingBottom = '3px';
        context.widthAdjustment = 17;
        context.horizontalBorderWidth = 7;
        context.dimensions = { width: 237, height: 22 };
        applyHorizontalLineResize(editor, context);
        expect(divider.format).toEqual(
            jasmine.objectContaining({
                width: '225px',
                height: '20px',
                paddingLeft: '5px',
                paddingRight: '5px',
                paddingTop: '0px',
                paddingBottom: '0px',
            })
        );
    });

    it('preserves the full height format, custom outline and background on a width-only edit', () => {
        Object.assign(divider.format, {
            borderTop: '3px dashed red',
            borderRight: '4px dotted green',
            borderBottom: '2px double blue',
            borderLeft: '5px solid transparent',
            backgroundColor: 'red',
            paddingTop: '6px',
            paddingBottom: '7px',
        });
        const originalFormat = { ...divider.format };
        context.dimensions.width += 20;
        applyHorizontalLineResize(editor, context);
        expect(divider.format).toEqual({
            ...originalFormat,
            display: 'block',
            useBorderBox: false,
            width: '220px',
            minWidth: '0',
            maxWidth: 'none',
        });
    });

    ['red', 'transparent', ''].forEach(backgroundColor => {
        it('preserves background "' + backgroundColor + '" and side colors on commit', () => {
            Object.assign(divider.format, {
                backgroundColor,
                borderTop: '3px dashed red',
                borderRight: '3px dotted green',
                borderBottom: '4px double blue',
                borderLeft: '2px solid transparent',
            });
            context.dimensions.height = 16;
            applyHorizontalLineResize(editor, context);
            expect(divider.format).toEqual(
                jasmine.objectContaining({
                    backgroundColor,
                    height: '14px',
                    borderTop: '1px solid red',
                    borderRight: '1px solid green',
                    borderBottom: '1px solid blue',
                    borderLeft: '1px solid transparent',
                })
            );
        });
    });

    ['unchanged', 'disposed', 'outside', 'missing'].forEach(reason => {
        it('does not commit when the line is ' + reason, () => {
            if (reason != 'unchanged') {
                context.dimensions.width += 20;
            }
            if (reason == 'disposed') {
                editor.isDisposed.and.returnValue(true);
            } else if (reason == 'outside') {
                domHelper.isNodeInEditor.and.returnValue(false);
            } else if (reason == 'missing') {
                model.blocks = [];
            }
            const originalFormat = { ...divider.format };
            applyHorizontalLineResize(editor, context);
            expect(divider.format).toEqual(originalFormat);
            if (reason == 'missing') {
                expect(changed).toBeFalse();
            } else {
                expect(editor.formatContentModel).not.toHaveBeenCalled();
            }
        });
    });

    it('finds a cached divider in nested containers, tables and general segments', () => {
        const container = createFormatContainer('blockquote');
        const table = createTable(1);
        const cell = createTableCell();
        const paragraph = createParagraph();
        const segment = createGeneralSegment(document.createElement('span'));
        segment.blocks.push(divider);
        paragraph.segments.push(segment);
        cell.blocks.push(paragraph);
        table.rows[0].cells.push(cell);
        container.blocks.push(table);
        model.blocks = [container];
        container.cachedElement = document.createElement('blockquote');
        table.cachedElement = document.createElement('table');
        paragraph.cachedElement = document.createElement('p');
        context.dimensions = { width: 250, height: 14 };
        applyHorizontalLineResize(editor, context);
        expect(changed).toBeTrue();
        expect(divider.format.width).toBe('248px');
        expect(divider.format.height).toBe('12px');
        expect(container.cachedElement).toBeUndefined();
        expect(table.cachedElement).toBeUndefined();
        expect(paragraph.cachedElement).toBeUndefined();
        expect(divider.cachedElement).toBeUndefined();
    });

    it('returns the newly rendered next line after a commit replaces its node', () => {
        const nextLine = document.createElement('hr');
        const nextDivider = createDivider('hr');
        nextDivider.cachedElement = nextLine;
        model.blocks.push(nextDivider);
        const replacement = document.createElement('hr');
        editor.formatContentModel.and.callFake((formatter, options) => {
            changed = formatter(model, { newEntities: [], deletedEntities: [], newImages: [] });
            options!.onNodeCreated!(nextDivider, document.createTextNode('not a line'));
            options!.onNodeCreated!(nextDivider, replacement);
        });
        context.dimensions.width += 20;
        expect(applyHorizontalLineResize(editor, context, nextLine)).toBe(replacement);
        expect(changed).toBeTrue();
        expect(nextDivider.format).toEqual({});
    });
});
