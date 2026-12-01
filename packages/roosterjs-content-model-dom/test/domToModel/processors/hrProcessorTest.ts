import { createContentModelDocument } from '../../../lib/modelApi/creators/createContentModelDocument';
import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { DomToModelContext } from 'roosterjs-content-model-types';
import { hrProcessor } from '../../../lib/domToModel/processors/hrProcessor';

describe('hrProcessor', () => {
    let context: DomToModelContext;

    beforeEach(() => {
        context = createDomToModelContext();
    });

    it('Regular HR', () => {
        const doc = createContentModelDocument();
        const hr = document.createElement('hr');

        hrProcessor(doc, hr, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Divider',
                    tagName: 'hr',
                    format: {},
                },
            ],
        });
    });

    it('HR with format', () => {
        const doc = createContentModelDocument();
        const hr = document.createElement('hr');

        hr.style.marginBottom = '20px';
        context.blockFormat = { marginTop: '10px' };

        hrProcessor(doc, hr, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Divider',
                    tagName: 'hr',
                    format: {
                        marginTop: '10px',
                        marginBottom: '20px',
                    },
                },
            ],
        });
    });

    it('caches the source element when caching is enabled', () => {
        const doc = createContentModelDocument();
        const hr = document.createElement('hr');
        context.allowCacheElement = true;

        hrProcessor(doc, hr, context);

        expect(doc.blocks[0].cachedElement).toBe(hr);
    });

    it('HR with selection', () => {
        const doc = createContentModelDocument();
        const hr = document.createElement('hr');

        context.isInSelection = true;

        hrProcessor(doc, hr, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Divider',
                    tagName: 'hr',
                    format: {},
                    isSelected: true,
                },
            ],
        });
    });

    it('HR with border-box dimensions', () => {
        const doc = createContentModelDocument();
        const hr = document.createElement('hr');
        hr.style.cssText = 'box-sizing:border-box;width:200px;height:4px';

        hrProcessor(doc, hr, context);

        expect(doc.blocks[0]).toEqual({
            blockType: 'Divider',
            tagName: 'hr',
            format: { useBorderBox: true, width: '200px', height: '4px' },
        });
    });

    it('HR with width, size and display', () => {
        const doc = createContentModelDocument();
        const hr = document.createElement('hr');

        hr.style.display = 'inline-block';
        hr.style.width = '98%';
        hr.size = '2';

        hrProcessor(doc, hr, context);

        expect(doc).toEqual({
            blockGroupType: 'Document',
            blocks: [
                {
                    blockType: 'Divider',
                    tagName: 'hr',
                    size: '2',
                    format: {
                        display: 'inline-block',
                        width: '98%',
                    },
                },
            ],
        });
    });
});
