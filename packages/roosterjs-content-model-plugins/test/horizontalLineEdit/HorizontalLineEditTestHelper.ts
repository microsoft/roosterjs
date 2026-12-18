import type { HorizontalLineResizeContext } from '../../lib/horizontalLineEdit/types/HorizontalLineResizeContext';

export function createResizeContext(
    line: HTMLHRElement = document.createElement('hr')
): HorizontalLineResizeContext {
    const host = document.createElement('span');
    const wrapper = document.createElement('div');
    const preview = document.createElement('hr');
    preview.style.cssText =
        'display:block;width:100%;height:100%;box-sizing:border-box;border:1px solid black';
    wrapper.appendChild(preview);
    host.setAttribute('data-horizontal-line-edit', '');
    host.attachShadow({ mode: 'open' }).appendChild(wrapper);
    return {
        line,
        host,
        wrapper,
        preview,
        dimensions: { width: 202, height: 6 },
        originalDimensions: { width: 202, height: 6 },
        widthAdjustment: 2,
        horizontalBorderWidth: 2,
        originalBorderColors: {
            borderTop: 'rgb(0, 0, 0)',
            borderRight: 'rgb(0, 0, 0)',
            borderBottom: 'rgb(0, 0, 0)',
            borderLeft: 'rgb(0, 0, 0)',
        },
        originalVerticalFormat: {
            borderTop: '1px solid black',
            borderRight: '1px solid black',
            borderBottom: '1px solid black',
            borderLeft: '1px solid black',
            backgroundColor: '',
            paddingTop: '',
            paddingBottom: '',
        },
        useBorderBox: false,
        handles: new Map(),
        helpers: [],
    };
}
