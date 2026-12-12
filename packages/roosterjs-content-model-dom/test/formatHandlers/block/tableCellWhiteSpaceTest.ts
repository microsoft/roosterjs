import { contentModelToDom } from '../../../lib/modelToDom/contentModelToDom';
import { createDomToModelContext } from '../../../lib/domToModel/context/createDomToModelContext';
import { createModelToDomContext } from '../../../lib/modelToDom/context/createModelToDomContext';
import { domToContentModel } from '../../../lib/domToModel/domToContentModel';
import { whiteSpaceFormatHandler } from '../../../lib/formatHandlers/block/whiteSpaceFormatHandler';
import type { WhiteSpaceFormat } from 'roosterjs-content-model-types';

describe('Table cell white space', () => {
    ['td', 'th'].forEach(tag => {
        ['', 'false'].forEach(value => {
            it('parses the boolean nowrap attribute on ' + tag + ' with value ' + value, () => {
                const cell = document.createElement(tag);
                const format: WhiteSpaceFormat = {};
                cell.setAttribute('nowrap', value);

                whiteSpaceFormatHandler.parse(format, cell, createDomToModelContext(), {});

                expect(format).toEqual({ whiteSpace: 'nowrap' });
            });
        });

        it('lets inline normal override legacy and inherited nowrap on ' + tag, () => {
            const cell = document.createElement(tag);
            const format: WhiteSpaceFormat = { whiteSpace: 'nowrap' };
            cell.setAttribute('nowrap', '');
            cell.style.whiteSpace = 'normal';

            whiteSpaceFormatHandler.parse(format, cell, createDomToModelContext(), {});

            expect(format).toEqual({ whiteSpace: 'normal' });
        });

        it('prefers default CSS over the legacy attribute on ' + tag, () => {
            const cell = document.createElement(tag);
            const format: WhiteSpaceFormat = {};
            cell.setAttribute('nowrap', '');

            whiteSpaceFormatHandler.parse(format, cell, createDomToModelContext(), {
                whiteSpace: 'pre-wrap',
            });

            expect(format).toEqual({ whiteSpace: 'pre-wrap' });
        });

        it('prefers inline CSS over default CSS and the attribute on ' + tag, () => {
            const cell = document.createElement(tag);
            const format: WhiteSpaceFormat = {};
            cell.setAttribute('nowrap', '');
            cell.style.whiteSpace = 'pre';

            whiteSpaceFormatHandler.parse(format, cell, createDomToModelContext(), {
                whiteSpace: 'normal',
            });

            expect(format).toEqual({ whiteSpace: 'pre' });
        });

        it('roundtrips ' + tag + ' nowrap through the existing cell format', () => {
            const source = document.createElement('div');
            const target = document.createElement('div');
            source.innerHTML = `<table><tr><${tag} nowrap>one two three</${tag}></tr></table>`;

            const model = domToContentModel(source, createDomToModelContext());
            const table = model.blocks[0];
            expect(table.blockType).toBe('Table');
            if (table.blockType == 'Table') {
                expect(table.rows[0].cells[0].format.whiteSpace).toBe('nowrap');
                expect(table.rows[0].cells[0].isHeader).toBe(tag == 'th');
            }

            contentModelToDom(document, target, model, createModelToDomContext());
            expect(target.querySelector<HTMLElement>(tag)!.style.whiteSpace).toBe('nowrap');
            expect(target.textContent).toBe('one two three');
        });
    });

    it('does not interpret nowrap on non-cell elements', () => {
        const div = document.createElement('div');
        const format: WhiteSpaceFormat = {};
        div.setAttribute('nowrap', '');

        whiteSpaceFormatHandler.parse(format, div, createDomToModelContext(), {});

        expect(format).toEqual({});
    });
});
