import { createDomToModelContext, domToContentModel } from 'roosterjs-content-model-dom';
import { processPastedContentFromWordDesktop } from '../../../lib/paste/WordDesktop/processPastedContentFromWordDesktop';
import { wordHangingIndentClipboard } from '../e2e/htmlTemplates/wordHangingIndentClipboard';
import type { DomToModelOption } from 'roosterjs-content-model-types';

describe('Word hanging paragraph model', () => {
    it('keeps negative text-indent on ordinary headings and fallback paragraphs', () => {
        const html = wordHangingIndentClipboard.rawHtml!;
        const options: DomToModelOption = {};
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const fragment = document.createDocumentFragment();

        fragment.append(...Array.from(parsed.body.childNodes));
        processPastedContentFromWordDesktop(options, html);

        const model = domToContentModel(fragment, createDomToModelContext(undefined, options));
        const indents: (string | undefined)[] = [];

        model.blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                indents.push(block.format.textIndent);
            }
        });

        expect(indents).toEqual(['-24px', '-12px', '-24px']);
    });
});
