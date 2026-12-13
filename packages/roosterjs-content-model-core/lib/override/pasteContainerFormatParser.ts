import {
    createPasteDisplayFormatParser,
    pasteDisplayFormatParser,
} from './pasteDisplayFormatParser';
import { createPasteTextAlignFormatParser } from './pasteTextAlignFormatParser';
import {
    hasSectionColumns,
    normalizeSectionColumnCount,
    normalizeSectionColumnGap,
} from 'roosterjs-content-model-dom';
import type {
    ContentModelFormatContainerFormat,
    DomToModelOptionForSanitizing,
    FormatParser,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

type Key =
    | 'size'
    | 'float'
    | 'borderBox'
    | 'display'
    | 'padding'
    | 'border'
    | 'htmlAlign'
    | 'textAlign';
const fields: Record<Key, [keyof ContentModelFormatContainerFormat, string][]> = {
    size: [
        ['width', 'width'],
        ['height', 'height'],
        ['minWidth', 'min-width'],
        ['minHeight', 'min-height'],
        ['maxWidth', 'max-width'],
        ['maxHeight', 'max-height'],
    ],
    float: [['float', 'float']],
    borderBox: [['useBorderBox', 'box-sizing']],
    display: [['display', 'display']],
    padding: [
        ['paddingTop', 'padding-top'],
        ['paddingRight', 'padding-right'],
        ['paddingBottom', 'padding-bottom'],
        ['paddingLeft', 'padding-left'],
    ],
    border: [
        ['borderTop', 'border-top'],
        ['borderRight', 'border-right'],
        ['borderBottom', 'border-bottom'],
        ['borderLeft', 'border-left'],
    ],
    htmlAlign: [['htmlAlign', 'align']],
    textAlign: [['textAlign', 'text-align']],
};

/**
 * @internal Authorize layout scalars at their source and actual generated owner.
 */
export function createPasteContainerFormatParser(
    options: DomToModelOptionForSanitizing,
    key: Key,
    parser?: FormatParser<ContentModelFormatContainerFormat> | null
): FormatParser<ContentModelFormatContainerFormat> {
    return (format, element, context, defaultStyle) => {
        const projection = context.containerProjection;
        const isSource = !!projection && projection.sources.indexOf(element) >= 0;
        const isTarget = projection?.target == element;
        const layout =
            isSource ||
            isTarget ||
            (element.tagName == 'DIV' &&
                (element.style.display == 'flow-root' || !!element.style.float));
        if (!layout) {
            (parser === undefined
                ? key == 'display'
                    ? createPasteDisplayFormatParser(options)
                    : key == 'textAlign'
                    ? createPasteTextAlignFormatParser(options)
                    : context.defaultFormatParsers[key]
                : parser)?.(format, element, context, defaultStyle);
            return;
        }
        if (parser === null) {
            fields[key].forEach(([field]) => delete format[field]);
            return;
        }
        const tag = element.tagName.toLowerCase();
        const probe = element.cloneNode(false) as HTMLElement;
        if (!isTarget) {
            probe.setAttribute(
                'style',
                sanitize(
                    element.getAttribute('style') || '',
                    options.attributeSanitizers,
                    'style',
                    tag
                )
            );
            if (key == 'padding' || key == 'border') {
                const shorthand = probe.style.getPropertyValue(key);
                if (
                    shorthand ||
                    (Object.prototype.hasOwnProperty.call(options.styleSanitizers, key) &&
                        options.styleSanitizers[key] === false)
                ) {
                    probe.style.setProperty(
                        key,
                        sanitize(shorthand, options.styleSanitizers, key, tag)
                    );
                }
            }
            fields[key].forEach(([, property]) => {
                if (key == 'htmlAlign') {
                    probe.setAttribute(
                        'align',
                        sanitize(
                            element.getAttribute('align') || '',
                            options.attributeSanitizers,
                            'align',
                            tag
                        )
                    );
                } else {
                    let value = probe.style.getPropertyValue(property);
                    if (property == 'width' || property == 'height') {
                        const attribute = sanitize(
                            element.getAttribute(property) || '',
                            options.attributeSanitizers,
                            property,
                            tag
                        );
                        probe.removeAttribute(property);
                        if (
                            !value &&
                            /^\d+(?:\.\d+)?$/.test(attribute) &&
                            Number.isFinite(Number(attribute)) &&
                            Number(attribute) > 0
                        ) {
                            value = attribute + 'px';
                        }
                    }
                    probe.style.setProperty(property, '');
                    probe.style.setProperty(
                        property,
                        sanitize(value, options.styleSanitizers, property, tag)
                    );
                }
            });
            if (key == 'textAlign') {
                probe.setAttribute(
                    'align',
                    sanitize(
                        element.getAttribute('align') || '',
                        options.attributeSanitizers,
                        'align',
                        tag
                    )
                );
            }
        }
        const selected =
            parser === undefined
                ? key == 'display'
                    ? pasteDisplayFormatParser
                    : context.defaultFormatParsers[key]
                : parser;
        selected?.(format, probe, context, defaultStyle);
    };
}

/**
 * @internal Whole-style policy sees the complete output candidate, not isolated CSS scalars.
 */
export function createContainerFormatAuthorizer(
    document: Document,
    options: DomToModelOptionForSanitizing,
    disableSectionColumns: boolean = false
) {
    const layoutFields = ([] as [keyof ContentModelFormatContainerFormat, string][]).concat(
        fields.size,
        fields.float,
        fields.borderBox,
        fields.display,
        fields.padding,
        fields.border,
        fields.textAlign,
        [
            ['columnCount', 'column-count'],
            ['columnGap', 'column-gap'],
        ]
    );
    return (
        format: ContentModelFormatContainerFormat,
        tagName: string,
        requiresAuthorization = false
    ) => {
        const tag = tagName.toLowerCase();
        if (disableSectionColumns) {
            delete format.columnCount;
            delete format.columnGap;
        }
        if (
            (tag != 'div' && !hasSectionColumns(format) && !requiresAuthorization) ||
            !(
                requiresAuthorization ||
                hasSectionColumns(format) ||
                format.float ||
                format.display == 'flow-root' ||
                format.minWidth == 'min-content' ||
                format.useBorderBox
            )
        ) {
            return;
        }
        const output = document.createElement(tag);
        const present = layoutFields.filter(([field]) => format[field] !== undefined);
        present.forEach(([field, property]) => {
            output.style.setProperty(
                property,
                field == 'useBorderBox'
                    ? format.useBorderBox
                        ? 'border-box'
                        : 'content-box'
                    : String(format[field])
            );
        });
        output.setAttribute(
            'style',
            sanitize(output.style.cssText, options.attributeSanitizers, 'style', tag)
        );
        for (const shorthand of ['padding', 'border', 'columns']) {
            const value = output.style.getPropertyValue(shorthand);
            if (
                value ||
                (Object.prototype.hasOwnProperty.call(options.styleSanitizers, shorthand) &&
                    options.styleSanitizers[shorthand] === false)
            ) {
                output.style.setProperty(
                    shorthand,
                    sanitize(value, options.styleSanitizers, shorthand, tag)
                );
            }
        }
        present.forEach(([field, property]) => {
            const value = sanitize(
                output.style.getPropertyValue(property),
                options.styleSanitizers,
                property,
                tag
            );
            output.style.setProperty(property, '');
            output.style.setProperty(property, value);
            const accepted = output.style.getPropertyValue(property);
            delete format[field];
            if (accepted) {
                const normalized =
                    field == 'columnCount'
                        ? normalizeSectionColumnCount(accepted)
                        : field == 'columnGap'
                        ? normalizeSectionColumnGap(accepted)
                        : field == 'useBorderBox'
                        ? accepted == 'border-box'
                        : accepted;
                if (normalized !== undefined) {
                    Object.assign(format, { [field]: normalized });
                }
            }
        });
    };
}

function sanitize(
    value: string,
    policies: Record<string, ValueSanitizer>,
    key: string,
    tag: string
) {
    const policy = Object.prototype.hasOwnProperty.call(policies, key) ? policies[key] : undefined;
    return !value || policy === false
        ? ''
        : typeof policy == 'function'
        ? policy(value, tag) || ''
        : value;
}
