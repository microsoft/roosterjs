import { createDomToModelContext, domToContentModel } from 'roosterjs-content-model-dom';
import { processPastedContentFromWordDesktop } from '../../../lib/paste/WordDesktop/processPastedContentFromWordDesktop';
import type { DomToModelOption } from 'roosterjs-content-model-types';

describe('Word list fallback', () => {
    function importHtml(html: string) {
        const fragment = document.createDocumentFragment();
        const div = document.createElement('div');
        const options: DomToModelOption = {};

        div.innerHTML = html;
        fragment.appendChild(div);
        processPastedContentFromWordDesktop(options, html);

        return domToContentModel(fragment, createDomToModelContext(undefined, options));
    }

    ['A.', 'IV.', '1.2.3', '0.', '9007199254740992.'].forEach(marker => {
        it('preserves the supplied ' + marker + ' marker without a list definition', () => {
            const model = importHtml(
                '<p style="mso-list:l7 level1 lfo7"><span style="mso-list:Ignore">' +
                    marker +
                    ' </span>Item</p>'
            );
            const paragraph = model.blocks[0];

            expect(paragraph.blockType).toBe('Paragraph');

            if (paragraph.blockType == 'Paragraph') {
                expect(
                    paragraph.segments
                        .map(segment => (segment.segmentType == 'Text' ? segment.text : ''))
                        .join('')
                ).toBe(marker + ' Item');
            }
        });
    });

    it('uses supplied decimal starts and discontinuities without definitions', () => {
        const model = importHtml(
            [3, 4, 7]
                .map(
                    number =>
                        '<p style="mso-list:l7 level1 lfo7"><span style="mso-list:Ignore">' +
                        number +
                        '. </span>Item</p>'
                )
                .join('')
        );

        expect(model.blocks.length).toBe(3);
        model.blocks.forEach((block, index) => {
            expect(block.blockType).toBe('BlockGroup');

            if (block.blockType == 'BlockGroup' && block.blockGroupType == 'ListItem') {
                expect(block.levels[0].format.startNumberOverride).toBe([3, undefined, 7][index]);
            }
        });
    });

    it('preserves a nested marker and its formatting', () => {
        const model = importHtml(
            '<p style="mso-list:l7 level1 lfo7"><span><span style="mso-list:Ignore">' +
                '<b>IV.</b> </span></span>Item</p>'
        );
        const paragraph = model.blocks[0];

        expect(paragraph.blockType).toBe('Paragraph');

        if (paragraph.blockType == 'Paragraph') {
            expect(paragraph.segments[0]).toEqual(
                jasmine.objectContaining({
                    segmentType: 'Text',
                    text: 'IV.',
                    format: jasmine.objectContaining({ fontWeight: 'bold' }),
                })
            );
        }
    });

    it('keeps native numbering when an LI itself has incomplete Word metadata', () => {
        const model = importHtml(
            '<ol start="3"><li style="mso-list:l7 level1 lfo7">' +
                '<span style="mso-list:Ignore">3. </span>Native</li></ol>'
        );
        const item = model.blocks[0];

        expect(item.blockType).toBe('BlockGroup');

        if (item.blockType == 'BlockGroup' && item.blockGroupType == 'ListItem') {
            expect(item.levels[0].format.startNumberOverride).toBe(3);
            const paragraph = item.blocks[0];

            if (paragraph.blockType == 'Paragraph') {
                expect(paragraph.segments).toEqual([
                    jasmine.objectContaining({ segmentType: 'Text', text: 'Native' }),
                ]);
            } else {
                fail('Expected a native list paragraph');
            }
        }
    });

    it('does not preserve presentation markers in a nested native list', () => {
        const model = importHtml(
            '<div style="mso-list:l7 level1 lfo7"><span style="mso-list:Ignore">A. </span>' +
                'Fallback<ol><li><span style="mso-list:Ignore">1. </span>Native</li></ol></div>'
        );
        const list = model.blocks.find(
            block => block.blockType == 'BlockGroup' && block.blockGroupType == 'ListItem'
        );

        expect(model.blocks[0].blockType).toBe('Paragraph');
        expect(list).toBeDefined();

        if (list?.blockType == 'BlockGroup' && list.blockGroupType == 'ListItem') {
            const paragraph = list.blocks[0];

            if (paragraph.blockType == 'Paragraph') {
                expect(paragraph.segments).toEqual([
                    jasmine.objectContaining({ segmentType: 'Text', text: 'Native' }),
                ]);
            } else {
                fail('Expected a native list paragraph');
            }
        }
    });
});
