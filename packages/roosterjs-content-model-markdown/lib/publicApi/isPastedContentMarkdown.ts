import { isContentMarkdown } from './isContentMarkdown';
import type { ClipboardData, IEditor } from 'roosterjs-content-model-types';

// Tags that are considered "thin wrappers", which only add structure (such as line breaks)
// around the plain text without applying any real formatting to its content.
const ThinWrapperTags = new Set<string>(['DIV', 'P', 'BR', 'SPAN']);

const AllowedAttributes = new Set<string>(['class', 'style']);

/**
 * Detect whether the given clipboard content can be interpreted as markdown.
 * @param editor The editor instance.
 * @param clipboardData The clipboard data to check.
 * @returns True if the content can be interpreted as markdown, false otherwise.
 */
export function isPastedContentMarkdown(editor: IEditor, clipboardData: ClipboardData): boolean {
    const { text, rawHtml } = clipboardData;

    if (!text || !text.trim()) {
        return false;
    }

    if (isContentMarkdown(text)) {
        if (!rawHtml) {
            return true;
        }

        // Read the parsed HTML in its own document instead of moving it into the editor document
        const body = editor.getDOMCreator().htmlToDOM(rawHtml)?.body;

        return !!body && isThinWrapperOfPlainText(body, text);
    }
    return false;
}

function isThinWrapperOfPlainText(root: HTMLElement, text: string): boolean {
    const elements = root.querySelectorAll('*');

    for (let i = 0; i < elements.length; i++) {
        const element = elements[i];

        if (!ThinWrapperTags.has(element.tagName)) {
            return false;
        }

        for (let j = 0; j < element.attributes.length; j++) {
            const attr = element.attributes[j];

            if (!AllowedAttributes.has(attr.name) && !attr.name.startsWith('data-')) {
                return false;
            }
        }
    }

    return removeWhitespace(root.textContent || '') === removeWhitespace(text);
}

function removeWhitespace(text: string): string {
    return text.replace(/\s/g, '');
}
