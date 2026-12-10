'use strict';

// Functions in this file run inside the demo page (page.evaluate or addInitScript), so each one
// must be self-contained.

/**
 * Installed before the demo's own scripts run. It only observes: paste events, plus the editor's
 * beforePaste and contentChanged plugin events through the DevTools hook
 * (RoosterJsDevToolsHook), which reports each plugin event after every plugin has handled it.
 */
function installObservers() {
    const record = { pasteEvents: [], beforePaste: [], contentChanged: [] };
    const namesOf = map => {
        const names = {};
        Object.keys(map || {}).forEach(key => {
            const value = map[key];
            names[key] = Array.isArray(value)
                ? value.map(item => (item && item.name) || '(anonymous)')
                : (value && value.name) || '(anonymous)';
        });
        return names;
    };

    window.__rooster = record;
    document.addEventListener(
        'paste',
        event => {
            const data = event.clipboardData;
            record.pasteEvents.push({
                isTrusted: event.isTrusted,
                types: data ? Array.from(data.types) : [],
                html: data ? data.getData('text/html') : '',
                text: data ? data.getData('text/plain') : '',
            });
        },
        true
    );

    window.__ROOSTERJS_DEVTOOLS_HOOK__ = {
        onPluginEvent: (editor, event) => {
            if (event.eventType == 'beforePaste') {
                const option = event.domToModelOption || {};
                // A <meta http-equiv> has no name, so it shows up under an empty key; skip it.
                const htmlAttributes = {};
                Object.keys(event.htmlAttributes || {}).forEach(key => {
                    if (key) {
                        htmlAttributes[key] = event.htmlAttributes[key];
                    }
                });
                record.beforePaste.push({
                    pasteType: event.pasteType,
                    pasteNativeEvent: !!(
                        event.clipboardData && event.clipboardData.pasteNativeEvent
                    ),
                    clipboardTypes: (event.clipboardData && event.clipboardData.types) || [],
                    htmlAttributes,
                    processorOverride: namesOf(option.processorOverride),
                    additionalFormatParsers: namesOf(option.additionalFormatParsers),
                    additionalAllowedTags: (option.additionalAllowedTags || []).slice(),
                });
            } else if (event.eventType == 'contentChanged') {
                record.contentChanged.push({ source: event.source || null });
            }
        },
    };
}

async function writeClipboard({ html, text, imageDataUri, customTypes }) {
    const items = {};

    if (html) {
        items['text/html'] = new Blob([html], { type: 'text/html' });
    }
    items['text/plain'] = new Blob([text || ''], { type: 'text/plain' });

    if (imageDataUri) {
        let blob = await (await fetch(imageDataUri)).blob();

        // The async clipboard API only takes PNG images.
        if (blob.type != 'image/png') {
            const image = new Image();
            image.src = imageDataUri;
            await image.decode();
            const canvas = document.createElement('canvas');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            canvas.getContext('2d').drawImage(image, 0, 0);
            blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        }
        items['image/png'] = blob;
    }

    if (customTypes && customTypes.length) {
        const withCustom = Object.assign({}, items);
        customTypes.forEach(({ type, value }) => {
            withCustom[type] = new Blob([value], { type: type.slice(4) });
        });

        try {
            await navigator.clipboard.write([new ClipboardItem(withCustom)]);
            return { customTypesWritten: true };
        } catch (error) {
            await navigator.clipboard.write([new ClipboardItem(items)]);
            return { customTypesWritten: false, error: String(error && error.message) };
        }
    }

    await navigator.clipboard.write([new ClipboardItem(items)]);
    return { customTypesWritten: null };
}

function dispatchSyntheticPaste({ selector, html, text }) {
    const data = new DataTransfer();

    if (html) {
        data.setData('text/html', html);
    }
    data.setData('text/plain', text || '');
    document
        .querySelector(selector)
        .dispatchEvent(
            new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
        );
}

/**
 * A cheap fingerprint of the editor, to tell when it stops changing.
 */
function editorFingerprint(selector) {
    const root = document.querySelector(selector);

    if (!root) {
        return 'missing';
    }

    const html = root.innerHTML;
    let hash = 5381;

    for (let i = 0; i < html.length; i++) {
        hash = ((hash << 5) + hash + html.charCodeAt(i)) | 0;
    }

    const pendingImages = Array.from(root.querySelectorAll('img')).filter(image => !image.complete)
        .length;

    return `${html.length}:${hash}:${pendingImages}`;
}

/**
 * Read what the editor shows now: its HTML, text, Content Model, and (optionally) the computed
 * styles of every element in it, keyed by a tag path like div[0]/table[0]/tbody[0]/tr[0]/td[1].
 */
