import { clearFormat } from 'roosterjs-content-model-api';
import { Editor, exportContent, paste } from 'roosterjs-content-model-core';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordFrameClipboard } from './htmlTemplates/wordFrameClipboard';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
    mutateBlock,
} from 'roosterjs-content-model-dom';
import { wordSectionColumnsClipboard } from './htmlTemplates/wordSectionColumnsClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelFormatContainerFormat,
    DomToModelOptionForSanitizing,
    EditorOptions,
    FormatParser,
    IEditor,
} from 'roosterjs-content-model-types';

describe('Word equal section columns', () => {
    let editor: IEditor;
    let root: HTMLDivElement;
    let scroll: [number, number];

    beforeEach(() => {
        scroll = [window.scrollX, window.scrollY];
        editor = initEditor('section-columns-probe');
        root = document.getElementById('section-columns-probe') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
        window.scrollTo(...scroll);
    });

    function run(rawHtml = wordSectionColumnsClipboard.rawHtml!) {
        paste(editor, { ...wordSectionColumnsClipboard, rawHtml });
    }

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
                ...(options.plugins || []),
            ],
        });
    }

    function native(rule = '2 even 36pt', attributes = 'class="WordSection1"', extra = '') {
        return (
            '<html><head><meta name="ProgId" content="Word.Document"><style>' +
            '@page WordSection1{mso-columns:' +
            rule +
            '}' +
            'div.WordSection1{page:WordSection1}' +
            extra +
            '</style></head><body><!--StartFragment--><div ' +
            attributes +
            '><p>First</p><p>Second</p></div><!--EndFragment--></body></html>'
        );
    }

    function groups(group: ContentModelBlockGroup): ContentModelBlockGroup[] {
        const result = [group];
        group.blocks.forEach(block => {
            if ('blocks' in block) {
                result.push(...groups(block));
            } else if (block.blockType == 'Table') {
                block.rows.forEach(row => row.cells.forEach(cell => result.push(...groups(cell))));
            }
        });
        return result;
    }

    function selectText(text: string, start = 0, end = text.length) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        do {
            node = walker.nextNode();
        } while (node && node.textContent != text);
        expect(node).not.toBeNull();
        const range = document.createRange();
        range.setStart(node!, start);
        range.setEnd(node!, end);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    for (const rule of [
        '2 not-even 180pt 36pt 144pt',
        '2.5 even 36pt',
        '0 even 36pt',
        '2 even -1pt',
        '2 even 3em',
        '2 even 36pt extra',
    ]) {
        it('does not project unsupported native metadata ' + rule, () => {
            run(native(rule));
            expect(root.querySelectorAll('[style*="column-"]').length).toBe(0);
            expect(root.textContent).toBe('FirstSecond');
        });
    }

    for (const attributes of [
        'class="WordSection1" style="page:auto"',
        'style="page:Missing"',
        'class="Other"',
    ]) {
        it('requires a supplied matching page association: ' + attributes, () => {
            run(native('2 even 36pt', attributes));
            expect(root.querySelectorAll('[style*="column-"]').length).toBe(0);
        });
    }

    it('respects page declaration priority and later empty metadata', () => {
        run(
            native(
                '3 even 12pt !important',
                'style="page:WordSection1"',
                '@page WordSection1{mso-columns:2 even 36pt}'
            )
        );
        expect(root.querySelector<HTMLElement>('[style*="column-count"]')?.style.columnCount).toBe(
            '3'
        );
        configure();
        run(
            native('2 even 36pt', 'style="page:WordSection1"', '@page WordSection1{mso-columns:;}')
        );
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
    });

    for (const stylesheet of [
        '@media screen{@page WordSection1{mso-columns:2 even 36pt}}',
        '@page WordSection1:left{mso-columns:2 even 36pt}',
        '@page{mso-columns:2 even 36pt}',
        '@page WordSection1{mso-columns:2 even 36pt;@top-left{content:"x"}}',
        '@page WordSection1{mso-columns:2 even 36pt',
        '@page WordSection1{content:";mso-columns:2 even 36pt";}',
    ]) {
        it('ignores nonqualified named-page rule ' + stylesheet, () => {
            run(native().replace('@page WordSection1{mso-columns:2 even 36pt}', stylesheet));
            expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        });
    }

    it('honors comments and quoted delimiters without manufacturing metadata', () => {
        run(
            native().replace(
                'mso-columns:2 even 36pt',
                'content:"} ;";/*mso-columns:4 even 1pt;*/mso-columns:2 /*gap*/ even 36pt'
            )
        );
        expect(root.querySelector<HTMLElement>('[style*="column-count"]')?.style.columnCount).toBe(
            '2'
        );
    });

    for (const declaration of [
        'column-count:0',
        'column-count:2.5',
        'column-count:inherit',
        'column-count:;',
        'column-count:var(--missing)',
    ]) {
        it('does not reveal native count behind explicit modern ' + declaration, () => {
            run(native('2 even 36pt', 'class="WordSection1" style="' + declaration + '"'));
            expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        });
    }

    it('does not recover native count behind invalid stylesheet modern authority', () => {
        run(native('2 even 36pt', 'class="WordSection1"', 'div.WordSection1{column-count:2.5}'));
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
    });

    for (const style of [
        'column-count:1;column-gap:0',
        'column-count:initial;column-gap:unset',
        'columns:auto;column-gap:normal',
    ]) {
        it('retains a supported explicit reset ' + style, () => {
            run('<div style="' + style + '">Reset</div>');
            const owner = root.querySelector<HTMLElement>('[style*="column-count"]');
            expect(owner).not.toBeNull();
            expect(owner?.style.columnCount).toBe(style.includes('count:1;') ? '1' : 'auto');
        });
    }

    it('keeps width-driven columns outside the bounded equal-count contract', () => {
        run(native('2 even 36pt', 'class="WordSection1" style="columns:120px 2"'));
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
    });

    for (const name of ['mso-columns', 'page', 'column-count']) {
        it('honors native source and canonical output scalar rejection: ' + name, () => {
            configure({ styleSanitizers: { [name]: false } });
            run(native());
            expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
            expect(root.textContent).toBe('FirstSecond');
        });
    }

    it('does not resolve an association through rejected source class or metadata style', () => {
        configure({ attributeSanitizers: { class: false } });
        run(native());
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        configure({
            attributeSanitizers: { style: (value, tag) => (tag == 'style' ? null : value) },
        });
        run(native());
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
    });

    it('authorizes native scalars at the generated owner once and transforms their values', () => {
        const calls: string[] = [];
        configure({
            styleSanitizers: {
                'column-count': (value, tag) => {
                    calls.push(tag + ':' + value);
                    return value == '2' ? '3' : value;
                },
                'column-gap': value => (value == '36pt' ? '12pt' : value),
            },
        });
        run(native());
        const owner = root.querySelector<HTMLElement>('[style*="column-count"]');
        expect(owner?.style.columnCount).toBe('3');
        expect(owner?.style.columnGap).toBe('12pt');
        expect(calls).toEqual(['div:2']);
    });

    it('uses the effective custom parser once, then validates replacements at output', () => {
        let calls = 0;
        const parser: FormatParser<ContentModelFormatContainerFormat> = (
            format,
            element,
            context,
            style
        ) => {
            calls++;
            const parsers: {
                sectionColumns?: FormatParser<ContentModelFormatContainerFormat> | null;
            } = {};
            Object.assign(parsers, context.defaultFormatParsers);
            parsers.sectionColumns?.(format, element, context, style);
            Object.assign(format, { columnCount: 3, columnGap: '1pt;color:red' });
        };
        configure(
            {},
            {
                defaultDomToModelOptions: {
                    formatParserOverride: { float: undefined, ...{ sectionColumns: parser } },
                },
            }
        );
        run(native());
        expect(calls).toBe(1);
        expect(root.querySelector<HTMLElement>('[style*="column-count"]')?.style.columnCount).toBe(
            '3'
        );
        expect(root.querySelectorAll('[style*="column-gap"]').length).toBe(0);
    });

    it('honors a null parser even if an additional container parser tries to restore columns', () => {
        configure(
            {},
            {
                defaultDomToModelOptions: {
                    formatParserOverride: { float: undefined, ...{ sectionColumns: null } },
                    additionalFormatParsers: {
                        container: [format => Object.assign(format, { columnCount: 4 })],
                    },
                },
            }
        );

        run(native());
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
    });

    it('honors a later BeforePaste null parser over the editor default', () => {
        const parser: FormatParser<ContentModelFormatContainerFormat> = format =>
            Object.assign(format, { columnCount: 3 });
        configure(
            {},
            {
                defaultDomToModelOptions: {
                    formatParserOverride: { float: undefined, ...{ sectionColumns: parser } },
                },
                plugins: [
                    {
                        getName: () => 'DisableSectionColumns',
                        initialize: () => {},
                        dispose: () => {},
                        onPluginEvent: event => {
                            if (event.eventType == 'beforePaste') {
                                Object.assign(event.domToModelOption.formatParserOverride, {
                                    sectionColumns: null,
                                });
                            }
                        },
                    },
                ],
            }
        );
        run(native());
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
    });

    it('does not bypass a caller-owned DIV processor', () => {
        let calls = 0;
        configure(
            {},
            {
                defaultDomToModelOptions: {
                    processorOverride: {
                        div: (group, element, context) => {
                            calls++;
                            context.defaultElementProcessors.child(group, element, context);
                        },
                    },
                },
            }
        );
        run(native());
        expect(calls).toBe(1);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        expect(root.textContent).toBe('FirstSecond');
    });

    it('does not project native columns through a null DIV processor', () => {
        configure({}, { defaultDomToModelOptions: { processorOverride: { div: null } } });
        run(native());
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        expect(root.textContent).toBe('FirstSecond');
    });

    it('authorizes the actual SECTION output owner after all additional parsers', () => {
        const tags: string[] = [];
        configure(
            {
                attributeSanitizers: {
                    style: (value, tag) => {
                        if (value.includes('padding-left')) {
                            tags.push(tag);
                            return null;
                        }
                        return value;
                    },
                },
            },
            {
                defaultDomToModelOptions: {
                    additionalFormatParsers: {
                        container: [
                            (format, element) => {
                                if (element.tagName == 'SECTION') {
                                    format.paddingLeft = '4px';
                                }
                            },
                        ],
                    },
                },
            }
        );
        run('<section style="column-count:2;column-gap:36pt"><p>First</p><p>Second</p></section>');
        expect(tags).toEqual(['section']);
        expect(
            root.querySelectorAll('[style*="column-count"],[style*="padding-left"]').length
        ).toBe(0);
        expect(root.textContent).toBe('FirstSecond');
    });

    it('does not leak group fields from additional container parsers onto paragraphs', () => {
        configure(
            {},
            {
                defaultDomToModelOptions: {
                    additionalFormatParsers: {
                        container: [
                            format => Object.assign(format, { columnCount: 3, columnGap: '12pt' }),
                        ],
                    },
                },
            }
        );
        run('<p>Paragraph only</p>');
        expect(root.querySelectorAll('[style*="column-"]').length).toBe(0);
        expect(editor.getContentModelCopy('clean').blocks[0].format).not.toEqual(
            jasmine.objectContaining({ columnCount: 3 })
        );
    });
    it('retains the pre-parser terminal obligation after late parsers remove all column fields', () => {
        configure(
            {
                attributeSanitizers: {
                    style: value => (value.includes('column-count') ? value : null),
                },
            },
            {
                defaultDomToModelOptions: {
                    additionalFormatParsers: {
                        container: [
                            (format, element) => {
                                if (element.tagName != 'DIV' || !element.style.columnCount) {
                                    return;
                                }
                                const columns: ContentModelFormatContainerFormat & {
                                    columnCount?: number | 'auto';
                                    columnGap?: string;
                                } = format;
                                delete columns.columnCount;
                                delete columns.columnGap;
                                format.paddingLeft = '4px';
                            },
                        ],
                    },
                },
            }
        );
        run('<div style="column-count:2;width:200px"><p>First</p><p>Second</p></div>');
        expect(root.querySelectorAll('[style*="padding-left"],[style*="width"]').length).toBe(0);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        expect(root.textContent).toBe('FirstSecond');
    });

    for (const flow of ['direction:rtl', 'writing-mode:vertical-rl']) {
        for (const inherited of [false, true]) {
            for (const word of [false, true]) {
                it(
                    'defers non-default column flow without changing existing content: ' +
                        [flow, inherited, word].join('/'),
                    () => {
                        let html = word
                            ? native(
                                  '2 even 36pt',
                                  'class="WordSection1" style="' + (inherited ? '' : flow) + '"'
                              )
                            : '<div style="' +
                              (inherited ? '' : flow) +
                              ';column-count:2;column-gap:36pt"><p>First</p><p>Second</p></div>';
                        if (inherited) {
                            html = word
                                ? html
                                      .replace(
                                          '<!--StartFragment-->',
                                          '<!--StartFragment--><div style="' + flow + '">'
                                      )
                                      .replace('<!--EndFragment-->', '</div><!--EndFragment-->')
                                : '<div style="' + flow + '">' + html + '</div>';
                        }
                        run(
                            html
                                .replace('column-count:2;column-gap:36pt', '')
                                .replace('mso-columns:2 even 36pt', '')
                        );
                        const baseline = root.innerHTML;
                        configure();
                        run(html);
                        expect(root.innerHTML).toBe(baseline);
                        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
                        const first = Array.from(root.querySelectorAll('p')).find(
                            paragraph => paragraph.textContent == 'First'
                        )!;
                        expect(first).toBeDefined();
                        expect(
                            flow == 'direction:rtl'
                                ? getComputedStyle(first).direction
                                : getComputedStyle(first).writingMode
                        ).toBe(flow == 'direction:rtl' ? 'rtl' : 'vertical-rl');
                    }
                );
            }
        }
    }

    it('keeps paragraph-only RTL distinct from the left-to-right column owner', () => {
        run('<div style="column-count:2"><p dir="rtl">First</p><p>Second</p></div>');
        const owner = root.querySelector<HTMLElement>('[style*="column-count"]')!;
        expect(owner).not.toBeNull();
        expect(getComputedStyle(owner).direction).toBe('ltr');
        expect(getComputedStyle(owner.querySelector('p')!).direction).toBe('rtl');
        expect(root.textContent).toBe('FirstSecond');
    });

    for (const depth of [1, 5]) {
        it('preserves one semantic owner through nested list clear: ' + depth, () => {
            let html = '<p>Selected</p>';
            for (let i = 0; i < depth; i++) {
                html = '<ol><li>' + html + '</li></ol>';
            }
            run(
                '<div id="semantic-column" role="region" style="column-count:2">' + html + '</div>'
            );
            selectText('Selected');
            clearFormat(editor);
            expect(root.querySelectorAll('#semantic-column').length).toBe(1);
            expect(root.querySelector('#semantic-column')?.textContent).toBe('Selected');
            expect(root.querySelector('#semantic-column')?.getAttribute('role')).toBe('region');
            expect(root.querySelectorAll('[role="region"]:empty').length).toBe(0);
            expect(root.querySelectorAll('[style*="column-count"],ol,li').length).toBe(0);
        });
    }

    it('does not re-clear a retained semantic shell during other selected list cleanup', () => {
        run(
            '<ol><li><ol><li><p>Outside</p></li></ol></li></ol>' +
                '<div id="semantic-column" role="region" style="column-count:2"><ol><li><p>Selected</p></li></ol></div>'
        );
        const range = document.createRange();
        range.selectNodeContents(root);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        expect(root.querySelectorAll('#semantic-column').length).toBe(1);
        expect(root.querySelector('#semantic-column')?.textContent).toBe('Selected');
        expect(root.querySelectorAll('[role="region"]:empty').length).toBe(0);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        expect(root.textContent).toBe('OutsideSelected');
    });

    for (const depth of [1, 5, 9]) {
        it(
            'lifts selected content through ' +
                depth +
                ' nested owners without retries or identity duplication',
            () => {
                let html = '<p>Selected</p>';
                for (let i = 0; i < depth; i++) {
                    html =
                        '<div id="scope-' +
                        i +
                        '" style="column-count:2;column-gap:12pt"><p>Before ' +
                        i +
                        '</p>' +
                        html +
                        '<p>After ' +
                        i +
                        '</p></div>';
                }
                run(html);
                const text = root.textContent;
                selectText('Selected');
                clearFormat(editor);
                const selected = Array.from(root.querySelectorAll('p,div')).find(
                    element => element.textContent == 'Selected' && element.children.length <= 1
                );
                expect(selected?.parentElement?.closest('[style*="column-count"]')).toBeNull();
                expect(root.querySelectorAll('[style*="column-count"]:empty').length).toBe(0);
                expect(root.querySelectorAll('[style*="column-count"]').length).toBe(2 * depth);
                for (let i = 0; i < depth; i++) {
                    expect(root.querySelectorAll('#scope-' + i).length).toBe(1);
                }
                expect(root.textContent).toBe(text);
            }
        );
    }

    it('clears layout from a whole semantic owner but retains its identity and attributes', () => {
        run(
            '<div id="whole-section" role="region" aria-describedby="description" style="column-count:2"><p>Selected</p></div>'
        );
        selectText('Selected');
        clearFormat(editor);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        expect(root.querySelectorAll('#whole-section').length).toBe(1);
        expect(root.querySelector('#whole-section')?.getAttribute('role')).toBe('region');
        expect(root.querySelector('#whole-section')?.getAttribute('aria-describedby')).toBe(
            'description'
        );
        expect(root.textContent).toBe('Selected');
    });

    it('preserves group ownership on partial clear and through an uncached clone render', () => {
        run(
            '<div style="column-count:2;column-gap:36pt"><p><b>Selected word</b></p><p>Second</p></div>'
        );
        selectText('Selected word', 0, 3);
        clearFormat(editor);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(1);
        const model = cloneModel(editor.getContentModelCopy('disconnected'), {
            includeCachedElement: false,
        });
        const owner = groups(model).find(group => group.blockGroupType == 'FormatContainer');
        expect(owner).toBeDefined();
        if (owner?.blockGroupType == 'FormatContainer') {
            Object.assign(mutateBlock(owner).format, { columnCount: 3 });
        }
        const target = document.createElement('div');
        contentModelToDom(document, target, model, createModelToDomContext());
        expect(
            target.querySelector<HTMLElement>('[style*="column-count"]')?.style.columnCount
        ).toBe('3');
        expect(target.textContent).toBe('Selected wordSecond');
    });

    it('keeps real tables and nested frames inside a section through cell and partial frame clear', () => {
        run(
            wordFrameClipboard
                .rawHtml!.replace(
                    '<!--StartFragment-->',
                    '<!--StartFragment--><div style="column-count:2;column-gap:36pt">'
                )
                .replace('<!--EndFragment-->', '</div><!--EndFragment-->')
        );
        expect(root.querySelectorAll('table').length).toBe(1);
        expect(root.querySelectorAll('[style*="float"]').length).toBe(1);
        selectText('Ordinary table cell');
        clearFormat(editor);
        expect(root.querySelectorAll('table').length).toBe(1);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(1);
        selectText('Native frame text', 0, 6);
        clearFormat(editor);
        expect(root.querySelectorAll('[style*="float"]').length).toBe(1);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(1);
    });

    it('lifts a fully selected real table with its section content without flattening cells', () => {
        run(
            '<div style="column-count:2;column-gap:36pt"><p>Before</p><table><tr><td>Cell A</td><td>Cell B</td></tr></table><p>After</p></div>'
        );
        const range = document.createRange();
        range.selectNodeContents(root.querySelector('[style*="column-count"]')!);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
        expect(root.querySelectorAll('table').length).toBe(1);
        expect(root.querySelectorAll('td').length).toBe(2);
        expect(root.textContent).toBe('BeforeCell ACell BAfter');
    });

    it('owns native and modern ordered children without projecting unknown or unequal metadata', () => {
        run();
        const containers = groups(editor.getContentModelCopy('clean')).filter(
            group => group.blockGroupType == 'FormatContainer'
        );
        expect(containers.length).toBe(2);
        containers.forEach(group => {
            if (group.blockGroupType == 'FormatContainer') {
                expect(group.format).toEqual(
                    jasmine.objectContaining({ columnCount: 2, columnGap: '36pt' })
                );
                expect(group.blocks.length).toBe(2);
            }
        });
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(2);
        expect(root.textContent).toContain(
            'Unknown firstUnknown secondUnequal firstUnequal second'
        );
    });

    it('retains a single implicit paragraph under its column owner', () => {
        run('<div style="column-count:2;column-gap:36pt">Single text run</div>');
        const model = editor.getContentModelCopy('clean');
        expect(model.blocks[0].blockType).toBe('BlockGroup');
        expect(root.querySelector('[style*="column-count"]')?.textContent).toBe('Single text run');
    });

    it('clears an entire selected paragraph through nested owners in one transaction', () => {
        run(
            '<div style="column-count:2;column-gap:36pt"><p>Outer before</p>' +
                '<div style="column-count:3;column-gap:12pt"><p>Inner before</p>' +
                '<div style="column-count:2;column-gap:24pt"><p>Selected</p></div>' +
                '<p>Inner after</p></div><p>Outer after</p></div>'
        );
        selectText('Selected');
        clearFormat(editor);
        const selected = Array.from(root.querySelectorAll('p,div')).find(
            element => element.textContent == 'Selected' && element.children.length <= 1
        );
        expect(selected).toBeDefined();
        expect(selected?.parentElement?.closest('[style*="column-count"]')).toBeNull();
        expect(root.querySelectorAll('[style*="column-count"]:empty').length).toBe(0);
        expect(root.textContent).toBe('Outer beforeInner beforeSelectedInner afterOuter after');
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(4);
    });

    it('does not duplicate an owner ID or keep empty split remainders on whole-block clear', () => {
        run(
            '<div id="section-owner" role="region" aria-describedby="section-description" ' +
                'style="column-count:2;column-gap:36pt">' +
                '<p>Before</p><p>Selected</p><p>After</p></div>'
        );
        expect(root.querySelector('#section-owner')?.getAttribute('aria-describedby')).toBe(
            'section-description'
        );
        selectText('Selected');
        clearFormat(editor);
        expect(root.querySelectorAll('#section-owner').length).toBe(1);
        expect(root.querySelectorAll('[style*="column-count"]').length).toBe(2);
        expect(root.querySelectorAll('[style*="column-count"]:empty').length).toBe(0);
        expect(root.querySelector('#section-owner')?.getAttribute('role')).toBe('region');
        expect(root.querySelector('#section-owner')?.getAttribute('aria-describedby')).toBe(
            'section-description'
        );
        expect(root.textContent).toBe('BeforeSelectedAfter');
    });

    for (const wholeStyle of [false, true]) {
        it('honors column source policy before retaining a group: ' + wholeStyle, () => {
            editor.dispose();
            root.textContent = '';
            editor = new Editor(root, {
                plugins: [
                    new PastePlugin(undefined, {
                        styleSanitizers: wholeStyle ? {} : { 'column-count': false },
                        attributeSanitizers: wholeStyle ? { style: false } : {},
                        additionalAllowedTags: [],
                        additionalDisallowedTags: [],
                    }),
                ],
            });
            run('<div style="column-count:2"><p>First</p><p>Second</p></div>');
            expect(root.querySelectorAll('[style*="column-count"]').length).toBe(0);
            expect(root.textContent).toBe('FirstSecond');
        });
    }

    for (const mode of ['HTML', 'HTMLFast'] as const) {
        it('preserves canonical ownership through ' + mode + ' and generic repaste', () => {
            run('<div style="column-count:2;column-gap:36pt"><p>First</p><p>Second</p></div>');
            const html =
                mode == 'HTML' ? exportContent(editor, 'HTML') : exportContent(editor, 'HTMLFast');
            expect(html).toContain('column-count: 2');
            editor.dispose();
            root.textContent = '';
            editor = new Editor(root);
            run(html);
            expect(root.querySelectorAll('[style*="column-count"]').length).toBe(1);
            expect(root.textContent).toBe('FirstSecond');
        });
    }
});
