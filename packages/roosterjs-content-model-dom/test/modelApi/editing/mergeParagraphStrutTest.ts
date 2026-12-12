import { mergeModel } from '../../../lib/modelApi/editing/mergeModel';
import {
    createContentModelDocument,
    createParagraph,
    createParagraphDecorator,
    createSelectionMarker,
    createText,
} from 'roosterjs-content-model-dom';
import type { ContentModelParagraph, MergeModelOption } from 'roosterjs-content-model-types';

describe('mergeModel paragraph font strut', () => {
    const modes: NonNullable<MergeModelOption['mergeFormat']>[] = [
        'none',
        'mergeAll',
        'preferSource',
        'preferTarget',
        'keepSourceEmphasisFormat',
    ];

    modes.forEach(mergeFormat => {
        it('preserves the paragraph font with ' + mergeFormat, () => {
            const target = createContentModelDocument();
            const source = createContentModelDocument();
            const targetFormat = { fontFamily: 'Calibri', fontSize: '14px' };
            const paragraph = createParagraph(false, {}, targetFormat);
            const marker = createSelectionMarker(targetFormat);
            const first = createParagraph();
            const interior = createParagraph(
                false,
                { lineHeight: '48pt' },
                { fontFamily: 'Arial', fontSize: '24pt' },
                createParagraphDecorator('p')
            );
            const tail = createText('Target suffix', targetFormat);
            paragraph.segments.push(createText('Target prefix', targetFormat), marker, tail);
            target.blocks.push(paragraph);
            first.segments.push(createText('First fragment'));
            interior.segments.push(
                createText('Small run', { fontFamily: 'Courier New', fontSize: '9pt' })
            );
            source.blocks.push(first, interior);

            const result = mergeModel(target, source, undefined, {
                mergeFormat,
                addParagraphAfterMergedContent: true,
            });
            const pasted = target.blocks[1] as ContentModelParagraph;
            const preferTarget =
                mergeFormat == 'preferTarget' || mergeFormat == 'keepSourceEmphasisFormat';
            expect(pasted.segmentFormat).toEqual(
                preferTarget ? targetFormat : { fontFamily: 'Arial', fontSize: '24pt' }
            );
            expect(pasted.segmentFormat).not.toBe(interior.segmentFormat);
            expect(pasted.format.lineHeight).toBe('48pt');
            expect(pasted.segments[0].format).toEqual(
                preferTarget ? targetFormat : { fontFamily: 'Courier New', fontSize: '9pt' }
            );
            expect(result?.paragraph.segmentFormat).toEqual(targetFormat);
            expect(result?.paragraph.segments).toContain(tail);
            expect(result?.marker).toBe(marker);
            expect(paragraph.segments[0].format).toEqual(targetFormat);
        });
    });

    it('does not leak a source strut into a following paragraph without one', () => {
        const target = createContentModelDocument();
        const source = createContentModelDocument();
        const paragraph = createParagraph();
        paragraph.segments.push(createSelectionMarker());
        target.blocks.push(paragraph);
        const first = createParagraph();
        first.segments.push(createText('Guard'));
        const styled = createParagraph(
            false,
            {},
            { fontFamily: 'Arial', fontSize: '24pt' },
            createParagraphDecorator('p')
        );
        styled.segments.push(createText('Styled', { fontSize: '9pt' }));
        const unstyled = createParagraph(false, {}, undefined, createParagraphDecorator('p'));
        unstyled.segments.push(createText('Unstyled'));
        source.blocks.push(first, styled, unstyled);

        mergeModel(target, source, undefined, { mergeFormat: 'none' });

        expect((target.blocks[2] as ContentModelParagraph).segmentFormat).toBeUndefined();
        expect((target.blocks[2] as ContentModelParagraph).segments[0].format).toEqual({});
    });

    it('does not impose a first source paragraph font on a partial target paragraph', () => {
        const target = createContentModelDocument();
        const source = createContentModelDocument();
        const paragraph = createParagraph(false, {}, { fontSize: '14px' });
        const marker = createSelectionMarker({ fontSize: '14px' });
        paragraph.segments.push(createText('Prefix', { fontSize: '14px' }), marker);
        target.blocks.push(paragraph);
        const fragment = createParagraph(
            false,
            {},
            { fontSize: '24pt' },
            createParagraphDecorator('p')
        );
        fragment.segments.push(createText('Fragment', { fontSize: '9pt' }));
        source.blocks.push(fragment);

        mergeModel(target, source, undefined, { mergeFormat: 'none' });

        expect(paragraph.segmentFormat).toBeUndefined();
        expect(paragraph.segments[0].format.fontSize).toBe('14px');
        expect(paragraph.segments[1].format.fontSize).toBe('9pt');
    });
});