function readEditorState({ selector, styleProps }) {
    const root = document.querySelector(selector);
    const editors = window.__ROOSTERJS_DEVTOOLS_EDITORS__;
    const editor = (editors || []).find(
        item => !item.isDisposed() && item.getDOMHelper().isNodeInEditor(root)
    );
    const state = {
        hasHook: !!editors,
        html: root ? root.innerHTML : null,
        text: root ? root.innerText : null,
        model: editor
            ? JSON.parse(JSON.stringify(editor.getContentModelCopy('disconnected')))
            : null,
        styles: null,
    };

    if (root && styleProps) {
        const sizeTags = ['IMG', 'TABLE', 'TD', 'TH'];
        const ownText = element =>
            Array.from(element.childNodes)
                .filter(node => node.nodeType == Node.TEXT_NODE)
                .map(node => node.textContent)
                .join('')
                .replace(/\s+/g, ' ')
                .trim()
                .slice(0, 40);
        const walk = (element, prefix) => {
            const counts = {};

            Array.from(element.children).forEach(child => {
                const tag = child.tagName.toLowerCase();
                const index = (counts[tag] = (counts[tag] || 0) + 1) - 1;
                const key = `${prefix}${tag}[${index}]`;
                const computed = getComputedStyle(child);
                const style = {};

                styleProps.forEach(property => {
                    const isSize = property == 'width' || property == 'height';
                    if (!isSize || sizeTags.includes(child.tagName)) {
                        style[property] = computed.getPropertyValue(property);
                    }
                });
                // A list item's bullet or number is its ::marker, styled apart from its text.
                if (child.tagName == 'LI') {
                    const marker = getComputedStyle(child, '::marker');
                    ['color', 'font-family', 'font-size', 'font-weight', 'font-style'].forEach(
                        property =>
                            (style[`::marker ${property}`] = marker.getPropertyValue(property))
                    );
                }
                state.styles.push({
                    key,
                    tag,
                    text:
                        ownText(child) ||
                        child.textContent.replace(/\s+/g, ' ').trim().slice(0, 40),
                    style,
                });
                walk(child, key + '/');
            });
        };

        state.styles = [];
        walk(root, '');
    }

    return state;
}

/**
 * Gather what the DOM-based checks need: computed styles, text, element counts, list items,
 * table cells, and image facts. Matching is done in Node.
 */
