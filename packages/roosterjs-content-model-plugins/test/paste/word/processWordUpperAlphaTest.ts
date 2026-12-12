import { createDomToModelContext, domToContentModel } from 'roosterjs-content-model-dom';
import { processPastedContentFromWordDesktop } from '../../../lib/paste/WordDesktop/processPastedContentFromWordDesktop';
import { wordUpperAlphaClipboard } from '../e2e/htmlTemplates/wordUpperAlphaClipboard';
import type { DomToModelOption } from 'roosterjs-content-model-types';

describe('Word uppercase alphabetic numbering', () => {
    it('retains the uppercase numbering model without a level-text template', () => {
        const html = wordUpperAlphaClipboard.rawHtml!;
        const options: DomToModelOption = {};
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const fragment = document.createDocumentFragment();

        fragment.append(...Array.from(parsed.body.childNodes));
        processPastedContentFromWordDesktop(options, html);

        const model = domToContentModel(fragment, createDomToModelContext(undefined, options));
        const first = model.blocks[0];

        if (first.blockType == 'BlockGroup' && first.blockGroupType == 'ListItem') {
            expect(first.levels[0].listType).toBe('OL');
            expect(first.levels[0].dataset?.editingInfo).toBe('{"orderedStyleType":9}');
        } else {
            fail('Expected a converted Word ordered-list item');
        }
    });
});
