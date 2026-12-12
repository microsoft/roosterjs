import { Editor, exportContent, paste } from 'roosterjs-content-model-core';
import { clearFormat } from 'roosterjs-content-model-api';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordFrameClipboard } from './htmlTemplates/wordFrameClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelFormatContainer,
    DomToModelOptionForSanitizing,
    DomToModelContext,
    EditorOptions,
    IEditor,
} from 'roosterjs-content-model-types';

describe('Qualified Word paragraph frame', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('word-frame-probe');
        root = document.getElementById('word-frame-probe') as HTMLDivElement;
    });

    afterEach(() => {
        editor.dispose();
        root.remove();
    });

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

    function container(): ContentModelFormatContainer | undefined {
        return groups(editor.getContentModelCopy('clean')).find(
            group => group.blockGroupType == 'FormatContainer'
        ) as ContentModelFormatContainer | undefined;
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

    function run(rawHtml = wordFrameClipboard.rawHtml!) {
        paste(editor, { ...wordFrameClipboard, rawHtml });
    }

    const canonical =
        '<div style="display:flow-root;float:left;box-sizing:border-box;min-width:min-content;width:144px"><p>Canonical frame</p></div>';

    for (const removeGateFields of [false, true]) {
        it('authorizes projected padding after deleting layout gates: ' + removeGateFields, () => {
            let generatedParses = 0;
            configure(
                {
                    styleSanitizers: {
                        'padding-left': (value, tag) =>
                            tag == 'td' ? '4px' : tag == 'div' ? null : value,
                    },
                },
                {
                    defaultDomToModelOptions: {
                        additionalFormatParsers: {
                            container: [
                                (format, element) => {
                                    if (element.style.display == 'flow-root') {
                                        generatedParses++;
                                        if (removeGateFields) {
                                            const layout: {
                                                float?: string;
                                                display?: string;
                                                minWidth?: string;
                                                useBorderBox?: boolean;
                                            } = format;
                                            delete layout.float;
                                            delete layout.display;
                                            delete layout.minWidth;
                                            delete layout.useBorderBox;
                                        }
                                    }
                                },
                            ],
                        },
                    },
                }
            );
            run();
            const output = root.querySelector<HTMLElement>('div');
            expect(generatedParses).toBe(1);
            const actual = container();
            if (!removeGateFields) {
                expect(actual).toBeDefined();
            }
            expect(actual?.format.paddingLeft).toBeUndefined();
            expect(output?.style.paddingLeft).toBe('');
            expect(root.querySelectorAll('table').length).toBe(1);
            expect(root.textContent).toContain('Native frame text');
        });
    }

    for (const removeGateFields of [false, true]) {
        it(
            'authorizes canonical whole style after deleting layout gates: ' + removeGateFields,
            () => {
                configure(
                    {
                        attributeSanitizers: {
                            style: (value, tag) =>
                                tag == 'div' && !value.includes('flow-root') ? null : value,
                        },
                    },
                    {
                        defaultDomToModelOptions: {
                            additionalFormatParsers: {
                                container: [
                                    (format, element) => {
                                        if (
                                            removeGateFields &&
                                            element.style.display == 'flow-root'
                                        ) {
                                            const layout: {
                                                float?: string;
                                                display?: string;
                                                minWidth?: string;
                                                useBorderBox?: boolean;
                                            } = format;
                                            delete layout.float;
                                            delete layout.display;
                                            delete layout.minWidth;
                                            delete layout.useBorderBox;
                                        }
                                    },
                                ],
                            },
                        },
                    }
                );
                run(
                    canonical.replace(
                        'width:144px',
                        'width:144px;padding-left:4px;text-align:right'
                    )
                );
                const output = root.querySelector<HTMLElement>('div');
                const actual = container();
                if (!removeGateFields) {
                    expect(actual).toBeDefined();
                }
                expect(actual?.format.paddingLeft).toBe(removeGateFields ? undefined : '4px');
                expect(output?.style.paddingLeft).toBe(removeGateFields ? '' : '4px');
                expect(root.textContent).toBe('Canonical frame');
            }
        );
    }

    it('replaces only the qualified synthetic table with an editable container', () => {
        paste(editor, { ...wordFrameClipboard });
        const model = editor.getContentModelCopy('clean');
        const containers = groups(model).filter(group => group.blockGroupType == 'FormatContainer');

        expect(containers.length).toBe(1);
        expect(root.querySelectorAll('table').length).toBe(1);
        expect(root.querySelector('table')!.textContent).toBe('Ordinary table cell');
        expect(root.textContent).toContain('Native frame text');
        expect(groups(model).filter(group => group.blockGroupType == 'TableCell').length).toBe(1);
    });

    for (const width of [96, 144, 233, 180.5]) {
        it('retains the independently supplied preferred width ' + width, () => {
            paste(editor, {
                ...wordFrameClipboard,
                rawHtml: wordFrameClipboard.rawHtml!.replace(
                    'width="144"',
                    'width="' + width + '"'
                ),
            });
            const container = groups(editor.getContentModelCopy('clean')).find(
                group => group.blockGroupType == 'FormatContainer'
            );

            expect(container).toBeDefined();
            if (container?.blockGroupType == 'FormatContainer') {
                expect(container.format).toEqual(
                    jasmine.objectContaining({
                        width: width + 'px',
                        minWidth: 'min-content',
                        display: 'flow-root',
                        float: 'left',
                        useBorderBox: true,
                    })
                );
            }
        });
    }

    it('retains preferred width on a fresh non-Word canonical paste', () => {
        paste(editor, {
            ...wordFrameClipboard,
            rawHtml:
                '<div style="display:flow-root;float:left;box-sizing:border-box;min-width:min-content;width:144px"><p>Canonical frame</p></div>',
        });
        const container = groups(editor.getContentModelCopy('clean')).find(
            group => group.blockGroupType == 'FormatContainer'
        );

        expect(container).toBeDefined();
        if (container?.blockGroupType == 'FormatContainer') {
            expect(container.format).toEqual(
                jasmine.objectContaining({
                    width: '144px',
                    minWidth: 'min-content',
                    display: 'flow-root',
                    float: 'left',
                    useBorderBox: true,
                })
            );
        }
    });

    for (const [from, to] of [
        ['mso-element:frame', 'mso-element:dropcap'],
        ['mso-element-wrap:around', 'mso-element-wrap:none'],
        ['mso-element-left:left', 'mso-element-left:right'],
        ['mso-element-frame-hspace:0pt', 'mso-element-frame-hspace:2pt'],
        ['mso-element-frame-vspace:0pt', 'mso-element-frame-vspace:2pt'],
        ['mso-element-top:0pt', 'mso-element-top:2pt'],
        ['mso-element-anchor-vertical:paragraph', 'mso-element-anchor-vertical:page'],
        ['width="144"', 'width="0"'],
        ['width="144"', 'width="-1"'],
        ['width="144"', 'width="50%"'],
        ['width="144"', 'width="auto"'],
        ['width="144"', 'width="NaN"'],
        ['width="144"', 'width="1e309"'],
        ['width="144"', ''],
        ['<table cellspacing', '<table role="presentation" cellspacing'],
        ['<table cellspacing', '<table height="24" cellspacing'],
        ['<td valign', '<td colspan="2" valign'],
        ['<td valign', '<td rowspan="0" valign'],
        ['style="padding:0pt"', 'style="padding:8px"'],
        ['mso-element-top:0pt', 'mso-element-top:0pt;mso-element:frame'],
    ]) {
        it('keeps unqualified source as a real table: ' + to, () => {
            run(wordFrameClipboard.rawHtml!.replace(from, to));
            expect(container()).toBeUndefined();
            expect(root.querySelectorAll('table').length).toBe(2);
            expect(root.textContent).toContain('Native frame text');
        });
    }

    it('does not normalize a frame inside a real table cell', () => {
        run(
            wordFrameClipboard
                .rawHtml!.replace('<!--StartFragment-->', '<!--StartFragment--><table><tr><td>')
                .replace('<!--EndFragment-->', '</td></tr></table><!--EndFragment-->')
        );
        expect(container()).toBeUndefined();
        expect(root.querySelectorAll('table').length).toBe(3);
    });

    it('preserves a real table inside the projected container', () => {
        run(
            wordFrameClipboard.rawHtml!.replace(
                'Native frame text</p>',
                'Native frame text</p><table><tr><td>Nested real table</td></tr></table>'
            )
        );
        expect(container()).toBeDefined();
        expect(
            groups(container()!).filter(group => group.blockGroupType == 'TableCell').length
        ).toBe(1);
        expect(root.querySelectorAll('table').length).toBe(2);
        expect(root.querySelector('table')!.textContent).toBe('Nested real table');
    });

    for (const tag of ['div', 'table', 'tbody', 'tr', 'td']) {
        it('does not launder a denied source ' + tag, () => {
            configure({ additionalDisallowedTags: [tag] });
            run();
            expect(container()).toBeUndefined();
            expect(root.textContent).not.toContain('Native frame text');
        });
    }

    for (const key of ['width', 'float', 'display', 'box-sizing', 'min-width']) {
        it('keeps generated DIV scalar denial authoritative: ' + key, () => {
            configure({
                styleSanitizers: { [key]: (value, tag) => (tag == 'div' ? null : value) },
            });
            run();
            expect(root.querySelectorAll('table').length).toBe(1);
            expect(root.textContent).toContain('Native frame text');
            expect(container()?.format.width).toBeUndefined();
            expect(
                root
                    .querySelector<HTMLElement>('div[style*="float"]')
                    ?.style.getPropertyValue(key) || ''
            ).toBe('');
        });
    }

    for (const [owner, attribute] of [
        ['table', 'width'],
        ['table', 'align'],
    ]) {
        it('does not recreate denied source ' + owner + '/' + attribute, () => {
            configure({
                attributeSanitizers: { [attribute]: (value, tag) => (tag == owner ? null : value) },
            });
            run();
            expect(root.querySelectorAll('table').length).toBe(1);
            expect(container()?.format.width).toBeUndefined();
        });
    }

    it('does not recreate a denied source marker', () => {
        configure({ styleSanitizers: { 'mso-element': false } });
        run();
        expect(container()).toBeUndefined();
        expect(root.querySelectorAll('table').length).toBe(2);
    });

    it('does not recreate a whole-style output denial', () => {
        configure({
            attributeSanitizers: {
                style: (value, tag) =>
                    tag == 'div' && !value.includes('mso-element') ? null : value,
            },
        });
        run();
        expect(root.querySelectorAll('table').length).toBe(1);
        expect(container()?.format.width).toBeUndefined();
        expect(root.textContent).toContain('Native frame text');
    });

    for (const key of ['size', 'float', 'display', 'borderBox'] as const) {
        it('does not restore a null parser: ' + key, () => {
            configure({}, { defaultDomToModelOptions: { formatParserOverride: { [key]: null } } });
            run();
            expect(root.querySelectorAll('table').length).toBe(1);
            expect(container()?.format.width).toBeUndefined();
        });
    }

    for (const remove of ['width', 'float', 'display', 'useBorderBox'] as const) {
        it('finalizes after a late container parser removes ' + remove, () => {
            configure(
                {},
                {
                    defaultDomToModelOptions: {
                        additionalFormatParsers: {
                            container: [
                                format => {
                                    const layout: {
                                        width?: string;
                                        float?: string;
                                        display?: string;
                                        useBorderBox?: boolean;
                                    } = format;
                                    delete layout[remove];
                                },
                            ],
                        },
                    },
                }
            );
            run(canonical);
            expect(container()?.format.width).toBeUndefined();
            expect(root.textContent).toContain('Canonical frame');
        });
    }

    it('keeps ordinary DIV/P width stripping and legacy align semantics', () => {
        run(
            '<div align="left" style="width:144px"><p>Aligned</p></div><p style="width:155px">Paragraph</p>'
        );
        expect(root.querySelector('[style*="width"]')).toBeNull();
        expect(root.querySelector('[style*="float"]')).toBeNull();
        expect(root.textContent).toContain('Aligned');
    });

    for (const content of ['Implicit text', '<br>', '<p><br></p>']) {
        it('retains a layout container for ' + content, () => {
            run(canonical.replace('<p>Canonical frame</p>', content));
            expect(container()).toBeDefined();
            expect(container()!.format.width).toBe('144px');
        });
    }

    it('renders a cacheless clone and repastes it without Word metadata', () => {
        run();
        const model = cloneModel(editor.getContentModelCopy('clean'));
        const output = document.createElement('div');
        contentModelToDom(document, output, model, createModelToDomContext());
        expect(output.innerHTML).not.toContain('mso-element');
        expect(output.querySelectorAll('table').length).toBe(1);
        configure();
        run(output.innerHTML);
        expect(container()!.format.width).toBe('144px');
        expect(root.querySelectorAll('table').length).toBe(1);
        expect(root.textContent).toContain('Native frame text');
    });

    it('does not retain empty floating remnants after whole-paragraph clear', () => {
        run();
        const node = Array.from(root.querySelectorAll('span')).find(
            node => node.textContent == 'Native frame text'
        )!.firstChild!;
        const range = document.createRange();
        range.setStart(node, 0);
        range.setEnd(node, node.textContent!.length);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        expect(root.textContent).toContain('Native frame text');
        expect(root.querySelectorAll('[style*="float"]').length).toBe(0);
        expect(root.querySelectorAll('table').length).toBe(1);
    });

    for (const width of [96, 233]) {
        for (const unbreakable of [false, true]) {
            it('uses preferred width and intrinsic minimum at ' + width + '/' + unbreakable, () => {
                const text = unbreakable
                    ? 'LongUnbreakableFrameTextWithoutAnyWhitespaceForIntrinsicSizing'
                    : 'alpha bravo charlie delta echo foxtrot '.repeat(8);
                root.style.width = '640px';
                run(
                    wordFrameClipboard
                        .rawHtml!.replace('width="144"', 'width="' + width + '"')
                        .replace('Native frame text', text)
                );
                const box = root.querySelector<HTMLElement>('div[style*="flow-root"]')!;
                expect(box).not.toBeNull();
                expect(container()!.format.width).toBe(width + 'px');
                expect(box.textContent).toBe(text.replace(/\s+$/, ''));
                if (unbreakable) {
                    expect(box.getBoundingClientRect().width).toBeGreaterThan(width);
                } else {
                    expect(box.getBoundingClientRect().width).toBe(width);
                    expect(box.getBoundingClientRect().height).toBeGreaterThan(24);
                }
            });
        }
    }

    for (const key of ['element', 'table', 'div', 'child'] as const) {
        it('keeps caller ' + key + ' processor ownership even when it delegates', () => {
            configure(
                {},
                {
                    defaultDomToModelOptions: {
                        processorOverride: {
                            [key]: (
                                group: ContentModelBlockGroup,
                                element: HTMLElement,
                                context: DomToModelContext
                            ) => {
                                if (key == 'table' && element instanceof HTMLTableElement) {
                                    context.defaultElementProcessors.table?.(
                                        group,
                                        element,
                                        context
                                    );
                                } else if (key == 'div' && element instanceof HTMLDivElement) {
                                    context.defaultElementProcessors.div?.(group, element, context);
                                } else if (key == 'child') {
                                    context.defaultElementProcessors.child(group, element, context);
                                } else {
                                    context.defaultElementProcessors.element(
                                        group,
                                        element,
                                        context
                                    );
                                }
                            },
                        },
                    },
                }
            );
            run();
            expect(container()).toBeUndefined();
            expect(root.querySelectorAll('table').length).toBe(2);
            expect(root.textContent).toContain('Native frame text');
        });
    }

    it('applies a custom float output once per uncached container render', () => {
        run();
        let calls = 0;
        const output = document.createElement('div');
        const model = cloneModel(editor.getContentModelCopy('clean'));
        contentModelToDom(
            document,
            output,
            model,
            createModelToDomContext(undefined, {
                formatApplierOverride: {
                    float: (format, element) => {
                        if (format.float) {
                            calls++;
                            element.style.float = 'right';
                        }
                    },
                },
            })
        );
        expect(calls).toBe(1);
        expect(output.querySelector<HTMLElement>('div[style*="flow-root"]')!.style.float).toBe(
            'right'
        );
    });

    it('keeps a null output applier authoritative on an uncached render', () => {
        run();
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean')),
            createModelToDomContext(undefined, { formatApplierOverride: { size: null } })
        );
        expect(output.querySelector<HTMLElement>('div[style*="flow-root"]')!.style.width).toBe('');
        expect(output.textContent).toContain('Native frame text');
    });

    it('applies non-idempotent width policy once at each actual owner', () => {
        const calls: string[] = [];
        configure({
            styleSanitizers: {
                width: (value, tag) => {
                    if (value) {
                        calls.push(tag + ':' + value);
                        return parseFloat(value) + 1 + 'px';
                    }
                    return value;
                },
            },
        });
        run();
        expect(container()!.format.width).toBe('146px');
        expect(calls.filter(value => value.startsWith('div:'))).toEqual(['div:145px']);
        expect(calls.filter(value => value == 'table:144px').length).toBe(1);
    });

    it('preserves partial clear layout without clearing unselected text', () => {
        run(wordFrameClipboard.rawHtml!.replace('Native frame text', '<b>Native frame text</b>'));
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        do {
            node = walker.nextNode();
        } while (node && node.textContent != 'Native frame text');
        expect(node).not.toBeNull();
        const range = document.createRange();
        range.setStart(node!, 0);
        range.setEnd(node!, 6);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
        clearFormat(editor);
        expect(container()!.format.width).toBe('144px');
        expect(root.textContent).toContain('Native frame text');
    });

    for (const mode of ['HTML', 'HTMLFast'] as const) {
        it('preserves canonical ownership through ' + mode + ' and a fresh generic paste', () => {
            run();
            const html =
                mode == 'HTML' ? exportContent(editor, 'HTML') : exportContent(editor, 'HTMLFast');
            expect(html).not.toContain('mso-element');
            configure();
            run(html);
            expect(container()!.format.width).toBe('144px');
            expect(root.querySelectorAll('table').length).toBe(1);
            expect(root.textContent).toContain('Native frame text');
        });
    }

    it('authorizes the whole generated style together exactly once', () => {
        let generated = 0;
        configure({
            attributeSanitizers: {
                style: (value, tag) => {
                    if (
                        tag == 'div' &&
                        value.includes('flow-root') &&
                        value.includes('float: left')
                    ) {
                        generated++;
                        return '';
                    }
                    return value;
                },
            },
        });
        run();
        expect(generated).toBe(1);
        expect(container()?.format.width).toBeUndefined();
        expect(root.querySelectorAll('table').length).toBe(1);
        expect(root.textContent).toContain('Native frame text');
    });

    it('honors a table processor supplied after Word initialization', () => {
        configure(
            {},
            {
                plugins: [
                    {
                        getName: () => 'Late table owner',
                        initialize: () => {},
                        dispose: () => {},
                        onPluginEvent: event => {
                            if (event.eventType == 'beforePaste') {
                                event.domToModelOption.processorOverride.table = (
                                    group,
                                    element,
                                    context
                                ) =>
                                    context.defaultElementProcessors.table?.(
                                        group,
                                        element,
                                        context
                                    );
                            }
                        },
                    },
                ],
            }
        );
        run();
        expect(container()).toBeUndefined();
        expect(root.querySelectorAll('table').length).toBe(2);
    });

    it('does not normalize an untyped null table processor', () => {
        configure(
            {},
            {
                plugins: [
                    {
                        getName: () => 'Untyped table veto',
                        initialize: () => {},
                        dispose: () => {},
                        onPluginEvent: event => {
                            if (event.eventType == 'beforePaste') {
                                Object.assign(event.domToModelOption.processorOverride, {
                                    table: null,
                                });
                            }
                        },
                    },
                ],
            }
        );
        run();
        expect(container()).toBeUndefined();
    });
});
