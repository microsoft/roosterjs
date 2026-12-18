'use strict';

// Functions in this file run inside the demo page (page.evaluate or addInitScript), so each one
// must be self-contained.

/**
 * Installed before the demo's own scripts run. It only observes: paste events, drop events, the
 * mouse button's last press, the tabs and windows the page's script opens with window.open (which
 * still opens them), plus the editor's beforePaste, beforeAddUndoSnapshot, and contentChanged
 * plugin events through the DevTools hook (RoosterJsDevToolsHook), which reports each plugin event
 * after every plugin has handled it. To tell the undo steps the editor makes on its own (see
 * Demo.ownUndoStep), it reads the editor core's undo state through Editor's protected getCore:
 * without it, no change counts as one. wacSelector is RoosterJS's WAC_IDENTIFY_SELECTOR, for
 * recording what detection saw.
 */
function installObservers(options) {
    const wacSelector = (options && options.wacSelector) || null;
    const editorSelector = (options && options.editorSelector) || null;
    const record = {
        pasteEvents: [],
        beforePaste: [],
        contentChanged: [],
        opened: [],
        press: null,
    };
    const has = (root, selector) => {
        try {
            return !!(root && selector && root.querySelector(selector));
        } catch (error) {
            return null;
        }
    };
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
    // The editor's HTML as content: an image the image-edit plugin is editing sits in a wrapper
    // span the plugin adds without an undo snapshot (it starts an edit with skipUndoSnapshot
    // 'SkipAll'), and marks it with the hidden imageState 'isEditing', so the wrapper isn't
    // content, and here the image stands in for it. Null when no image is being edited.
    const contentHtml = root => {
        const images = Array.from(root.querySelectorAll('img'));
        const editing = images.filter(image => {
            const hidden = image.__roosterjsHiddenProperty;
            const wrapper = image.parentElement;
            return (
                hidden &&
                hidden.imageState == 'isEditing' &&
                wrapper &&
                wrapper.tagName == 'SPAN' &&
                !!wrapper.shadowRoot
            );
        });

        if (!editing.length) {
            return null;
        }

        const copy = root.cloneNode(true);
        const copies = Array.from(copy.querySelectorAll('img'));

        editing.forEach(image => {
            const twin = copies[images.indexOf(image)];
            twin.parentElement.replaceWith(twin);
        });
        return copy.innerHTML;
    };
    // The editor's content when it last took an undo snapshot (see contentHtml).
    let snapshotHtml = null;

    window.__rooster = record;
    window.__roosterContentHtml = contentHtml;
    // Each tab or window the page's script opens with window.open, such as the editor's link on
    // Ctrl+click: the full address it asked for, or about:blank for none. The page's own
    // window.open still opens it. An address that isn't a URL is kept as the page gave it.
    const open = window.open;
    window.open = function (url) {
        let address = url === undefined || url === null || url === '' ? 'about:blank' : String(url);

        try {
            address = new URL(address, location.href).href;
        } catch (error) {
            // Kept as given.
        }
        record.opened.push({ url: address });
        return open.apply(this, arguments);
    };
    // Each drop event, read after it's over, so a drag step can tell whether the page took the
    // drop with preventDefault, as the editor's own drop does, or left it to the browser (see
    // Demo.drag).
    const drops = [];
    window.addEventListener('drop', event => drops.push(event), true);
    window.__roosterDrops = () => drops.map(event => ({ prevented: event.defaultPrevented }));
    // The last press of the mouse button, and how long, in ms, the mouse stayed still after it
    // before it first moved with the button down, so a drag step can say what the page saw of its
    // hold (see Demo.drag).
    window.addEventListener(
        'mousedown',
        event => {
            record.press = { at: event.timeStamp, stillFor: null };
        },
        true
    );
    window.addEventListener(
        'mousemove',
        event => {
            if (record.press && record.press.stillFor === null && event.buttons) {
                record.press.stillFor = event.timeStamp - record.press.at;
            }
        },
        true
    );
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
                    htmlFirstLevelChildTags:
                        (event.clipboardData && event.clipboardData.htmlFirstLevelChildTags) || [],
                    fragmentHas: {
                        wacElements: has(event.fragment, wacSelector),
                        googleSheetsOrigin: has(event.fragment, 'google-sheets-html-origin'),
                    },
                    processorOverride: namesOf(option.processorOverride),
                    additionalFormatParsers: namesOf(option.additionalFormatParsers),
                    additionalAllowedTags: (option.additionalAllowedTags || []).slice(),
                });
            } else if (event.eventType == 'beforeAddUndoSnapshot') {
                const root = editorSelector && document.querySelector(editorSelector);
                snapshotHtml = root ? contentHtml(root) || root.innerHTML : null;
            } else if (event.eventType == 'contentChanged') {
                const root = editorSelector && document.querySelector(editorSelector);
                const core = typeof editor.getCore == 'function' ? editor.getCore() : null;
                // formatContentModel takes an undo snapshot before a change and one after it,
                // and is nested while it does, unless the change skips undo; then the change is
                // an undo step of its own, between the content before it and after it.
                const ownUndoStep =
                    !event.skipUndo && !!core && !!core.undo && core.undo.isNested === true;

                record.contentChanged.push({
                    source: event.source || null,
                    ...(ownUndoStep && root && snapshotHtml !== null
                        ? { before: snapshotHtml, after: contentHtml(root) || root.innerHTML }
                        : {}),
                });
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
 * What getDocumentSource would read from the clipboard as the paste event delivered it, before
 * anything in the page touched it: the <html> attributes plus each <meta name>'s content, the
 * top-level tags, and whether it has Word Online markup or a Google Sheets element.
 */
function clipboardFacts({ html, types, wacSelector }) {
    const doc = new DOMParser().parseFromString(html || '', 'text/html');
    const htmlAttributes = {};
    const htmlElement = doc.querySelector('html');
    const has = selector => {
        try {
            return !!doc.querySelector(selector);
        } catch (error) {
            return null;
        }
    };

    Array.from((htmlElement && htmlElement.attributes) || []).forEach(
        attribute => (htmlAttributes[attribute.name] = attribute.value)
    );
    Array.from(doc.querySelectorAll('meta')).forEach(meta => {
        if (meta.name) {
            htmlAttributes[meta.name] = meta.content;
        }
    });

    const firstLevelTags = [];
    for (let child = doc.body.firstChild; child; child = child.nextSibling) {
        if (child.nodeType == Node.TEXT_NODE) {
            if (child.nodeValue.replace(/(\r\n|\r|\n)/gm, '').trim()) {
                firstLevelTags.push('');
            }
        } else if (child.nodeType == Node.ELEMENT_NODE) {
            firstLevelTags.push(child.tagName);
        }
    }

    return {
        htmlAttributes,
        clipboardTypes: types || [],
        firstLevelTags,
        hasWacElements: has(wacSelector),
        hasGoogleSheetsOrigin: has('google-sheets-html-origin'),
    };
}

/**
 * Remember every scroll position from the editor up, so measuring marker ink (which scrolls list
 * items into view) can put them back.
 */
function saveScroll(selector) {
    const saved = [];
    for (let el = document.querySelector(selector); el; el = el.parentElement) {
        saved.push([el, el.scrollTop, el.scrollLeft]);
    }
    window.__roosterScroll = { saved, x: window.scrollX, y: window.scrollY };
}

function restoreScroll() {
    const state = window.__roosterScroll;
    if (state) {
        state.saved.forEach(([el, top, left]) => {
            el.scrollTop = top;
            el.scrollLeft = left;
        });
        window.scrollTo(state.x, state.y);
        window.__roosterScroll = null;
    }
}

/**
 * Where to look for one list item's marker ink. A ::marker has no box, so this scrolls the item
 * (liIndex among the editor's li elements) into view and returns a band on screen: the marker's
 * line, from 40px outside the inner edge of the nearest ancestor matching within up to where the
 * item's text starts (mirrored for right-to-left).
 */
function markerBand({ selector, liIndex, within }) {
    const root = document.querySelector(selector);
    const item = root && root.querySelectorAll('li')[liIndex];
    if (!item) {
        return { hasAncestor: true, error: 'the list item is gone' };
    }
    const ancestor = item.parentElement && item.parentElement.closest(within);
    if (!ancestor || !root.contains(ancestor)) {
        return { hasAncestor: false };
    }

    // Scroll the item into view vertically only: a cell wider than the editor would otherwise
    // scroll sideways and push the markers off screen.
    const lefts = [];
    for (let el = item.parentElement; el; el = el.parentElement) {
        lefts.push([el, el.scrollLeft]);
    }
    const windowX = window.scrollX;
    item.scrollIntoView({ block: 'center', inline: 'nearest' });
    lefts.forEach(([el, left]) => (el.scrollLeft = left));
    window.scrollTo(windowX, window.scrollY);

    const box = ancestor.getBoundingClientRect();
    const ancestorStyle = getComputedStyle(ancestor);
    const innerLeft = box.left + parseFloat(ancestorStyle.borderLeftWidth);
    const innerRight = box.right - parseFloat(ancestorStyle.borderRightWidth);
    const itemRect = item.getBoundingClientRect();
    const itemStyle = getComputedStyle(item);
    const fontSize = parseFloat(itemStyle.fontSize);
    const rtl = itemStyle.direction == 'rtl';

    // The item's own first text, not a nested list's.
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
    let textRect = null;
    while (!textRect && walker.nextNode()) {
        const node = walker.currentNode;
        let inNestedList = false;
        for (let el = node.parentElement; el && el != item; el = el.parentElement) {
            inNestedList = inNestedList || el.tagName == 'OL' || el.tagName == 'UL';
        }
        if (node.data.trim() && !inNestedList) {
            const range = document.createRange();
            range.selectNodeContents(node);
            textRect = range.getClientRects()[0] || null;
        }
    }

    // When the text starts below the marker's line, the marker has that line to itself.
    const onMarkerLine = textRect && textRect.top - itemRect.top < fontSize;
    const bottom = textRect
        ? onMarkerLine
            ? textRect.bottom
            : textRect.top
        : itemRect.top + fontSize * 1.5;
    const textEdge = onMarkerLine ? (rtl ? textRect.right : textRect.left) : null;
    let x0 = rtl ? (textEdge !== null ? textEdge : itemRect.right - fontSize * 3) : innerLeft - 40;
    let x1 = rtl ? innerRight + 40 : textEdge !== null ? textEdge : itemRect.left + fontSize * 3;
    let y0 = itemRect.top;
    let y1 = bottom;

    x0 = Math.max(0, Math.floor(x0));
    x1 = Math.min(window.innerWidth, Math.ceil(x1));
    y0 = Math.max(0, Math.floor(y0));
    y1 = Math.min(window.innerHeight, Math.ceil(y1));

    if (x1 - x0 < 1 || y1 - y0 < 1) {
        return { hasAncestor: true, error: "its marker's line isn't on screen" };
    }

    return {
        hasAncestor: true,
        rtl,
        innerLeft,
        innerRight,
        clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
    };
}

/**
 * Find the marker's ink in a screenshot of markerBand's clip: pixels unlike the band's most common
 * color, where the element under the pixel is the list item itself, which is what a hit on its
 * ::marker reports. Text, neighboring cells, and borders belong to other elements.
 */
async function inkScan({ selector, liIndex, clip, png }) {
    const item = document.querySelector(selector).querySelectorAll('li')[liIndex];
    const bytes = Uint8Array.from(atob(png), ch => ch.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const scaleX = width / clip.width;
    const scaleY = height / clip.height;

    const counts = new Map();
    for (let i = 0; i < data.length; i += 4) {
        const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    let background = 0;
    let most = -1;
    counts.forEach((count, key) => {
        if (count > most) {
            most = count;
            background = key;
        }
    });
    const red = (background >> 16) & 255;
    const green = (background >> 8) & 255;
    const blue = background & 255;

    let inkLeft = null;
    let inkRight = null;
    let inkPixels = 0;
    // Who owns the ink-colored pixels that aren't the item's, to explain a miss.
    const others = new Map();
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const i = (y * width + x) * 4;
            const distance =
                Math.abs(data[i] - red) +
                Math.abs(data[i + 1] - green) +
                Math.abs(data[i + 2] - blue);
            if (distance < 96) {
                continue;
            }
            const hit = document.elementFromPoint(
                clip.x + (x + 0.5) / scaleX,
                clip.y + (y + 0.5) / scaleY
            );
            if (hit !== item) {
                const name = hit ? hit.tagName.toLowerCase() : 'nothing';
                others.set(name, (others.get(name) || 0) + 1);
                continue;
            }
            inkPixels++;
            const left = clip.x + x / scaleX;
            const right = clip.x + (x + 1) / scaleX;
            inkLeft = inkLeft === null ? left : Math.min(inkLeft, left);
            inkRight = inkRight === null ? right : Math.max(inkRight, right);
        }
    }

    return {
        inkPixels,
        inkLeft,
        inkRight,
        otherInk: Array.from(others)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([name, count]) => `${name} (${count}px)`),
    };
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
 * styles of every element in it, keyed by a tag path like div[0]/table[0]/tbody[0]/tr[0]/td[1],
 * plus the style each piece of visible text shows (runs).
 * model is the page re-parsed into a Content Model (getContentModelCopy('disconnected'), which
 * skips the editor's cache). With liveModel, liveModel is the editor's own cached model, which its
 * next command starts from and which can hold formats the page doesn't show; it's null when the
 * editor has no cached model, and then its next command re-parses the page too. When rooster
 * can't read the cache, liveModel is null and liveModelError says why.
 */
function readEditorState({ selector, styleProps, liveModel }) {
    const root = document.querySelector(selector);
    const editors = window.__ROOSTERJS_DEVTOOLS_EDITORS__;
    const editor = (editors || []).find(
        item => !item.isDisposed() && item.getDOMHelper().isNodeInEditor(root)
    );
    const state = {
        hasHook: !!editors,
        html: root ? root.innerHTML : null,
        // The HTML without an image edit's wrapper, when an image is being edited (see
        // installObservers).
        contentHtml: root && window.__roosterContentHtml ? window.__roosterContentHtml(root) : null,
        // Whether the editor shows a live preview (shadow edit), such as a ribbon font under the
        // mouse, which isn't content: it takes no undo snapshot, and ending it puts the content
        // back.
        inShadowEdit: !!editor && editor.isInShadowEdit(),
        text: root ? root.innerText : null,
        model: editor
            ? JSON.parse(JSON.stringify(editor.getContentModelCopy('disconnected')))
            : null,
        styles: null,
    };

    if (liveModel && editor) {
        // getCore is protected in TypeScript, but it's there at run time. The cached model points
        // at DOM elements (cachedElement, entity wrappers), which aren't model data. It's read
        // after getContentModelCopy, which first lets the cache catch up with changes to the
        // page, or drops it when it can't.
        try {
            const cached = editor.getCore().cache.cachedModel;

            state.liveModel = cached
                ? JSON.parse(
                      JSON.stringify(cached, (key, value) =>
                          value instanceof Node ? undefined : value
                      )
                  )
                : null;
        } catch (error) {
            state.liveModel = null;
            state.liveModelError = String((error && error.message) || error);
        }
    }

    if (root && styleProps) {
        const sizeTags = ['IMG', 'TABLE', 'TD', 'TH'];
        const keyOf = new Map();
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

                keyOf.set(child, key);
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

        // What each piece of visible text shows, read like a css check with effective: an
        // element's own style misses a <b> that comes or goes around its text. block is the
        // nearest block around the text, so text in different blocks isn't read as one word.
        const isClear = value => value == 'rgba(0, 0, 0, 0)' || value == 'transparent';
        const textWalker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);

        state.runs = [];
        while (textWalker.nextNode()) {
            const node = textWalker.currentNode;
            const own = node.parentElement;
            const text = node.data.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

            if (!text.trim() || !own || !own.getClientRects().length) {
                continue;
            }

            const computed = getComputedStyle(own);

            if (computed.visibility != 'visible') {
                continue;
            }

            const lines = new Set();
            let background = 'rgba(0, 0, 0, 0)';
            let verticalAlign = 'baseline';
            let block = own;

            for (let el = own; el && el != root.parentElement; el = el.parentElement) {
                getComputedStyle(el)
                    .textDecorationLine.split(' ')
                    .forEach(line => lines.add(line));
            }
            for (let el = own; el && el != root; el = el.parentElement) {
                const value = getComputedStyle(el).backgroundColor;
                if (!isClear(value)) {
                    background = value;
                    break;
                }
            }
            for (let el = own; el && el != root; el = el.parentElement) {
                const style = getComputedStyle(el);
                if (!style.display.startsWith('inline')) {
                    break;
                } else if (style.verticalAlign != 'baseline') {
                    verticalAlign = style.verticalAlign;
                    break;
                }
            }
            while (block && block != root && getComputedStyle(block).display.startsWith('inline')) {
                block = block.parentElement;
            }

            state.runs.push({
                text,
                key: keyOf.get(own) || '',
                block: keyOf.get(block) || '',
                style: {
                    fontWeight: computed.fontWeight,
                    fontStyle: computed.fontStyle,
                    fontSize: computed.fontSize,
                    fontFamily: computed.fontFamily,
                    color: computed.color,
                    textDecorationLine:
                        ['underline', 'overline', 'line-through']
                            .filter(line => lines.has(line))
                            .join(' ') || 'none',
                    backgroundColor: background,
                    verticalAlign,
                },
            });
        }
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
    // Every element under scope that matches css, in document order; with shadow, inside open
    // shadow roots too, such as the image editor's handles. Outside shadow roots, the matches
    // are querySelectorAll's, so :scope is scope itself, as without shadow.
    const queryAll = (scope, css, shadow) => {
        const light = Array.from(scope.querySelectorAll(css));

        if (!shadow) {
            return light;
        }
        const inLight = new Set(light);
        const found = [];
        const visit = (parent, inShadow) =>
            Array.from(parent.children).forEach(child => {
                if (inShadow ? child.matches(css) : inLight.has(child)) {
                    found.push(child);
                }
                if (child.shadowRoot) {
                    visit(child.shadowRoot, true);
                }
                visit(child, inShadow);
            });
        visit(scope, false);
        return found;
    };
    // What a form control shows, its value or its chosen options, or else the text it reads.
    const shownValue = element =>
        element.tagName == 'INPUT' || element.tagName == 'TEXTAREA'
            ? element.value
            : element.tagName == 'SELECT'
            ? Array.from(element.selectedOptions, option => option.label).join(', ')
            : element.innerText;
    // Icon fonts, such as Fluent UI's in the ribbon and menus, draw with private-use characters,
    // which a reader doesn't see (pickMatch in demo.js drops them too). Text in the editor keeps
    // them: a Word list's Symbol-font bullets paste as private-use characters.
    const withoutIcons = text => (text || '').replace(/[\uE000-\uF8FF]/g, '');
    const readable = (text, check) => (check.page ? withoutIcons(text) : text);
    // How a result names an element: its tag, plus its id, label, or a little of what it shows.
    const describeElement = element => {
        if (!element) {
            return 'nothing';
        }
        const name =
            element.getAttribute('aria-label') ||
            element.getAttribute('title') ||
            Array.from(normalize(withoutIcons(shownValue(element))))
                .slice(0, 40)
                .join('');
        return `<${element.tagName.toLowerCase()}${element.id ? ` id="${element.id}"` : ''}>${
            name ? ` "${name}"` : ''
        }`;
    };
    // Text as it reads on screen: a <br> or a block boundary counts as a space, which
    // textContent leaves out ("First item<br>Wrapped line" reads "First item Wrapped line").
    // Each character keeps the text node it came from, so part of the text can be found again.
    const textChars = (element, skipLists) => {
        const chars = [];
        const add = (ch, node) => {
            if (!/\s/.test(ch)) {
                chars.push({ ch, node });
            } else if (chars.length && chars[chars.length - 1].ch != ' ') {
                chars.push({ ch: ' ', node });
            }
        };
        const walk = node => {
            if (node.nodeType == Node.TEXT_NODE) {
                for (const ch of node.data) {
                    add(ch, node);
                }
            } else if (node.nodeType == Node.ELEMENT_NODE) {
                const display = getComputedStyle(node).display;
                const isBlock = !display.startsWith('inline') && display != 'contents';

                if (node.tagName == 'BR') {
                    add(' ', null);
                } else if (
                    display != 'none' &&
                    !(skipLists && (node.tagName == 'OL' || node.tagName == 'UL'))
                ) {
                    if (isBlock) {
                        add(' ', null);
                    }
                    node.childNodes.forEach(walk);
                    if (isBlock) {
                        add(' ', null);
                    }
                }
            }
        };
        element.childNodes.forEach(walk);
        if (chars.length && chars[chars.length - 1].ch == ' ') {
            chars.pop();
        }
        return chars;
    };
    const shownText = (element, skipLists) =>
        textChars(element, skipLists)
            .map(char => char.ch)
            .join('');
    // A text or textContains locator matches the text as shown or the joined-up textContent.
    const matchesText = (element, check) => {
        const fits = value =>
            (check.text === undefined || value == check.text) &&
            (check.textContains === undefined || value.includes(check.textContains));

        return (
            (check.text === undefined && check.textContains === undefined) ||
            fits(normalize(readable(element.textContent, check))) ||
            fits(normalize(readable(shownText(element), check)))
        );
    };
    const find = check =>
        queryAll(
            check.page ? document : root,
            check.selector || '*',
            check.shadow
        ).filter(element => matchesText(element, check));
    // What every piece of text inside the element shows. RoosterJS writes bold, italic, and
    // underline as <b>, <i>, and <u> inside spans, so the element's own style can miss them.
    // With piece, only the text nodes behind the first place that text shows are read.
    const effectiveStyle = (element, keys, piece) => {
        const runs = [];
        if (piece !== undefined) {
            const chars = textChars(element);
            const text = chars.map(char => char.ch).join('');
            const wanted = normalize(piece);
            const at = text.indexOf(wanted);
            if (at < 0) {
                return { style: {}, pieceMissing: true, shownText: text.slice(0, 120) };
            }
            // chars holds a character to an entry, and an emoji is one character but two UTF-16
            // units of text, so count characters to find the piece in chars.
            const start = Array.from(text.slice(0, at)).length;
            chars.slice(start, start + Array.from(wanted).length).forEach(char => {
                if (char.node && char.ch != ' ' && !runs.includes(char.node)) {
                    runs.push(char.node);
                }
            });
        } else {
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                if (walker.currentNode.data.trim()) {
                    runs.push(walker.currentNode);
                }
            }
        }
        if (!runs.length) {
            return { style: {}, noText: true };
        }
        const isClear = value => value == 'rgba(0, 0, 0, 0)' || value == 'transparent';
        const read = (node, key) => {
            const own = node.parentElement;

            if (key == 'textDecorationLine' || key == 'textDecoration') {
                // A line drawn by any element around the text, the editor included, shows on it.
                const lines = new Set();
                for (let el = own; el && el != root.parentElement; el = el.parentElement) {
                    getComputedStyle(el)
                        .textDecorationLine.split(' ')
                        .forEach(line => lines.add(line));
                }
                const drawn = ['underline', 'overline', 'line-through'].filter(line =>
                    lines.has(line)
                );
                return drawn.length ? drawn.join(' ') : 'none';
            } else if (key == 'backgroundColor') {
                // The nearest background painted behind the text, inside the editor.
                for (let el = own; el && el != root; el = el.parentElement) {
                    const value = getComputedStyle(el).backgroundColor;
                    if (!isClear(value)) {
                        return value;
                    }
                }
                return 'rgba(0, 0, 0, 0)';
            } else if (key == 'verticalAlign') {
                // A <sup> or <sub> around the text, up to its block.
                for (let el = own; el && el != root; el = el.parentElement) {
                    const style = getComputedStyle(el);
                    if (!style.display.startsWith('inline')) {
                        break;
                    } else if (style.verticalAlign != 'baseline') {
                        return style.verticalAlign;
                    }
                }
                return 'baseline';
            }
            return getComputedStyle(own)[key];
        };
        const style = {};
        keys.forEach(key => {
            const seen = new Map();
            runs.forEach(node => {
                const value = read(node, key);
                if (!seen.has(value)) {
                    seen.set(value, normalize(node.data).slice(0, 20));
                }
            });
            style[key] =
                seen.size == 1
                    ? seen.keys().next().value
                    : `mixed: ${Array.from(seen)
                          .map(([value, text]) => `${value} ("${text}")`)
                          .join(', ')}`;
        });
        return { style, runs: runs.length };
    };

    return checks.map(check => {
        switch (check.kind) {
            case 'css': {
                // Without a selector (and so without text), a css check reads the editor itself.
                const element = check.selector ? find(check)[check.nth || 0] : root;
                if (!element) {
                    return { found: false };
                }
                if (check.effective) {
                    return {
                        found: true,
                        ...effectiveStyle(element, Object.keys(check.expect), check.piece),
                        rect: rectOf(element),
                    };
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
                let contentLeft;
                let contentRight;
                let contentTop;
                if (check.within) {
                    // Measure against the nearest element around it that matches within, from its
                    // inner border edge: inside its border, with its padding.
                    const ancestor =
                        element.parentElement && element.parentElement.closest(check.within);
                    if (!ancestor || !(check.page || root.contains(ancestor))) {
                        return { found: true, noAncestor: true, rect: rectOf(element) };
                    }
                    const box = ancestor.getBoundingClientRect();
                    const style = getComputedStyle(ancestor);
                    contentLeft = box.left + parseFloat(style.borderLeftWidth);
                    contentRight = box.right - parseFloat(style.borderRightWidth);
                    contentTop = box.top + parseFloat(style.borderTopWidth);
                } else if (check.page) {
                    // Measure against the window, inside its scrollbars.
                    contentLeft = 0;
                    contentRight = document.documentElement.clientWidth;
                    contentTop = 0;
                } else {
                    // Measure against the editor's content box, so gaps don't include its padding.
                    const box = root.getBoundingClientRect();
                    const editorStyle = getComputedStyle(root);
                    contentLeft =
                        box.left +
                        parseFloat(editorStyle.borderLeftWidth) +
                        parseFloat(editorStyle.paddingLeft);
                    contentRight =
                        box.right -
                        parseFloat(editorStyle.borderRightWidth) -
                        parseFloat(editorStyle.paddingRight);
                    contentTop =
                        box.top +
                        parseFloat(editorStyle.borderTopWidth) +
                        parseFloat(editorStyle.paddingTop);
                }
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
                    ? {
                          found: true,
                          text: normalize(readable(shownValue(element), check)),
                          rect: rectOf(element),
                      }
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
                const allItems = Array.from(root.querySelectorAll('li'));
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
                    let textNode = null;
                    while (!textNode && walker.nextNode()) {
                        const node = walker.currentNode;
                        let inNestedList = false;
                        for (let el = node.parentElement; el && el != item; el = el.parentElement) {
                            inNestedList = inNestedList || el.tagName == 'OL' || el.tagName == 'UL';
                        }
                        if (node.textContent.trim() && !inNestedList) {
                            textNode = node;
                        }
                    }
                    const textElement = textNode ? textNode.parentElement : null;
                    // Like the Word Online e2e test: the text starts on the marker's line when its
                    // top is less than one font size below the item's top.
                    let textDrop = null;
                    if (textNode) {
                        const range = document.createRange();
                        range.selectNode(textNode);
                        textDrop =
                            Math.round(
                                (range.getBoundingClientRect().top -
                                    item.getBoundingClientRect().top) *
                                    10
                            ) / 10;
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
                        liIndex: allItems.indexOf(item),
                        listType: item.parentElement ? item.parentElement.tagName : null,
                        text: shownText(item, true),
                        rawText: normalize(clone.textContent),
                        marginLeft: getComputedStyle(item).marginLeft,
                        marker: fontOf(getComputedStyle(item, '::marker')),
                        textStyle: textElement ? fontOf(getComputedStyle(textElement)) : null,
                        // "li" when the text sits right in the item: then the li styles both the
                        // text and its marker, so markersMatchText can't tell them apart.
                        textHolder: textElement ? textElement.tagName.toLowerCase() : null,
                        textDrop,
                        textOnMarkerLine:
                            textDrop === null
                                ? null
                                : textDrop < parseFloat(getComputedStyle(item).fontSize),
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
                        text: shownText(cell),
                        rawText: normalize(cell.textContent),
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
                    rawCells: rows.map(cells => cells.map(cell => cell.rawText)),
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
            case 'focus': {
                // The focused element, inside open shadow roots too.
                let active = document.activeElement;
                while (active && active.shadowRoot && active.shadowRoot.activeElement) {
                    active = active.shadowRoot.activeElement;
                }
                let inEditor = false;
                for (let node = active; node && !inEditor; node = node.parentNode || node.host) {
                    inEditor = node == root;
                }
                return {
                    found: true,
                    element: describeElement(active == document.body ? null : active),
                    inEditor,
                    matches:
                        check.expect.matches !== undefined
                            ? !!active && active.matches(check.expect.matches)
                            : null,
                    rect: active && active != document.body ? rectOf(active) : null,
                };
            }
            case 'received': {
                // What each paste event received, in order (installObservers).
                const events = (window.__rooster && window.__rooster.pasteEvents) || [];
                const event =
                    check.nth !== undefined ? events[check.nth] : events[events.length - 1];
                return event
                    ? {
                          found: true,
                          count: events.length,
                          types: event.types,
                          text: normalize(event.text),
                          html: event.html,
                      }
                    : { found: false, count: events.length };
            }
            case 'opened': {
                // Each tab or window the page's script opened, in order (installObservers).
                const opened = (window.__rooster && window.__rooster.opened) || [];
                const tab = check.nth !== undefined ? opened[check.nth] : opened[opened.length - 1];
                return { found: true, count: opened.length, tab: tab || null };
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

/**
 * The paste-options "(Ctrl)" button the demo shows after a paste with text and HTML: 'none',
 * 'button' (just "(Ctrl)"), or 'options' (its options are open, buttons titled like
 * "Paste text (T)", so the next P, T, M, or I, or Enter, pastes again).
 */
function pasteOptionsState() {
    const pane = Array.from(document.querySelectorAll('.ms-Callout')).find(callout =>
        (callout.textContent || '').includes('(Ctrl)')
    );

    if (!pane) {
        return 'none';
    }

    return Array.from(pane.querySelectorAll('button')).some(button =>
        /\([PTMI]\)$/.test(button.title || '')
    )
        ? 'options'
        : 'button';
}

module.exports = {
    installObservers,
    writeClipboard,
    dispatchSyntheticPaste,
    clipboardFacts,
    saveScroll,
    restoreScroll,
    markerBand,
    inkScan,
    editorFingerprint,
    readEditorState,
    probeChecks,
    annotate,
    removeAnnotations,
    pasteOptionsState,
};
