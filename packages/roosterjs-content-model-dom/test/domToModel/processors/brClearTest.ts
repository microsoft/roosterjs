import { brProcessor } from '../../../lib/domToModel/processors/brProcessor';
import { contentModelToDom } from '../../../lib/modelToDom/contentModelToDom';
import { createContentModelDocument } from '../../../lib/modelApi/creators/createContentModelDocument';
import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { domToContentModel } from '../../../lib/domToModel/domToContentModel';

describe('BR clearing DOM model contract', () => {
    [
        ['all', '', 'both'],
        ['left', '', 'left'],
        ['right', '', 'right'],
        ['none', '', 'none'],
        ['all', 'none', 'none'],
        ['none', 'both', 'both'],
        ['invalid', '', ''],
    ].forEach(([attribute, css, expected]) => {
        it(`preserves clear=${attribute} CSS=${css} without leaking to following text`, () => {
            const model = createContentModelDocument();
            const context = createDomToModelContext();
            const br = document.createElement('br');
            br.setAttribute('clear', attribute);
            br.style.clear = css;
            brProcessor(model, br, context);
            expect(context.segmentFormat).toEqual({});
            const root = document.createElement('div');
            contentModelToDom(document, root, model, createModelToDomContext());
            expect(root.querySelector('br')!.style.clear).toBe(expected);
            const roundtrip = domToContentModel(root, createDomToModelContext());
            expect(roundtrip.blocks).toEqual(model.blocks);
        });
    });
});
