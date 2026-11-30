import { createImageCropper } from '../Cropper/createImageCropper';
import { createImageResizer } from '../Resizer/createImageResizer';
import { createImageRotator } from '../Rotator/createImageRotator';
import { ImageEditElementClass } from '../types/ImageEditElementClass';
import { wrap } from 'roosterjs-content-model-dom';

import type {
    IEditor,
    ImageEditOperation,
    ImageMetadataFormat,
} from 'roosterjs-content-model-types';
import type { ImageEditOptions } from '../types/ImageEditOptions';
import type { ImageHtmlOptions } from '../types/ImageHtmlOptions';

/**
 * @internal
 */
export interface WrapperElements {
    wrapper: HTMLSpanElement;
    shadowSpan: HTMLElement;
    imageClone: HTMLImageElement;
    resizers: HTMLDivElement[];
    rotators: HTMLDivElement[];
    croppers: HTMLDivElement[];
}

/**
 * @internal
 */
export function createImageWrapper(
    editor: IEditor,
    image: HTMLImageElement,
    options: ImageEditOptions,
    editInfo: ImageMetadataFormat,
    htmlOptions: ImageHtmlOptions,
    operation: ImageEditOperation[]
): WrapperElements {
    const imageClone = cloneImage(image, editInfo, options.resolveImageSource);
    const doc = editor.getDocument();

    let rotators: HTMLDivElement[] = [];
    if (!options.disableRotate && operation.indexOf('rotate') > -1) {
        rotators = createImageRotator(doc, htmlOptions);
    }
    let resizers: HTMLDivElement[] = [];
    if (operation.indexOf('resize') > -1) {
        resizers = createImageResizer(doc, !!options.disableSideResize);
    }

    let croppers: HTMLDivElement[] = [];
    if (operation.indexOf('crop') > -1) {
        croppers = createImageCropper(doc);
    }

    const wrapper = createWrapper(
        editor,
        imageClone,
        options,
        editInfo,
        resizers,
        rotators,
        croppers
    );
    // Capture the image footprint before attaching the shadow root, since the light-DOM image
    // stops being rendered once the shadow root takes over.
    const imageWidth = image.offsetWidth;
    const imageHeight = image.offsetHeight;
    const imageSpan = wrap(doc, image, 'span');
    const shadowSpan = createShadowSpan(wrapper, imageSpan, imageWidth, imageHeight);
    applyTextWrapStyles(image, shadowSpan);
    return { wrapper, shadowSpan, imageClone, resizers, rotators, croppers };
}

const createShadowSpan = (
    wrapper: HTMLElement,
    imageSpan: HTMLSpanElement,
    imageWidth: number,
    imageHeight: number
) => {
    const shadowRoot = imageSpan.attachShadow({
        mode: 'open',
    });

    if (imageWidth > 0 && imageHeight > 0) {
        imageSpan.style.display = 'inline-block';
        imageSpan.style.verticalAlign = 'bottom';
        imageSpan.style.overflow = 'visible';
    }

    shadowRoot.appendChild(wrapper);
    return imageSpan;
};

/**
 * The image is not rendered while it is hosted by the shadow root, so its text wrap styles
 * (display and float) need to be applied to the shadow host to keep text in the same position.
 * For block images, use "flow-root" instead of "block": it has the same block level layout,
 * but it is not treated as a block element when converting DOM to Content Model, so the
 * paragraph containing the image will not be split while editing.
 */
const applyTextWrapStyles = (image: HTMLImageElement, shadowSpan: HTMLElement) => {
    const { display, float } = image.style;

    if (display == 'block') {
        shadowSpan.style.display = 'flow-root';
        // text-align does not affect the position of a block image, so keep the wrapper at the start
        shadowSpan.style.textAlign = 'start';
        shadowSpan.style.textIndent = '0';
    }

    if (float && float != 'none') {
        shadowSpan.style.float = float;
    }
};

const createWrapper = (
    editor: IEditor,
    image: HTMLImageElement,
    options: ImageEditOptions,
    editInfo: ImageMetadataFormat,
    resizers?: HTMLDivElement[],
    rotators?: HTMLDivElement[],
    cropper?: HTMLDivElement[]
) => {
    const doc = editor.getDocument();
    const wrapper = doc.createElement('span');
    const imageBox = doc.createElement('div');

    imageBox.setAttribute(
        `style`,
        `position:relative;width:100%;height:100%;overflow:hidden;transform:scale(1);`
    );
    imageBox.appendChild(image);
    wrapper.setAttribute(
        'style',
        `font-size: 24px; margin: 0px; transform: rotate(${editInfo.angleRad ?? 0}rad);`
    );
    wrapper.style.display = editor.getEnvironment().isSafari
        ? '-webkit-inline-flex'
        : 'inline-flex';

    const border = createBorder(editor, options.borderColor);
    wrapper.appendChild(imageBox);
    wrapper.appendChild(border);
    wrapper.style.userSelect = 'none';

    if (resizers && resizers?.length > 0) {
        resizers.forEach(resizer => {
            wrapper.appendChild(resizer);
        });
    }
    if (rotators && rotators.length > 0) {
        rotators.forEach(r => {
            wrapper.appendChild(r);
        });
    }
    if (cropper && cropper.length > 0) {
        cropper.forEach(c => {
            wrapper.appendChild(c);
        });
    }

    return wrapper;
};

const createBorder = (editor: IEditor, borderColor?: string) => {
    const doc = editor.getDocument();
    const resizeBorder = doc.createElement('div');
    resizeBorder.className = ImageEditElementClass.ImageBorder;
    resizeBorder.setAttribute(
        `style`,
        `position:absolute;left:0;right:0;top:0;bottom:0;border:solid 2px ${borderColor};pointer-events:none;`
    );
    return resizeBorder;
};

const cloneImage = (
    image: HTMLImageElement,
    editInfo: ImageMetadataFormat,
    resolveImageSource?: (src: string) => string | undefined
) => {
    const imageClone = image.cloneNode(true) as HTMLImageElement;
    imageClone.style.removeProperty('transform');
    if (editInfo.src) {
        imageClone.src = resolveImageSource?.(editInfo.src) ?? editInfo.src;
        imageClone.removeAttribute('id');
        imageClone.style.removeProperty('max-width');
        imageClone.style.removeProperty('max-height');
        imageClone.style.width = editInfo.widthPx + 'px';
        imageClone.style.height = editInfo.heightPx + 'px';
    }
    return imageClone;
};
