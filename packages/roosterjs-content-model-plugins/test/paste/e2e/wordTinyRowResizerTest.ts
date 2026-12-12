import { Editor, paste, undo } from 'roosterjs-content-model-core';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { TableEditPlugin } from '../../../lib/tableEdit/TableEditPlugin';
import { wordTinyRowResizerClipboard } from './htmlTemplates/wordTinyRowResizerClipboard';
import {
    createCellResizer,
    onDraggingHorizontal,
    onDragStart,
} from '../../../lib/tableEdit/editors/features/CellResizer';
import type { IEditor } from 'roosterjs-content-model-types';

describe('Word tiny row resizer paste integration', () => {
    let root: HTMLDivElement;
    let editor: IEditor;

    beforeEach(() => {
        root = document.createElement('div');
        document.body.appendChild(root);
        editor = new Editor(root, { plugins: [new PastePlugin(), new TableEditPlugin()] });
        paste(editor, { ...wordTinyRowResizerClipboard });
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    [0, 2, 3, 4].forEach(index => {
        it(
            'keeps source text/geometry and genuine terminal-row hit access for table ' + index,
            () => {
                const table = root.querySelectorAll('table')[index];
                const td = table.rows[0].cells[0];
                const row = table.rows[index === 2 ? 1 : 0];
                const before = root.innerHTML;
                const cell = td.getBoundingClientRect();
                const rect = row.getBoundingClientRect();
                expect(rect.height).toBe(8);
                expect(getComputedStyle(td.querySelector('p')!).fontSize).toBe('5.33333px');
                const feature = createCellResizer(
                    editor,
                    td,
                    table,
                    index === 4,
                    true,
                    () => {},
                    () => false
                )!;
                try {
                    [0.25, 0.5, 0.75].forEach(fraction => {
                        expect(
                            td.contains(
                                document.elementFromPoint(
                                    cell.left + cell.width / 2,
                                    rect.top + rect.height * fraction
                                )
                            )
                        ).toBeTrue();
                    });
                    expect(root.innerHTML).toBe(before);
                    expect(feature.div.getBoundingClientRect().height).toBeLessThan(2);
                } finally {
                    feature.featureHandler.dispose();
                    feature.div.remove();
                }
            }
        );
    });

    it('still resizes the terminal row of a pasted merged cell and undoes the change', () => {
        const table = root.querySelectorAll('table')[2];
        const before = Array.from(table.rows).map(row => row.getBoundingClientRect().height);
        const context = {
            editor,
            table,
            td: table.rows[0].cells[0],
            isRTL: false,
            zoomScale: 1,
            originalWidth: 0,
            onStart: () => editor.takeSnapshot(),
        };
        const event = new MouseEvent('mousemove');
        const initial = onDragStart(context, event);
        expect(initial.anchorRow).toBe(1);
        expect(onDraggingHorizontal(context, event, initial, 0, 20)).toBeTrue();
        expect(table.rows[0].getBoundingClientRect().height).toBe(before[0]);
        expect(table.rows[1].getBoundingClientRect().height).toBe(before[1] + 20);
        editor.takeSnapshot();
        undo(editor);
        expect(
            Array.from(root.querySelectorAll('table')[2].rows).map(
                row => row.getBoundingClientRect().height
            )
        ).toEqual(before);
    });
});