function probeChecks({ selector, checks }) {
    const root = document.querySelector(selector);
    const normalize = text =>
        (text || '')
            .replace(/\u00a0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    const rectOf = element => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    };
    const find = check =>
        Array.from(root.querySelectorAll(check.selector || '*')).filter(
            element =>
                (check.text === undefined || normalize(element.textContent) == check.text) &&
                (check.textContains === undefined ||
                    normalize(element.textContent).includes(check.textContains))
        );

    return checks.map(check => {
        switch (check.kind) {
            case 'css': {
                const element = find(check)[check.nth || 0];
                if (!element) {
                    return { found: false };
                }
                const computed = getComputedStyle(element, check.pseudo || null);
                const style = {};
                Object.keys(check.expect).forEach(key => (style[key] = computed[key]));
                return { found: true, style, rect: rectOf(element) };
            }
            case 'layout': {
                const element = find(check)[check.nth || 0];
                if (!element) {
                    return { found: false };
                }
                // Measure against the editor's content box, so gaps don't include its padding.
                const box = root.getBoundingClientRect();
                const editorStyle = getComputedStyle(root);
                const contentLeft =
                    box.left +
                    parseFloat(editorStyle.borderLeftWidth) +
                    parseFloat(editorStyle.paddingLeft);
                const contentRight =
                    box.right -
                    parseFloat(editorStyle.borderRightWidth) -
                    parseFloat(editorStyle.paddingRight);
                const contentTop =
                    box.top +
                    parseFloat(editorStyle.borderTopWidth) +
                    parseFloat(editorStyle.paddingTop);
                const rect = element.getBoundingClientRect();
                const round = value => Math.round(value * 10) / 10;
                return {
                    found: true,
                    leftGap: round(rect.left - contentLeft),
                    rightGap: round(contentRight - rect.right),
                    topGap: round(rect.top - contentTop),
                    width: round(rect.width),
                    height: round(rect.height),
                    rect: rectOf(element),
                };
            }
            case 'text': {
                const element = check.selector ? find(check)[check.nth || 0] : root;
                return element
                    ? { found: true, text: normalize(element.innerText), rect: rectOf(element) }
                    : { found: false };
            }
            case 'dom': {
                const matches = find(check);
                const element = matches[check.nth || 0];
                const attributes = {};
                if (element) {
                    Array.from(element.attributes).forEach(
                        attribute => (attributes[attribute.name] = attribute.value)
                    );
                }
                return {
                    found: !!element,
                    count: matches.length,
                    tagName: element ? element.tagName : null,
                    attributes,
                    rect: element ? rectOf(element) : null,
                };
            }
            case 'list': {
                const scope = check.selector ? find(check)[check.nth || 0] : root;
                if (!scope) {
                    return { found: false };
                }
                const items = Array.from(scope.querySelectorAll('li')).map(item => {
                    let level = 0;
                    for (
                        let node = item.parentElement;
                        node && node != root;
                        node = node.parentElement
                    ) {
                        if (node.tagName == 'OL' || node.tagName == 'UL') {
                            level++;
                        }
                    }
                    const clone = item.cloneNode(true);
                    clone.querySelectorAll('ol,ul').forEach(list => list.remove());
                    // The element holding the item's own text, to compare its marker with.
                    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
                    let textElement = null;
                    while (!textElement && walker.nextNode()) {
                        const node = walker.currentNode;
                        let inNestedList = false;
                        for (let el = node.parentElement; el && el != item; el = el.parentElement) {
                            inNestedList = inNestedList || el.tagName == 'OL' || el.tagName == 'UL';
                        }
                        if (node.textContent.trim() && !inNestedList) {
                            textElement = node.parentElement;
                        }
                    }
                    const fontOf = style => ({
                        color: style.color,
                        fontFamily: style.fontFamily,
                        fontSize: style.fontSize,
                        fontWeight: style.fontWeight,
                        fontStyle: style.fontStyle,
                    });
                    return {
                        level,
                        listType: item.parentElement ? item.parentElement.tagName : null,
                        text: normalize(clone.textContent),
                        marginLeft: getComputedStyle(item).marginLeft,
                        marker: fontOf(getComputedStyle(item, '::marker')),
                        textStyle: textElement ? fontOf(getComputedStyle(textElement)) : null,
                    };
                });
                return { found: true, items, rect: rectOf(scope) };
            }
            case 'table': {
                const table = Array.from(root.querySelectorAll('table'))[check.nth || 0];
                if (!table) {
                    return { found: false };
                }
                const rows = Array.from(table.rows).map(row =>
                    Array.from(row.cells).map(cell => ({
                        text: normalize(cell.textContent),
                        colSpan: cell.colSpan,
                        rowSpan: cell.rowSpan,
                    }))
                );
                return {
                    found: true,
                    rows: rows.length,
                    columns: Math.max(
                        0,
                        ...rows.map(cells => cells.reduce((sum, cell) => sum + cell.colSpan, 0))
                    ),
                    cells: rows.map(cells => cells.map(cell => cell.text)),
                    rect: rectOf(table),
                };
            }
            case 'image': {
                const images = Array.from(root.querySelectorAll(check.selector || 'img'));
                const image = images[check.nth || 0];
                if (!image) {
                    return { found: false, count: 0 };
                }
                const computed = getComputedStyle(image);
                const attributes = {};
                Array.from(image.attributes).forEach(
                    attribute => (attributes[attribute.name] = attribute.value)
                );
                return {
                    found: true,
                    count: images.length,
                    src: image.getAttribute('src') || '',
                    alt: image.getAttribute('alt'),
                    loaded: image.complete && image.naturalWidth > 0,
                    naturalWidth: image.naturalWidth,
                    naturalHeight: image.naturalHeight,
                    width: computed.width,
                    height: computed.height,
                    attributes,
                    rect: rectOf(image),
                };
            }
            default:
                return { found: true };
        }
    });
}

/**
 * Draw outlines around checked elements and a caption, after measuring, for the screenshot.
 */
function annotate({ boxes, passed, lines }) {
    const colorOf = isPassing => (isPassing ? '#1a7f37' : '#cf222e');
    const caption = document.createElement('div');

    boxes.forEach(({ rect, passed: isPassing }) => {
        const box = document.createElement('div');
        Object.assign(box.style, {
            position: 'fixed',
            left: `${rect.left - 3}px`,
            top: `${rect.top - 3}px`,
            width: `${rect.width + 6}px`,
            height: `${rect.height + 6}px`,
            outline: `2px solid ${colorOf(isPassing)}`,
            pointerEvents: 'none',
            zIndex: '2147483647',
        });
        box.className = 'rooster-annotation';
        document.body.append(box);
    });

    caption.textContent = lines.join('\n');
    caption.className = 'rooster-annotation';
    Object.assign(caption.style, {
        position: 'fixed',
        right: '24px',
        bottom: '24px',
        maxWidth: '680px',
        whiteSpace: 'pre-wrap',
        font: '15px/1.5 "Segoe UI", sans-serif',
        color: '#1f2328',
        background: passed ? '#dafbe1' : '#ffebe9',
        border: `2px solid ${colorOf(passed)}`,
        borderRadius: '6px',
        padding: '10px 14px',
        pointerEvents: 'none',
        zIndex: '2147483647',
    });
    document.body.append(caption);
}

function removeAnnotations() {
    document.querySelectorAll('.rooster-annotation').forEach(element => element.remove());
}

module.exports = {
    installObservers,
    writeClipboard,
    dispatchSyntheticPaste,
    editorFingerprint,
    readEditorState,
    probeChecks,
    annotate,
    removeAnnotations,
};
