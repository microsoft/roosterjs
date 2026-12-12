import { createDomToModelContext, domToContentModel } from 'roosterjs-content-model-dom';
import { processPastedContentFromWordDesktop } from '../../../lib/paste/WordDesktop/processPastedContentFromWordDesktop';
import type { DomToModelOption } from 'roosterjs-content-model-types';

describe('Word list-instance model conversion', () => {
    const item = (instance: string, level = 1) =>
        `<p style="mso-list:l0 level${level} ${instance}"><span style="mso-list:Ignore">1.</span>Item</p>`;

    function importItems(items: string) {
        const html =
            '<style>@list l0:level1 {mso-level-number-format:decimal;mso-level-start-at:1;}' +
            '@list l0:level2 {mso-level-number-format:decimal;mso-level-start-at:1;}</style>' +
            items;
        const fragment = document.createDocumentFragment();
        const div = document.createElement('div');
        const options: DomToModelOption = {};

        div.innerHTML = items;
        fragment.appendChild(div);
        processPastedContentFromWordDesktop(options, html);

        return domToContentModel(fragment, createDomToModelContext(undefined, options));
    }

    it('restarts an independent instance without interrupting same-instance continuation', () => {
        const model = importItems(item('lfo1') + item('lfo1') + item('lfo2'));

        expect(model.blocks.length).toBe(3);
        model.blocks.forEach((block, index) => {
            if (block.blockType == 'BlockGroup' && block.blockGroupType == 'ListItem') {
                expect(block.levels[0].format.startNumberOverride).toBe([1, undefined, 1][index]);
            } else {
                fail('Expected a converted Word list item');
            }
        });
    });

    it('does not continue the cached numbering of another instance after a paragraph', () => {
        const model = importItems(item('lfo1') + '<p>Separator</p>' + item('lfo2'));
        const restarted = model.blocks[2];

        if (restarted.blockType == 'BlockGroup' && restarted.blockGroupType == 'ListItem') {
            expect(restarted.levels.length).toBe(1);
            expect(restarted.levels[0].format.startNumberOverride).toBe(1);
        } else {
            fail('Expected a restarted Word list item');
        }
    });
});
