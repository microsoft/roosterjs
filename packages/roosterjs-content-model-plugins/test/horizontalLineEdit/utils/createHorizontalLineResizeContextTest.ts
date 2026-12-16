import { createHorizontalLineResizeContext } from '../../../lib/horizontalLineEdit/utils/createHorizontalLineResizeContext';
import type { HorizontalLineResizeContext } from '../../../lib/horizontalLineEdit/types/HorizontalLineResizeContext';

describe('createHorizontalLineResizeContext', () => {
    let line: HTMLHRElement;
    let root: HTMLDivElement;
    let computedStyle: CSSStyleDeclaration;

    beforeEach(() => {
        root = document.createElement('div');
        line = document.createElement('hr');
        line.id = 'originalLine';
        line.style.cssText =
            'width:200px;height:4px;display:table;border:3px dashed red;' +
            'padding:3px 5px;background-color:blue;min-width:100px;max-width:250px';
        root.appendChild(line);
        computedStyle = document.createElement('hr').style;
        computedStyle.cssText =
            'margin:8px 10px 12px 14px;padding:3px 5px;border:3px dashed red;' +
            'border-right-width:4px;box-sizing:content-box';
        spyOn(window, 'getComputedStyle').and.returnValue(computedStyle);
        spyOn(line, 'getBoundingClientRect').and.returnValue(new DOMRect(10, 20, 404, 12));
    });

    function expectIsolatedPreview(context: HorizontalLineResizeContext) {
        expect(context.host.parentNode).toBe(root);
        expect(context.host.firstChild).toBe(line);
        expect(context.host.style.display).toBe('contents');
        expect(context.host.shadowRoot!.firstChild).toBe(context.wrapper);
        expect(context.wrapper.contentEditable).toBe('false');
        expect(context.preview.parentNode).toBe(context.wrapper);
        expect(context.preview.id).toBe('');
        expect(context.preview.style.display).toBe('block');
        expect(context.preview.style.position).toBe('absolute');
        expect(context.preview.style.boxSizing).toBe('border-box');
        expect(context.preview.style.minWidth).toBe('0px');
        expect(context.preview.style.minHeight).toBe('0px');
        expect(context.preview.style.maxWidth).toBe('none');
        expect(context.preview.style.maxHeight).toBe('none');
        expect(context.preview.style.width).toBe('100%');
        expect(context.preview.style.height).toBe('100%');
        expect(context.preview.style.margin).toBe('0px');
        expect(context.preview.style.backgroundColor).toBe('blue');
    }

    it('captures explicit measurements at editor zoom without changing original inline styles', () => {
        const originalStyle = line.style.cssText;
        const context = createHorizontalLineResizeContext(line, 2, {});
        expect(context.dimensions).toEqual({ width: 202, height: 6 });
        expect(context.originalDimensions).toEqual(context.dimensions);
        expect(context.originalDimensions).not.toBe(context.dimensions);
        expect(context.wrapper.style.width).toBe('202px');
        expect(context.wrapper.style.height).toBe('6px');
        expect(context.widthAdjustment).toBe(17);
        expect(context.horizontalBorderWidth).toBe(7);
        expect(context.useBorderBox).toBeFalse();
        expect(context.wrapper.style.margin).toBe('8px 10px 12px 14px');
        expect(context.originalVerticalFormat).toEqual({
            borderTop: '3px dashed red',
            borderRight: '3px dashed red',
            borderBottom: '3px dashed red',
            borderLeft: '3px dashed red',
            backgroundColor: 'blue',
            paddingTop: '3px',
            paddingBottom: '3px',
        });
        expectIsolatedPreview(context);
        expect(line.style.cssText).toBe(originalStyle);
    });

    it('captures computed border colors independently of inline values, including border-box', () => {
        computedStyle.boxSizing = 'border-box';
        computedStyle.borderTopColor = 'rgb(12, 34, 56)';
        computedStyle.borderRightColor = 'rgb(23, 45, 67)';
        computedStyle.borderBottomColor = 'rgb(34, 56, 78)';
        computedStyle.borderLeftColor = 'rgb(45, 67, 89)';
        line.style.borderColor = 'currentColor';
        const context = createHorizontalLineResizeContext(line, 1, { borderColor: 'purple' });
        expect(context.useBorderBox).toBeTrue();
        expect(context.originalBorderColors).toEqual({
            borderTop: 'rgb(12, 34, 56)',
            borderRight: 'rgb(23, 45, 67)',
            borderBottom: 'rgb(34, 56, 78)',
            borderLeft: 'rgb(45, 67, 89)',
        });
        expect(context.wrapper.style.outlineWidth).toBe('1px');
        expect(context.wrapper.style.outlineStyle).toBe('solid');
        expect(context.wrapper.style.outlineColor).toBe('purple');
        expect(context.wrapper.style.outlineOffset).toBe('4px');
        expect(line.style.borderColor).toBe('currentcolor');
    });

    it('does not inline browser defaults on a line without formatting', () => {
        line.removeAttribute('style');
        const context = createHorizontalLineResizeContext(line, 1, {});
        expect(line.style.cssText).toBe('');
        expect(context.preview.style.borderTop).toBe('');
        expect(context.originalVerticalFormat.borderTop).toBe('');
        expect(context.originalBorderColors.borderTop).toBe('red');
    });
});
