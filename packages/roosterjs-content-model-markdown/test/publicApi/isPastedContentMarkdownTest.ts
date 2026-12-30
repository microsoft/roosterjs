import { ClipboardData, DOMCreator, IEditor } from 'roosterjs-content-model-types';
import { isPastedContentMarkdown } from '../../lib/publicApi/isPastedContentMarkdown';

describe('isPastedContentMarkdown', () => {
    let doc: Document;
    let trustedHTMLHandler: DOMCreator;
    let editor: IEditor;

    beforeEach(() => {
        doc = document.implementation.createHTMLDocument('test');
        trustedHTMLHandler = {
            htmlToDOM: (html: string) => new DOMParser().parseFromString(html, 'text/html'),
        };
        editor = ({
            getDocument: () => doc,
            getDOMCreator: () => trustedHTMLHandler,
        } as unknown) as IEditor;
    });

    function runTest(clipboardData: Partial<ClipboardData>, expected: boolean) {
        const result = isPastedContentMarkdown(editor, clipboardData as ClipboardData);
        expect(result).toBe(expected);
    }

    it('should return false when text is undefined', () => {
        runTest({ text: undefined as any, rawHtml: '<p># Hello</p>' }, false);
    });

    it('should return false when text is empty string', () => {
        runTest({ text: '', rawHtml: '<p># Hello</p>' }, false);
    });

    it('should return false when text contains only whitespace', () => {
        runTest({ text: '   \n\t  ', rawHtml: '<p>foo</p>' }, false);
    });

    it('should return false when text contains no markdown patterns', () => {
        runTest({ text: 'just plain text', rawHtml: '<p>just plain text</p>' }, false);
    });

    it('should return true when text exists and rawHtml is undefined', () => {
        runTest({ text: '# Hello', rawHtml: undefined }, true);
    });

    it('should return true when text exists and rawHtml is empty string', () => {
        runTest({ text: '# Hello', rawHtml: '' }, true);
    });

    it('should return true when rawHtml is a thin <p> wrapper of the same plain text', () => {
        runTest({ text: '# Hello world', rawHtml: '<p># Hello world</p>' }, true);
    });

    it('should return true when rawHtml is a thin <div> wrapper of the same plain text', () => {
        runTest({ text: '- item 1', rawHtml: '<div>- item 1</div>' }, true);
    });

    it('should return true when rawHtml is a <span> wrapper of the same plain text', () => {
        runTest({ text: '**bold**', rawHtml: '<span>**bold**</span>' }, true);
    });

    it('should return true when rawHtml uses nested allowed wrapper tags', () => {
        runTest(
            {
                text: '# line1 line2',
                rawHtml: '<div><p># line1<br/>line2</p></div>',
            },
            true
        );
    });

    it('should ignore whitespace differences when comparing text content', () => {
        runTest(
            {
                text: '# Hello   world',
                rawHtml: '<p># Hello world</p>',
            },
            true
        );
    });

    it('should return true when wrapper element has only a style attribute', () => {
        runTest(
            {
                text: '# Hello',
                rawHtml: '<p style="color:red"># Hello</p>',
            },
            true
        );
    });

    it('should return true when wrapper element has only a class attribute', () => {
        runTest(
            {
                text: '# Hello',
                rawHtml: '<p class="md"># Hello</p>',
            },
            true
        );
    });

    it('should return false when wrapper element has a non-style/non-class attribute', () => {
        runTest(
            {
                text: '# Hello',
                rawHtml: '<p id="x"># Hello</p>',
            },
            false
        );
    });

    it('should return false when rawHtml contains a non-thin-wrapper tag (e.g. <strong>)', () => {
        runTest(
            {
                text: '**bold text**',
                rawHtml: '<p><strong>**bold text**</strong></p>',
            },
            false
        );
    });

    it('should return false when rawHtml contains a heading tag', () => {
        runTest(
            {
                text: '# Hello',
                rawHtml: '<h1># Hello</h1>',
            },
            false
        );
    });

    it('should return false when rawHtml contains a list element', () => {
        runTest(
            {
                text: '- item',
                rawHtml: '<ul><li>- item</li></ul>',
            },
            false
        );
    });

    it('should return false when rawHtml contains an anchor tag', () => {
        runTest(
            {
                text: '[link](url)',
                rawHtml: '<p><a href="x">[link](url)</a></p>',
            },
            false
        );
    });

    it('should return false when html text content does not match plain text', () => {
        runTest(
            {
                text: '# Hello',
                rawHtml: '<p>Goodbye</p>',
            },
            false
        );
    });

    it('should return false when html text content has extra characters not in plain text', () => {
        runTest(
            {
                text: '# Hello',
                rawHtml: '<p># Hello world</p>',
            },
            false
        );
    });

    it('should return true when rawHtml has multiple thin wrappers matching the text', () => {
        runTest(
            {
                text: '# foo bar',
                rawHtml: '<div><p># foo</p><p>bar</p></div>',
            },
            true
        );
    });

    it('should return true when <br> is used inside thin wrappers', () => {
        runTest(
            {
                text: '# foo bar',
                rawHtml: '<p># foo<br/>bar</p>',
            },
            true
        );
    });

    it('should use the editor-provided trustedHTMLHandler to parse rawHtml', () => {
        const spyDom = new DOMParser().parseFromString('<p># Hello</p>', 'text/html');
        const handler: DOMCreator = {
            htmlToDOM: jasmine.createSpy('htmlToDOM').and.returnValue(spyDom),
        };
        const editorWithSpy = ({
            getDocument: () => doc,
            getDOMCreator: () => handler,
        } as unknown) as IEditor;

        const result = isPastedContentMarkdown(editorWithSpy, {
            text: '# Hello',
            rawHtml: '<p># Hello</p>',
        } as ClipboardData);

        expect(handler.htmlToDOM).toHaveBeenCalledWith('<p># Hello</p>');
        expect(result).toBe(true);
    });

    it('should return false when trustedHTMLHandler returns a document with no body', () => {
        const handler: DOMCreator = {
            htmlToDOM: () => ({} as Document),
        };
        const editorWithEmpty = ({
            getDocument: () => doc,
            getDOMCreator: () => handler,
        } as unknown) as IEditor;

        // A document with no body has no content to match the non-empty plain text
        const result = isPastedContentMarkdown(editorWithEmpty, {
            text: '# Hello',
            rawHtml: '<p># Hello</p>',
        } as ClipboardData);

        expect(result).toBe(false);
    });

    describe('parsed document', () => {
        let parsedDoc: Document | undefined;
        let parsedNodes: Node[];
        let editorWithLiveDocument: IEditor;

        beforeEach(() => {
            parsedDoc = undefined;
            parsedNodes = [];
            editorWithLiveDocument = ({
                getDocument: () => document,
                getDOMCreator: () => ({
                    htmlToDOM: (html: string) => {
                        const result = new DOMParser().parseFromString(html, 'text/html');
                        const walker = result.createTreeWalker(result.body);

                        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                            parsedNodes.push(node);
                        }

                        parsedDoc = result;
                        return result;
                    },
                }),
            } as unknown) as IEditor;
        });

        function runParsedDocumentTest(text: string, rawHtml: string, expected: boolean) {
            const result = isPastedContentMarkdown(editorWithLiveDocument, {
                text,
                rawHtml,
            } as ClipboardData);

            expect(result).toBe(expected);
            expect(parsedNodes.length).toBeGreaterThan(0);
            expect(
                parsedNodes
                    .filter(node => node.ownerDocument !== parsedDoc)
                    .map(node => node.nodeName)
            ).toEqual([]);
            expect(parsedDoc?.body.innerHTML).toBe(rawHtml);
        }

        it('should keep parsed nodes in the parsed document when HTML wraps the plain text', () => {
            runParsedDocumentTest('# Hello world', '<div><p># Hello<br>world</p></div>', true);
        });

        it('should keep parsed nodes in the parsed document when HTML has other elements', () => {
            runParsedDocumentTest(
                '**bold** text',
                '<p><strong>**bold**</strong> text</p><img src="image.png">',
                false
            );
        });
    });
});
