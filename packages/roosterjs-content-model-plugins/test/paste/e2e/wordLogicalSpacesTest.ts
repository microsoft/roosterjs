import { Editor, exportContent, paste } from 'roosterjs-content-model-core';
import { clearFormat } from 'roosterjs-content-model-api';
import { initEditor } from './testUtils';
import { addTextSegment } from 'roosterjs-content-model-dom';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordLogicalSpacesClipboard } from './htmlTemplates/wordLogicalSpacesClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelText,
    DomToModelOptionForSanitizing,
    ElementProcessorMap,
    EditorOptions,
    IEditor,
} from 'roosterjs-content-model-types';

describe('Word logical spaces', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    let scroll: [number, number];

    beforeEach(() => {
        scroll = [window.scrollX, window.scrollY];
        editor = initEditor('logical-spaces-probe');
        root = document.getElementById('logical-spaces-probe') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
        window.scrollTo(...scroll);
    });

    function configure(
        policy: Partial<DomToModelOptionForSanitizing> = {},
        options: EditorOptions = {}
    ) {
        editor.dispose();
        root.textContent = '';
        editor = new Editor(root, {
            ...options,
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: {},
                    attributeSanitizers: {},
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                    ...policy,
                }),
                {
                    getName: () => 'LogicalSpacesPolicy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: event => {
                        if (event.eventType == 'beforePaste') {
                            Object.assign(
                                event.domToModelOption.formatParserOverride,
                                policy.formatParserOverride
                            );
                            Object.assign(
                                event.domToModelOption.processorOverride,
                                policy.processorOverride
                            );
                        }
                    },
                },
                ...(options.plugins || []),
            ],
        });
    }

    function native(body: string) {
        return (
            '<html><head><meta name="ProgId" content="Word.Document"></head><body><!--StartFragment-->' +
            body +
            '<!--EndFragment--></body></html>'
        );
    }

    function run(rawHtml = wordLogicalSpacesClipboard.rawHtml!) {
        paste(editor, { ...wordLogicalSpacesClipboard, rawHtml });
    }

    function texts(
        group: ContentModelBlockGroup = editor.getContentModelCopy('clean')
    ): ContentModelText[] {
        const result: ContentModelText[] = [];
        group.blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                block.segments.forEach(segment => {
                    if (segment.segmentType == 'Text') {
                        result.push(segment);
                    }
                });
            } else if ('blocks' in block) {
                result.push(...texts(block));
            }
        });
        return result;
    }

    function expectLiteral(value: string) {
        expect(root.textContent).toBe('Left' + value + 'Right');
        expect(texts().some(text => text.text == value && text.preserveSpaces === true)).toBe(true);
        expect(
            root.querySelector<HTMLElement>('[data-rooster-preserve-spaces]')?.style.whiteSpace
        ).toBe('pre-wrap');
    }

    for (const payload of ['\u00a0 \u00a0 ', '\u00a0\u00a0\u00a0\u00a0', '    ', ' ']) {
        it(
            'decodes only the qualified leaf, retaining its count ' + JSON.stringify(payload),
            () => {
                run(
                    native('<p>Left<span style="mso-spacerun:yes">' + payload + '</span>Right</p>')
                );
                expectLiteral(' '.repeat(payload.length));
            }
        );
    }

    it('keeps surrounding inline formatting and reconstructs a decorated gap', () => {
        run(
            native(
                '<p><u style="text-underline:words">Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</u></p>'
            )
        );
        expectLiteral('    ');
        expect(texts().find(text => text.text == '    ')?.format.underline).not.toBe(true);
        expect(
            Array.from(root.querySelectorAll('u')).some(element =>
                element.textContent?.includes('    ')
            )
        ).toBe(false);
        expect(
            texts()
                .filter(text => /\S/.test(text.text))
                .every(text => text.format.underline)
        ).toBe(true);
    });

    for (const body of [
        '<p>Left<span>\u00a0 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:no">\u00a0 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes;mso-spacerun:no">\u00a0 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes yes">\u00a0 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes"><b>\u00a0 \u00a0 </b></span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes">\u00a0<!--comment--> \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes">\u00a0x\u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes">\u3000 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes">\t \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes;mso-tab-count:2">\u00a0 \u00a0 </span>Right</p>',
        '<p style="tab-stops:36pt">Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>',
        '<p style="tab-interval:36pt">Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes;mso-tab-leader:dot">\u00a0 \u00a0 </span>Right</p>',
        '<p style="white-space:nowrap">Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes;white-space:pre">\u00a0 \u00a0 </span>Right</p>',
        '<p><span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span></p>',
        '<p>Left<br><span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>',
        '<p>Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span><img src="x">Right</p>',
        '<div>Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</div>',
        '<p>Left<b style="mso-spacerun:yes">\u00a0 \u00a0 </b>Right</p>',
    ]) {
        it('keeps unsupported fallback without a literal marker: ' + body, () => {
            run(native(body));
            expect(texts().some(text => text.preserveSpaces)).toBe(false);
            expect(root.textContent).toContain('\u00a0');
        });
    }

    for (const whiteSpace of ['pre-line', 'break-spaces', 'inherit', 'var(--spaces)']) {
        it('declines incompatible or unresolved source whitespace ' + whiteSpace, () => {
            run(
                native(
                    '<p style="white-space:' +
                        whiteSpace +
                        '">Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>'
                )
            );
            expect(texts().some(text => text.preserveSpaces)).toBe(false);
        });
    }

    const sources = {
        native: wordLogicalSpacesClipboard.rawHtml!,
        canonical:
            '<p>Left<span data-rooster-preserve-spaces="true" style="white-space:pre-wrap">    </span>Right</p>',
        decoration: native('<p><u style="text-underline:words"><span>Left    Right</span></u></p>'),
    };
    const policies: { name: string; option: Partial<DomToModelOptionForSanitizing> }[] = [
        { name: 'output white-space veto', option: { styleSanitizers: { 'white-space': false } } },
        {
            name: 'output white-space transform',
            option: { styleSanitizers: { 'white-space': () => 'nowrap' } },
        },
        { name: 'style attribute veto', option: { attributeSanitizers: { style: false } } },
        {
            name: 'style attribute transform',
            option: { attributeSanitizers: { style: () => 'white-space:nowrap' } },
        },
        {
            name: 'canonical attribute veto',
            option: { attributeSanitizers: { 'data-rooster-preserve-spaces': false } },
        },
        {
            name: 'canonical attribute transform',
            option: { attributeSanitizers: { 'data-rooster-preserve-spaces': () => 'false' } },
        },
        { name: 'whiteSpace parser null', option: { formatParserOverride: { whiteSpace: null } } },
        {
            name: 'whiteSpace parser owns empty result',
            option: { formatParserOverride: { whiteSpace: () => {} } },
        },
        {
            name: 'whiteSpace parser transforms result',
            option: {
                formatParserOverride: {
                    whiteSpace: format => {
                        format.whiteSpace = 'nowrap';
                    },
                },
            },
        },
    ];
    for (const [name, html] of Object.entries(sources)) {
        for (const policy of policies) {
            it(name + ' honors ' + policy.name + ' without gluing words', () => {
                configure(policy.option);
                run(html);
                expect(texts().some(text => text.preserveSpaces)).toBe(false);
                expect(root.querySelector('[data-rooster-preserve-spaces]')).toBeNull();
                expect(root.textContent).toMatch(/^Left[\s\u00a0]+Right$/);
            });
        }
    }

    it('does not restore a denied marker from an ancestor', () => {
        configure({ attributeSanitizers: { 'data-rooster-preserve-spaces': false } });
        run('<p>Left<span data-rooster-preserve-spaces="true"><b>    </b></span>Right</p>');
        expect(texts().some(text => text.preserveSpaces)).toBe(false);
        expect(root.textContent).toMatch(/^Left[\s\u00a0]+Right$/);
    });

    it('retains legitimate literal non-space payloads on canonical paste', () => {
        run(
            '<p><span data-rooster-preserve-spaces="true" style="white-space:pre-wrap">A  B\tC\nD</span></p>'
        );
        expect(root.textContent).toBe('A  B\tC\nD');
        expect(texts().some(text => text.text == 'A  B\tC\nD' && text.preserveSpaces)).toBe(true);
    });

    it('applies the source native sanitizer before reconstruction', () => {
        configure({ styleSanitizers: { 'mso-spacerun': false } });
        run();
        expect(root.textContent).toContain('\u00a0');
        expect(texts().some(text => text.preserveSpaces)).toBe(false);
    });

    it('passes the supplied native scalar to the policy, not a normalized substitute', () => {
        const seen: string[] = [];
        configure({
            styleSanitizers: {
                'mso-spacerun': value => {
                    seen.push(value);
                    return value == 'YES' ? null : value;
                },
            },
        });
        run(wordLogicalSpacesClipboard.rawHtml!.replace('mso-spacerun:yes', 'mso-spacerun:YES'));
        expect(seen).toContain('YES');
        expect(root.textContent).toContain('\u00a0');
        expect(texts().some(text => text.preserveSpaces)).toBe(false);
    });

    for (const bodyStyle of ['white-space:nowrap', 'tab-interval:36pt', 'tab-stops:36pt']) {
        it('declines incompatible original document ownership ' + bodyStyle, () => {
            run(
                wordLogicalSpacesClipboard.rawHtml!.replace(
                    '<body>',
                    '<body style="' + bodyStyle + '">'
                )
            );
            expect(texts().some(text => text.preserveSpaces)).toBe(false);
            expect(root.textContent).toContain('\u00a0');
        });
    }

    it('checks original ancestors outside the complete selected paragraph', () => {
        run(
            wordLogicalSpacesClipboard
                .rawHtml!.replace('<body>', '<body><div style="white-space:nowrap">')
                .replace('</body>', '</div></body>')
        );
        expect(texts().some(text => text.preserveSpaces)).toBe(false);
        expect(root.textContent).toContain('\u00a0');
    });

    it('checks supplied document stylesheet whitespace ownership', () => {
        run(
            wordLogicalSpacesClipboard.rawHtml!.replace(
                '</head>',
                '<style>body{white-space:nowrap}</style></head>'
            )
        );
        expect(texts().some(text => text.preserveSpaces)).toBe(false);
        expect(root.textContent).toContain('\u00a0');
    });

    it('retains logical text through clear, export and fresh generic repaste', () => {
        run();
        expectLiteral('    ');
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        expectLiteral('    ');
        const html = exportContent(editor, 'HTML');
        configure();
        run(html);
        expectLiteral('    ');
    });

    for (const name of ['native', 'canonical', 'decoration'] as const) {
        it(name + ' respects a default parser veto', () => {
            configure(
                {},
                { defaultDomToModelOptions: { formatParserOverride: { whiteSpace: null } } }
            );
            run(sources[name]);
            expect(texts().some(text => text.preserveSpaces)).toBe(false);
            expect(root.textContent).toMatch(/^Left[\s\u00a0]+Right$/);
        });

        it(name + ' lets the per-paste parser override the default veto', () => {
            configure(
                {
                    formatParserOverride: {
                        whiteSpace: (format, element) => {
                            format.whiteSpace = element.style.whiteSpace;
                        },
                    },
                },
                { defaultDomToModelOptions: { formatParserOverride: { whiteSpace: null } } }
            );
            run(sources[name]);
            expect(texts().some(text => text.preserveSpaces)).toBe(true);
            expect(root.textContent).toBe('Left    Right');
        });

        it(name + ' lets per-paste null override a permitting default parser', () => {
            configure(
                { formatParserOverride: { whiteSpace: null } },
                {
                    defaultDomToModelOptions: {
                        formatParserOverride: {
                            whiteSpace: format => {
                                format.whiteSpace = 'pre-wrap';
                            },
                        },
                    },
                }
            );
            run(sources[name]);
            expect(texts().some(text => text.preserveSpaces)).toBe(false);
        });

        for (const key of ['#text', 'span', 'child'] as const) {
            for (const perPaste of [false, true]) {
                it(
                    name +
                        ' delegates ' +
                        key +
                        ' to ' +
                        (perPaste ? 'per-paste' : 'default') +
                        ' custom processors',
                    () => {
                        const processors: Partial<ElementProcessorMap> = {};
                        let calls = 0;
                        if (key == '#text') {
                            processors[key] = (group, node, context) => {
                                calls++;
                                addTextSegment(group, 'Custom', context);
                            };
                        } else {
                            processors[key] = (group, node, context) => {
                                calls++;
                                addTextSegment(group, 'Custom', context);
                            };
                        }
                        configure(
                            perPaste ? { processorOverride: processors } : {},
                            perPaste
                                ? {}
                                : { defaultDomToModelOptions: { processorOverride: processors } }
                        );
                        run(sources[name]);
                        expect(calls).toBeGreaterThan(0);
                        expect(root.textContent).toContain('Custom');
                        expect(texts().some(text => text.preserveSpaces)).toBe(false);
                    }
                );

                it(
                    name +
                        ' treats ' +
                        key +
                        ' null as ' +
                        (perPaste ? 'per-paste' : 'default') +
                        ' ownership',
                    () => {
                        const processors: Partial<ElementProcessorMap> = {};
                        Object.assign(processors, { [key]: null });
                        configure(
                            perPaste ? { processorOverride: processors } : {},
                            perPaste
                                ? {}
                                : { defaultDomToModelOptions: { processorOverride: processors } }
                        );
                        expect(() => run(sources[name])).not.toThrow();
                        expect(texts().some(text => text.preserveSpaces)).toBe(false);
                    }
                );
            }
        }
    }

    for (const source of [
        '<p><span style="white-space:pre-wrap" data-rooster-preserve-spaces="true">    </span></p>',
        '<p><span style="white-space:pre-wrap" data-rooster-preserve-spaces="true"><b>    </b></span></p>',
        native('<p><u style="text-underline:words">    </u></p>'),
    ]) {
        it('retains a denied standalone whitespace chunk: ' + source, () => {
            configure({
                attributeSanitizers: { style: false, 'data-rooster-preserve-spaces': false },
            });
            run(source);
            expect(root.textContent?.length).toBeGreaterThan(0);
            expect(root.textContent).toMatch(/^[ \u00a0]+$/);
            expect(texts().some(text => text.preserveSpaces)).toBe(false);
        });
    }

    it('does not infer a complete paragraph from a clipped fragment', () => {
        run(
            '<html><head><meta name="ProgId" content="Word.Document"></head><body><p>Outside<!--StartFragment-->Left<span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right<!--EndFragment-->Outside</p></body></html>'
        );
        expect(texts().some(text => text.preserveSpaces)).toBe(false);
        expect(root.textContent).toContain('\u00a0');
    });

    for (const attributes of [
        'hidden',
        'contenteditable="false"',
        'style="visibility:hidden"',
        'style="display:none"',
        'aria-hidden="true"',
        'style="opacity:0"',
        'style="mso-hide:all"',
        'class="_Entity _EType_test _EReadonly_0"',
    ]) {
        it(
            'does not borrow interior text across a hidden or noneditable boundary ' + attributes,
            () => {
                run(
                    native(
                        '<p><b ' +
                            attributes +
                            '>Left</b><span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>'
                    )
                );
                expect(texts().some(text => text.preserveSpaces)).toBe(false);
            }
        );
    }
    it('does not cross a genuine block entity container', () => {
        run(
            native(
                '<div class="_E_EBlockEntityContainer">Left</div><p><span style="mso-spacerun:yes">\u00a0 \u00a0 </span>Right</p>'
            )
        );
        expect(texts().some(text => text.preserveSpaces)).toBe(false);
    });
});
