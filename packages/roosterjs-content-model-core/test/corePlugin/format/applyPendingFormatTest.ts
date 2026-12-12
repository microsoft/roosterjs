import * as iterateSelections from 'roosterjs-content-model-dom/lib/modelApi/selection/iterateSelections';
import * as normalizeContentModel from 'roosterjs-content-model-dom/lib/modelApi/common/normalizeContentModel';
import { applyPendingFormat } from '../../../lib/corePlugin/format/applyPendingFormat';
import { Editor } from '../../../lib/editor/Editor';
import {
    ContentModelDocument,
    ContentModelParagraph,
    ContentModelSelectionMarker,
    ContentModelText,
    ContentModelFormatter,
    FormatContentModelOptions,
    IEditor,
} from 'roosterjs-content-model-types';
import {
    createContentModelDocument,
    createDomToModelContext,
    createParagraph,
    createSelectionMarker,
    createText,
    domToContentModel,
} from 'roosterjs-content-model-dom';

describe('applyPendingFormat', () => {
    it('applies pending run formatting without making inline revision children blocks', () => {
        const root = document.createElement('div');
        root.innerHTML = '<p>Before <ins cite="mailto:a@example.invalid">abc</ins> After</p>';
        document.body.appendChild(root);
        const editor = new Editor(root, {
            initialModel: domToContentModel(root, createDomToModelContext()),
        });

        try {
            const range = document.createRange();
            range.setStart(root.querySelector('ins')!.firstChild!, 3);
            range.collapse(true);
            editor.setDOMSelection({ type: 'range', range, isReverted: false });
            applyPendingFormat(editor, 'c', { textColor: 'blue' });
            expect(root.querySelector('ins div,ins p')).toBeNull();
            expect(root.querySelector('ins')!.textContent).toBe('abc');
            expect(root.querySelector('ins')!.getAttribute('cite')).toBe(
                'mailto:a@example.invalid'
            );
            expect(root.querySelector('ins [style*="color"]')?.textContent).toBe('c');
        } finally {
            editor.dispose();
            root.remove();
        }
    });

    it('Has pending format', () => {
        const text: ContentModelText = {
            segmentType: 'Text',
            text: 'abc',
            format: {},
        };
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [text, marker],
            format: {},
        };
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [paragraph],
        };

        const formatContentModelSpy = jasmine
            .createSpy('formatContentModel')
            .and.callFake((callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                expect(options.apiName).toEqual('applyPendingFormat');
                callback(model, {
                    newEntities: [],
                    deletedEntities: [],
                    newImages: [],
                });
            });

        const editor = ({
            formatContentModel: formatContentModelSpy,
        } as any) as IEditor;

        spyOn(iterateSelections, 'iterateSelections').and.callFake((_, callback) => {
            callback([model], undefined, paragraph, [marker]);
            return false;
        });

        applyPendingFormat(editor, 'c', {
            fontSize: '10px',
        });

        expect(formatContentModelSpy).toHaveBeenCalledTimes(1);
        expect(model).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'ab',
                            format: {},
                        },
                        {
                            segmentType: 'Text',
                            text: 'c',
                            format: {
                                fontSize: '10px',
                            },
                        },
                        {
                            segmentType: 'SelectionMarker',
                            format: { fontSize: '10px' },
                            isSelected: true,
                        },
                    ],
                },
            ],
        });
    });

    it('Has pending paragraph format', () => {
        const text: ContentModelText = {
            segmentType: 'Text',
            text: 'abc',
            format: {},
        };
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [text, marker],
            format: { textAlign: 'start', textIndent: '10pt' },
        };
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [paragraph],
        };

        const formatContentModelSpy = jasmine
            .createSpy('formatContentModel')
            .and.callFake((callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                expect(options.apiName).toEqual('applyPendingFormat');
                callback(model, {
                    newEntities: [],
                    deletedEntities: [],
                    newImages: [],
                });
            });

        const editor = ({
            formatContentModel: formatContentModelSpy,
        } as any) as IEditor;

        spyOn(iterateSelections, 'iterateSelections').and.callFake((_, callback) => {
            callback([model], undefined, paragraph, [marker]);
            return false;
        });

        applyPendingFormat(editor, 'c', undefined, {
            textIndent: '20pt',
            lineHeight: '2',
        });

        expect(formatContentModelSpy).toHaveBeenCalledTimes(1);
        expect(model).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: { textAlign: 'start', textIndent: '20pt', lineHeight: '2' },
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'abc',
                            format: {},
                        },
                        {
                            segmentType: 'SelectionMarker',
                            format: {},
                            isSelected: true,
                        },
                    ],
                },
            ],
        });
    });

    it('Has pending both format', () => {
        const text: ContentModelText = {
            segmentType: 'Text',
            text: 'abc',
            format: {},
        };
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [text, marker],
            format: { textAlign: 'start', textIndent: '10pt' },
        };
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [paragraph],
        };

        const formatContentModelSpy = jasmine
            .createSpy('formatContentModel')
            .and.callFake((callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                expect(options.apiName).toEqual('applyPendingFormat');
                callback(model, {
                    newEntities: [],
                    deletedEntities: [],
                    newImages: [],
                });
            });

        const editor = ({
            formatContentModel: formatContentModelSpy,
        } as any) as IEditor;

        spyOn(iterateSelections, 'iterateSelections').and.callFake((_, callback) => {
            callback([model], undefined, paragraph, [marker]);
            return false;
        });

        applyPendingFormat(
            editor,
            'c',
            { fontSize: '10px' },
            {
                textIndent: '20pt',
                lineHeight: '2',
            }
        );

        expect(formatContentModelSpy).toHaveBeenCalledTimes(1);
        expect(model).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: { textAlign: 'start', textIndent: '20pt', lineHeight: '2' },
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'ab',
                            format: {},
                        },
                        {
                            segmentType: 'Text',
                            text: 'c',
                            format: {
                                fontSize: '10px',
                            },
                        },
                        {
                            segmentType: 'SelectionMarker',
                            format: { fontSize: '10px' },
                            isSelected: true,
                        },
                    ],
                },
            ],
        });
    });

    it('Has no pending format', () => {
        const text: ContentModelText = {
            segmentType: 'Text',
            text: 'abc',
            format: {},
        };
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [text, marker],
            format: {},
        };
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [paragraph],
        };

        const formatContentModelSpy = jasmine
            .createSpy('formatContentModel')
            .and.callFake((callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                expect(options.apiName).toEqual('applyPendingFormat');
                callback(model, {
                    newEntities: [],
                    deletedEntities: [],
                    newImages: [],
                });
            });

        const editor = ({
            formatContentModel: formatContentModelSpy,
        } as any) as IEditor;

        spyOn(iterateSelections, 'iterateSelections').and.callFake((_, callback) => {
            callback([model], undefined, paragraph, [marker]);
            return false;
        });

        applyPendingFormat(editor, 'c');

        expect(formatContentModelSpy).toHaveBeenCalledTimes(1);
        expect(model).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'abc',
                            format: {},
                        },
                        {
                            segmentType: 'SelectionMarker',
                            format: {},
                            isSelected: true,
                        },
                    ],
                },
            ],
        });
    });

    it('Has pending format but wrong text', () => {
        const text: ContentModelText = {
            segmentType: 'Text',
            text: 'abc',
            format: {},
        };
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [text, marker],
            format: {},
        };
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [paragraph],
        };

        const formatContentModelSpy = jasmine
            .createSpy('formatContentModel')
            .and.callFake((callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                expect(options.apiName).toEqual('applyPendingFormat');
                callback(model, { newEntities: [], deletedEntities: [], newImages: [] });
            });

        const editor = ({
            formatContentModel: formatContentModelSpy,
        } as any) as IEditor;

        spyOn(iterateSelections, 'iterateSelections').and.callFake((_, callback) => {
            callback([model], undefined, paragraph, [marker]);
            return false;
        });

        applyPendingFormat(editor, 'd', {
            fontSize: '10px',
        });

        expect(formatContentModelSpy).toHaveBeenCalledTimes(1);
        expect(model).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'abc',
                            format: {},
                        },
                        {
                            segmentType: 'SelectionMarker',
                            format: {},
                            isSelected: true,
                        },
                    ],
                },
            ],
        });
    });

    it('No pending format', () => {
        const text: ContentModelText = {
            segmentType: 'Text',
            text: 'abc',
            format: {},
        };
        const marker: ContentModelSelectionMarker = {
            segmentType: 'SelectionMarker',
            isSelected: true,
            format: {},
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [text, marker],
            format: {},
        };
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [paragraph],
        };

        const formatContentModelSpy = jasmine.createSpy('formatContentModel');
        const editor = ({
            formatContentModel: formatContentModelSpy,
        } as any) as IEditor;

        spyOn(iterateSelections, 'iterateSelections').and.callFake((_, callback) => {
            callback([model], undefined, paragraph, [marker]);
            return false;
        });

        applyPendingFormat(editor, 'd', {});

        expect(model).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'abc',
                            format: {},
                        },
                        {
                            segmentType: 'SelectionMarker',
                            format: {},
                            isSelected: true,
                        },
                    ],
                },
            ],
        });
    });

    it('Selection is not collapsed', () => {
        const text: ContentModelText = {
            segmentType: 'Text',
            text: 'abc',
            format: {},
            isSelected: true,
        };
        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            segments: [text],
            format: {},
        };
        const model: ContentModelDocument = {
            blockGroupType: 'Document',
            blocks: [paragraph],
        };

        const formatContentModelSpy = jasmine
            .createSpy('formatContentModel')
            .and.callFake((callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                expect(options.apiName).toEqual('applyPendingFormat');
                callback(model, { newEntities: [], deletedEntities: [], newImages: [] });
            });

        const editor = ({
            formatContentModel: formatContentModelSpy,
        } as any) as IEditor;

        spyOn(iterateSelections, 'iterateSelections').and.callFake((_, callback) => {
            callback([model], undefined, paragraph, [text]);
            return false;
        });

        applyPendingFormat(editor, 'd', {
            fontSize: '10px',
        });

        expect(formatContentModelSpy).toHaveBeenCalledTimes(1);
        expect(model).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {},
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'abc',
                            format: {},
                            isSelected: true,
                        },
                    ],
                },
            ],
        });
    });

    it('Implicit paragraph', () => {
        const text = createText('test');
        const marker = createSelectionMarker();
        const paragraph = createParagraph(true /*isImplicit*/);
        const model = createContentModelDocument();

        paragraph.segments.push(text, marker);
        model.blocks.push(paragraph);

        const formatContentModelSpy = jasmine
            .createSpy('formatContentModel')
            .and.callFake((callback: ContentModelFormatter, options: FormatContentModelOptions) => {
                expect(options.apiName).toEqual('applyPendingFormat');
                callback(model, { newEntities: [], deletedEntities: [], newImages: [] });
            });

        const editor = ({
            formatContentModel: formatContentModelSpy,
        } as any) as IEditor;

        spyOn(iterateSelections, 'iterateSelections').and.callFake((_, callback) => {
            callback([model], undefined, paragraph, [marker]);
            return false;
        });
        spyOn(normalizeContentModel, 'normalizeContentModel').and.callThrough();

        applyPendingFormat(editor, 't', {
            fontSize: '10px',
        });

        expect(formatContentModelSpy).toHaveBeenCalledTimes(1);
        expect(model).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    format: {},
                    isImplicit: false,
                    segments: [
                        {
                            segmentType: 'Text',
                            text: 'tes',
                            format: {},
                        },
                        {
                            segmentType: 'Text',
                            text: 't',
                            format: {
                                fontSize: '10px',
                            },
                        },
                        {
                            segmentType: 'SelectionMarker',
                            format: {
                                fontSize: '10px',
                            },
                            isSelected: true,
                        },
                    ],
                },
            ],
        });

        expect(normalizeContentModel.normalizeContentModel).toHaveBeenCalled();
    });
});
