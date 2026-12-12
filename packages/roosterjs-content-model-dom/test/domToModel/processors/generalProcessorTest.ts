import * as createGeneralBlock from '../../../lib/modelApi/creators/createGeneralBlock';
import * as createGeneralSegment from '../../../lib/modelApi/creators/createGeneralSegment';
import { childProcessor as originalChildProcessor } from '../../../lib/domToModel/processors/childProcessor';
import { createContentModelDocument } from '../../../lib/modelApi/creators/createContentModelDocument';
import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { generalProcessor } from '../../../lib/domToModel/processors/generalProcessor';
import {
    DomIndexer,
    ContentModelBlockFormat,
    ContentModelGeneralBlock,
    ContentModelGeneralSegment,
    ContentModelParagraph,
    DomToModelContext,
    ElementProcessor,
} from 'roosterjs-content-model-types';

describe('generalProcessor', () => {
    let context: DomToModelContext;
    let childProcessor: jasmine.Spy<ElementProcessor<ParentNode>>;

    beforeEach(() => {
        childProcessor = jasmine.createSpy();
        context = createDomToModelContext(undefined, {
            processorOverride: {
                child: childProcessor,
            },
        });
    });

    ['ruby', 'rt', 'rp', 'span', 'div'].forEach(tag => {
        it('scopes paragraph and run formatting inside a general ' + tag, () => {
            const doc = createContentModelDocument();
            const element = document.createElement(tag);
            const blockFormat: ContentModelBlockFormat = {
                lineHeight: '150%',
                textAlign: 'center',
            };
            const segmentFormat = { fontSize: '32px', textColor: 'navy' };
            context.blockFormat = blockFormat;
            context.segmentFormat = segmentFormat;
            element.textContent = 'content';
            childProcessor.and.callFake(originalChildProcessor);

            generalProcessor(doc, element, context);

            const block = doc.blocks[0];
            const general = block.blockType == 'Paragraph' ? block.segments[0] : block;
            if (
                !('blockType' in general) ||
                general.blockType != 'BlockGroup' ||
                general.blockGroupType != 'General'
            ) {
                throw new Error('Expected a general element');
            }
            const paragraph = general.blocks[0];
            expect(paragraph).toEqual(
                jasmine.objectContaining({
                    blockType: 'Paragraph',
                    isImplicit: true,
                    format: tag == 'span' ? blockFormat : {},
                    segments: [{ segmentType: 'Text', text: 'content', format: {} }],
                })
            );
            if (block.blockType == 'Paragraph') {
                expect(general.format).toEqual(segmentFormat);
            }
            expect(context.blockFormat).toBe(blockFormat);
            expect(context.segmentFormat).toBe(segmentFormat);
        });
    });

    it('Process a DIV element', () => {
        const doc = createContentModelDocument();
        const div = document.createElement('div');
        const block: ContentModelGeneralBlock = {
            blockType: 'BlockGroup',
            blockGroupType: 'General',
            element: div,
            blocks: [],
            format: {},
        };

        spyOn(createGeneralBlock, 'createGeneralBlock').and.returnValue(block);
        generalProcessor(doc, div, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [block],
        });
        expect(createGeneralBlock.createGeneralBlock).toHaveBeenCalledTimes(1);
        expect(createGeneralBlock.createGeneralBlock).toHaveBeenCalledWith(div);
        expect(childProcessor).toHaveBeenCalledTimes(1);
        expect(childProcessor).toHaveBeenCalledWith(block, div, context);
    });

    it('Process a DIV element with color', () => {
        const doc = createContentModelDocument();
        const div = document.createElement('div');

        div.style.color = 'red';
        div.style.backgroundColor = 'green';

        generalProcessor(doc, div, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'BlockGroup',
                    blockGroupType: 'General',
                    element: div,
                    blocks: [],
                    format: {
                        textColor: 'red',
                        backgroundColor: 'green',
                    },
                },
            ],
        });
    });

    it('Process a SPAN element', () => {
        const doc = createContentModelDocument();
        const span = document.createElement('span');
        const segment: ContentModelGeneralSegment = {
            segmentType: 'General',
            blockType: 'BlockGroup',
            blockGroupType: 'General',
            element: span,
            blocks: [],
            format: {},
        };

        spyOn(createGeneralSegment, 'createGeneralSegment').and.returnValue(segment);

        generalProcessor(doc, span, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    isImplicit: true,
                    segments: [segment],
                    format: {},
                },
            ],
        });
        expect(createGeneralSegment.createGeneralSegment).toHaveBeenCalledTimes(1);
        expect(createGeneralSegment.createGeneralSegment).toHaveBeenCalledWith(span, {});
        expect(childProcessor).toHaveBeenCalledTimes(1);
        expect(childProcessor).toHaveBeenCalledWith(segment, span, context);
    });

    it('Process a SPAN element with color', () => {
        const doc = createContentModelDocument();
        const span = document.createElement('span');

        span.style.color = 'red';
        span.style.backgroundColor = 'green';

        generalProcessor(doc, span, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    isImplicit: true,
                    format: {},
                    segments: [
                        {
                            segmentType: 'General',
                            blockType: 'BlockGroup',
                            blockGroupType: 'General',
                            element: span,
                            blocks: [],
                            format: {
                                textColor: 'red',
                                backgroundColor: 'green',
                            },
                        },
                    ],
                },
            ],
        });
    });

    it('Process a SPAN element with format', () => {
        const doc = createContentModelDocument();
        const span = document.createElement('span');
        context.segmentFormat = { a: 'b' } as any;

        generalProcessor(doc, span, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    isImplicit: true,
                    segments: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'General',
                            segmentType: 'General',
                            format: { a: 'b' } as any,
                            blocks: [],
                            element: span,
                        },
                    ],
                    format: {},
                },
            ],
        });
    });

    it('Process a SPAN element with link format', () => {
        const doc = createContentModelDocument();
        const span = document.createElement('span');
        context.link = {
            format: { href: '/test' },
            dataset: {},
        };

        generalProcessor(doc, span, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    isImplicit: true,
                    segments: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'General',
                            segmentType: 'General',
                            format: {},
                            link: { format: { href: '/test' }, dataset: {} },
                            blocks: [],
                            element: span,
                        },
                    ],
                    format: {},
                },
            ],
        });
    });

    it('Process a SPAN element with partial selection 1', () => {
        const doc = createContentModelDocument();
        const span = document.createElement('span');
        const text = document.createTextNode('test');

        span.appendChild(text);
        context.selection = {
            type: 'range',
            range: {
                startContainer: text,
                startOffset: 1,
                endContainer: text,
                endOffset: 3,
                collapsed: false,
            } as any,
            isReverted: false,
        };

        childProcessor.and.callFake(originalChildProcessor);

        generalProcessor(doc, span, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    isImplicit: true,
                    segments: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'General',
                            segmentType: 'General',
                            format: {},
                            blocks: [
                                {
                                    blockType: 'Paragraph',
                                    segments: [
                                        {
                                            segmentType: 'Text',
                                            text: 't',
                                            format: {},
                                        },
                                        {
                                            segmentType: 'Text',
                                            text: 'es',
                                            format: {},
                                            isSelected: true,
                                        },
                                        {
                                            segmentType: 'Text',
                                            text: 't',
                                            format: {},
                                        },
                                    ],
                                    format: {},
                                    isImplicit: true,
                                },
                            ],
                            element: span,
                        },
                    ],
                    format: {},
                },
            ],
        });
    });

    it('Process a SPAN element with partial selection 2 - already in selection', () => {
        const doc = createContentModelDocument();
        const span = document.createElement('span');
        const text = document.createTextNode('test');

        span.appendChild(text);
        context.selection = {
            type: 'range',
            range: {
                startContainer: text,
                startOffset: 1,
                endContainer: text,
                endOffset: 3,
                collapsed: false,
            } as any,
            isReverted: false,
        };
        context.isInSelection = true;

        childProcessor.and.callFake(originalChildProcessor);

        generalProcessor(doc, span, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    isImplicit: true,
                    segments: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'General',
                            segmentType: 'General',
                            format: {},
                            blocks: [
                                {
                                    blockType: 'Paragraph',
                                    segments: [
                                        {
                                            segmentType: 'Text',
                                            text: 't',
                                            format: {},
                                            isSelected: true,
                                        },
                                        {
                                            segmentType: 'Text',
                                            text: 'es',
                                            format: {},
                                            isSelected: true,
                                        },
                                        {
                                            segmentType: 'Text',
                                            text: 't',
                                            format: {},
                                        },
                                    ],
                                    format: {},
                                    isImplicit: true,
                                },
                            ],
                            element: span,
                        },
                    ],
                    format: {},
                },
            ],
        });
    });

    it('Process a SPAN element with full selection', () => {
        const doc = createContentModelDocument();
        const span = document.createElement('span');

        context.isInSelection = true;

        generalProcessor(doc, span, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Paragraph',
                    isImplicit: true,
                    segments: [
                        {
                            blockType: 'BlockGroup',
                            blockGroupType: 'General',
                            segmentType: 'General',
                            format: {},
                            blocks: [],
                            element: span,
                            isSelected: true,
                        },
                    ],
                    format: {},
                },
            ],
        });
    });

    it('Process a SPAN element with domIndexer', () => {
        const doc = createContentModelDocument();
        const span = document.createElement('span');
        const segment: ContentModelGeneralSegment = {
            segmentType: 'General',
            blockType: 'BlockGroup',
            blockGroupType: 'General',
            element: span,
            blocks: [],
            format: {},
        };

        spyOn(createGeneralSegment, 'createGeneralSegment').and.returnValue(segment);

        const onSegmentSpy = jasmine.createSpy('onSegment');
        const domIndexer: DomIndexer = {
            onParagraph: null!,
            onSegment: onSegmentSpy,
            onTable: null!,
            reconcileSelection: null!,
            reconcileChildList: null!,
            onBlockEntity: null!,
            reconcileElementId: null!,
            reconcileImageAttribute: null!,
            onMergeText: null!,
            clearIndex: null!,
        };

        context.domIndexer = domIndexer;

        const paragraph: ContentModelParagraph = {
            blockType: 'Paragraph',
            isImplicit: true,
            segments: [segment],
            format: {},
        };

        generalProcessor(doc, span, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [paragraph],
        });

        expect(createGeneralSegment.createGeneralSegment).toHaveBeenCalledTimes(1);
        expect(createGeneralSegment.createGeneralSegment).toHaveBeenCalledWith(span, {});
        expect(childProcessor).toHaveBeenCalledTimes(1);
        expect(childProcessor).toHaveBeenCalledWith(segment, span, context);
        expect(onSegmentSpy).toHaveBeenCalledWith(span, paragraph, [segment]);
    });
});
