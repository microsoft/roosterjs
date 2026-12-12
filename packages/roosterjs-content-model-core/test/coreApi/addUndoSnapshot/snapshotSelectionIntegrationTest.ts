import { Editor } from '../../../lib/editor/Editor';
import { EditPlugin } from 'roosterjs-content-model-plugins/lib/edit/EditPlugin';
import { paste } from '../../../lib/command/paste/paste';
import { redo } from '../../../lib/command/redo/redo';
import { undo } from '../../../lib/command/undo/undo';
import { wordSnapshotSelectionClipboard } from 'roosterjs-content-model-plugins/test/paste/e2e/htmlTemplates/wordSnapshotSelectionClipboard';
import { ContentChangedEvent, IEditor, Snapshots } from 'roosterjs-content-model-types';

describe('same-content snapshot selection integration', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    let snapshots: Snapshots;

    beforeEach(() => {
        root = document.createElement('div');
        document.body.appendChild(root);
        snapshots = {
            snapshots: [],
            currentIndex: -1,
            autoCompleteIndex: -1,
            maxSize: 1e7,
            totalSize: 0,
        };
        editor = new Editor(root, { snapshots, plugins: [new EditPlugin()] });
        editor.focus();
        paste(editor, { ...wordSnapshotSelectionClipboard });
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function selectText(text: string, start: number, end = start) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
            if (node.textContent === text) {
                const range = document.createRange();
                range.setStart(node, start);
                range.setEnd(node, end);
                editor.setDOMSelection({ type: 'range', range, isReverted: start !== end });
                return;
            }
        }
        throw new Error('Missing fixture text: ' + text);
    }

    function expectSelection(text: string, start: number, end = start) {
        const selection = editor.getDOMSelection();
        expect(selection?.type).toBe('range');
        if (selection?.type === 'range') {
            expect(selection.range.startContainer.textContent).toBe(text);
            expect(selection.range.endContainer).toBe(selection.range.startContainer);
            expect(selection.range.startOffset).toBe(start);
            expect(selection.range.endOffset).toBe(end);
            expect(!!selection.isReverted).toBe(start !== end);
        }
    }

    ['Paragraph alpha bravo', 'Table alpha bravo'].forEach(text => {
        ['Enter', 'Tab'].forEach(key => {
            it('restores the latest ' + text + ' caret at the natural ' + key + ' boundary', () => {
                selectText(text, 5);
                const html = root.innerHTML;
                const index = snapshots.currentIndex;
                expect(snapshots.snapshots[index].additionalState).toEqual({});

                editor.triggerEvent('keyDown', {
                    rawEvent: new KeyboardEvent('keydown', { key, cancelable: true }),
                });
                const edited = root.innerHTML;
                expect(edited).not.toBe(html);
                expect(snapshots.currentIndex).toBe(index + 1);
                undo(editor);
                expect(root.innerHTML).toBe(html);
                expect(snapshots.currentIndex).toBe(index);
                expectSelection(text, 5);
                redo(editor);
                expect(root.innerHTML).toBe(edited);
                undo(editor);
                expectSelection(text, 5);
            });
        });
    });

    it('restores a reversed selection through the real default producer and restore path', () => {
        selectText('Paragraph alpha bravo', 2, 8);
        const html = root.innerHTML;
        const index = snapshots.currentIndex;
        editor.takeSnapshot();
        expect(snapshots.currentIndex).toBe(index);
        editor.triggerEvent('keyDown', {
            rawEvent: new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }),
        });
        undo(editor);
        expect(root.innerHTML).toBe(html);
        expectSelection('Paragraph alpha bravo', 2, 8);
    });

    it('restores custom state with the latest selection without another undo step', () => {
        const state = { custom: 'preserved' };
        const restored: ContentChangedEvent[] = [];
        editor.dispose();
        editor = new Editor(root, {
            plugins: [
                new EditPlugin(),
                {
                    getName: () => 'Snapshot state test',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: event => {
                        if (event.eventType === 'beforeAddUndoSnapshot') {
                            event.additionalState = { ...state };
                        } else if (event.eventType === 'contentChanged') {
                            restored.push(event);
                        }
                    },
                },
            ],
        });
        editor.focus();
        paste(editor, {
            types: ['text/html'],
            image: null,
            text: '',
            rawHtml: '<p>Paragraph alpha bravo</p><p>End guard</p>',
            customValues: {},
        });
        selectText('Paragraph alpha bravo', 5);
        const html = root.innerHTML;
        editor.triggerEvent('keyDown', {
            rawEvent: new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }),
        });
        undo(editor);
        expect(root.innerHTML).toBe(html);
        expectSelection('Paragraph alpha bravo', 5);
        expect(restored[restored.length - 1].additionalState).toEqual(state);
    });
});
