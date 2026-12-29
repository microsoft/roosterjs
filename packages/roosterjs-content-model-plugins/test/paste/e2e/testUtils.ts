import { cloneModel } from 'roosterjs-content-model-dom';
import {
    BeforePasteEvent,
    ContentModelDocument,
    EditorOptions,
    EditorPlugin,
    IEditor,
} from 'roosterjs-content-model-types';
import { Editor } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';

/**
 * A 1x1 PNG image
 */
export const PNG_DATA_URI =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

/**
 * A 1x1 GIF image
 */
export const GIF_DATA_URI =
    'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export function initEditor(id: string, additionalPlugins: EditorPlugin[] = []): IEditor {
    let node = document.createElement('div');
    node.id = id;
    document.body.insertBefore(node, document.body.childNodes[0]);

    let options: EditorOptions = {
        plugins: [new PastePlugin(), ...additionalPlugins],
        coreApiOverride: {
            getVisibleViewport: () => {
                return {
                    top: 100,
                    bottom: 200,
                    left: 100,
                    right: 200,
                };
            },
        },
    };

    let editor = new Editor(node as HTMLDivElement, options);

    return editor;
}

export function expectEqual(model1: ContentModelDocument, model2: ContentModelDocument) {
    /// Remove Cached elements and undefined properties
    const newModel = JSON.parse(
        JSON.stringify(
            cloneModel(model1, {
                includeCachedElement: false,
            })
        )
    );

    expect(newModel).toEqual(model2);
}

/**
 * Create a plugin that calls the callback when it gets the BeforePaste event.
 * Plugins get events in order, so add it after PastePlugin to see the fragment PastePlugin changed.
 */
export function createBeforePastePlugin(
    onBeforePaste: (event: BeforePasteEvent) => void
): EditorPlugin {
    return {
        getName: () => 'BeforePasteTestPlugin',
        initialize: () => {},
        dispose: () => {},
        onPluginEvent: event => {
            if (event.eventType == 'beforePaste') {
                onBeforePaste(event);
            }
        },
    };
}

/**
 * Get the names of the root node and every node under it whose owner document is the given document
 */
export function getNodeNamesOwnedBy(root: Node, ownerDocument: Document): string[] {
    const result: string[] = [];
    const collect = (node: Node) => {
        if (node.ownerDocument === ownerDocument) {
            result.push(node.nodeName);
        }

        node.childNodes.forEach(collect);
    };

    collect(root);

    return result;
}

/**
 * Get the text and image segments in the top level paragraphs of a model,
 * as "Text:[text]" and "Image:[src]"
 */
export function getTextAndImageSegments(model: ContentModelDocument): string[] {
    const result: string[] = [];

    model.blocks.forEach(block => {
        if (block.blockType == 'Paragraph') {
            block.segments.forEach(segment => {
                if (segment.segmentType == 'Text') {
                    result.push('Text:' + segment.text);
                } else if (segment.segmentType == 'Image') {
                    result.push('Image:' + segment.src);
                }
            });
        }
    });

    return result;
}
