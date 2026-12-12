import { DisplayFormat } from 'roosterjs-content-model-types';
import { pasteDisplayFormatParser } from '../../lib/override/pasteDisplayFormatParser';
import { createModelFromHtml } from '../../lib/command/createModelFromHtml/createModelFromHtml';
import { contentModelToDom, createModelToDomContext } from 'roosterjs-content-model-dom';

describe('pasteDisplayFormatParser', () => {
    it('no display', () => {
        const div = document.createElement('div');
        const format: DisplayFormat = {};
        const context: any = {};

        pasteDisplayFormatParser(format, div, context, {});

        expect(format).toEqual({});
    });

    it('display: block', () => {
        const div = document.createElement('div');

        div.style.display = 'block';

        const format: DisplayFormat = {};
        const context: any = {};

        pasteDisplayFormatParser(format, div, context, {});

        expect(format).toEqual({
            display: 'block',
        });
    });

    it('display: inline', () => {
        const div = document.createElement('div');

        div.style.display = 'inline';

        const format: DisplayFormat = {};
        const context: any = {};

        pasteDisplayFormatParser(format, div, context, {});

        expect(format).toEqual({
            display: 'inline',
        });
    });

    it('display: flex', () => {
        const div = document.createElement('div');

        div.style.display = 'flex';

        const format: DisplayFormat = {};
        const context: any = {};

        pasteDisplayFormatParser(format, div, context, {});

        expect(format).toEqual({});
    });

    function convert(
        html: string,
        options: Parameters<typeof createModelFromHtml>[1] = {
            processNonVisibleElements: true,
        }
    ) {
        const model = createModelFromHtml(html, options);
        const root = document.createElement('div');
        contentModelToDom(document, root, model, createModelToDomContext());
        return root;
    }

    it('retains the default opt-out policy for hidden inline elements', () => {
        const root = convert('<p>Before<span style="display:none">Hidden</span>After</p>', {});
        expect(root.textContent).toBe('BeforeAfter');
    });

    it('rejects invalid sanitizer output rather than restoring hidden CSS or mso-hide', () => {
        const root = convert(
            '<p><span style="display:none;mso-hide:all">Hidden</span></p>' +
                '<table><tr style="display:none"><td>Row</td></tr></table>',
            {
                processNonVisibleElements: true,
                styleSanitizers: { display: () => 'none;color:red' },
            }
        );
        expect(root.textContent).toContain('Hidden');
        expect(root.querySelector('[style*="display"]')).toBeNull();
        expect(root.querySelector('[style*="color"]')).toBeNull();
    });

    it('does not manufacture hidden formatting for absent display', () => {
        const root = convert(
            '<p><span style="mso-hide:all">Visible</span></p><table><tr><td>Row</td></tr></table>',
            {
                processNonVisibleElements: true,
                styleSanitizers: { display: () => 'none' },
            }
        );
        expect(root.textContent).toContain('Visible');
        expect(root.querySelector('[style*="display"]')).toBeNull();
    });

    it('keeps a transformed hidden ancestor effective over visible nested display', () => {
        const root = convert(
            '<p><span style="display:inline">Hidden <b style="display:inline-block">nested</b>' +
                '</span>Visible</p>',
            {
                processNonVisibleElements: true,
                styleSanitizers: {
                    display: (value, tag) => (tag == 'span' ? 'none' : value),
                },
            }
        );
        expect(root.textContent).toBe('Hidden nestedVisible');
        expect(
            Array.from(root.querySelectorAll('span[style*="display: none"]')).map(
                span => span.textContent
            )
        ).toEqual(['Hidden nested']);
        expect(root.lastElementChild!.lastChild!.textContent).toBe('Visible');
    });
});
