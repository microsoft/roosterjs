import { applySegmentFormat, clearFormat } from 'roosterjs-content-model-api';
import { Editor, paste, redo, undo } from 'roosterjs-content-model-core';
import {
    cloneModel,
    contentModelToDom,
    createModelToDomContext,
} from 'roosterjs-content-model-dom';
import { initEditor } from './testUtils';
import { PastePlugin } from '../../../lib/paste/PastePlugin';
import { wordRubyAlignmentClipboard } from './htmlTemplates/wordRubyAlignmentClipboard';
import type {
    ContentModelBlockGroup,
    ContentModelGeneralSegment,
    DomToModelOption,
    IEditor,
    PluginEvent,
    ValueSanitizer,
} from 'roosterjs-content-model-types';

describe('Word ruby alignment', () => {
    let editor: IEditor;
    let root: HTMLDivElement;

    beforeEach(() => {
        editor = initEditor('ruby-alignment');
        root = document.getElementById('ruby-alignment') as HTMLDivElement;
    });
    afterEach(() => {
        editor.dispose();
        root.remove();
    });

    function ruby(value: string, base = '漢字編集内容', annotation = 'あいうえ', extra = '') {
        return (
            '<ruby ' +
            extra +
            ' style="' +
            (value ? 'ruby-align:' + value : '') +
            '">' +
            base +
            '<rp>(</rp><rt>' +
            annotation +
            '</rt><rp>)</rp></ruby>'
        );
    }

    function run(body: string, word = true, head = '') {
        paste(editor, {
            ...wordRubyAlignmentClipboard,
            rawHtml:
                '<html><head>' +
                (word ? '<meta name="ProgId" content="Word.Document">' : '') +
                head +
                '</head><body><!--StartFragment--><p>Start guard</p>' +
                body +
                '<p>End guard</p><!--EndFragment--></body></html>',
        });
    }

    function alignments() {
        return Array.from(root.querySelectorAll('ruby')).map(e =>
            getComputedStyle(e).getPropertyValue('ruby-align')
        );
    }

    function configure(
        styles: Record<string, ValueSanitizer> = {},
        attributes: Record<string, ValueSanitizer> = {},
        defaults?: DomToModelOption,
        later?: (event: PluginEvent) => void
    ) {
        editor.dispose();
        root.textContent = '';
        editor = new Editor(root, {
            defaultDomToModelOptions: defaults,
            plugins: [
                new PastePlugin(undefined, {
                    styleSanitizers: styles,
                    attributeSanitizers: attributes,
                    additionalAllowedTags: [],
                    additionalDisallowedTags: [],
                }),
                {
                    getName: () => 'Ruby policy',
                    initialize: () => {},
                    dispose: () => {},
                    onPluginEvent: later,
                },
            ],
        });
    }

    function rubies(group: ContentModelBlockGroup): ContentModelGeneralSegment[] {
        const result: ContentModelGeneralSegment[] = [];
        group.blocks.forEach(block => {
            if (block.blockType == 'Paragraph') {
                block.segments.forEach(segment => {
                    if (segment.segmentType == 'General') {
                        if (segment.element.tagName == 'RUBY') {
                            result.push(segment);
                        }
                        result.push(...rubies(segment));
                    }
                });
            } else if ('blocks' in block) {
                result.push(...rubies(block));
            }
        });
        return result;
    }

    function selectRuby() {
        const range = document.createRange();
        range.selectNode(root.querySelector('ruby')!);
        editor.setDOMSelection({ type: 'range', range, isReverted: false });
    }

    it('projects native aliases and preserves controls with unchanged RP fallback text', () => {
        paste(editor, wordRubyAlignmentClipboard);
        expect(alignments()).toEqual([
            'center',
            'space-between',
            'space-between',
            'space-around',
            'start',
            'space-between',
            'space-around',
            'start',
            'start',
            'start',
            'space-around',
        ]);
        root.querySelectorAll('ruby').forEach(e => {
            expect(e.textContent).toBe('漢字編集内容(あいうえ)');
            expect(e.querySelectorAll(':scope > rp').length).toBe(2);
            expect(e.querySelectorAll(':scope > rt').length).toBe(1);
        });
    });

    it('distinguishes supplied aliases from absent alignment under an inherited center host', () => {
        root.style.setProperty('ruby-align', 'center');
        run(ruby('distribute-letter') + ruby('distribute-space') + ruby('left') + ruby(''));
        expect(alignments()).toEqual(['space-between', 'space-around', 'start', 'center']);
        expect(root.querySelectorAll('ruby')[3].style.getPropertyValue('ruby-align')).toBe('');
    });

    ['center', 'space-between', 'space-around', 'start'].forEach(value => {
        it(
            'stores modern ' + value + ' in the typed model and rebuilds without source styles',
            () => {
                run(ruby(value), false);
                const model = cloneModel(editor.getContentModelCopy('clean'), {
                    includeCachedElement: false,
                });
                const items = rubies(model);
                expect(items.length).toBe(1);
                expect(items[0].format.rubyAlign).toBe(value);
                items[0].element.removeAttribute('style');
                const output = document.createElement('div');
                contentModelToDom(document, output, model, createModelToDomContext());
                expect(output.querySelector('ruby')!.style.getPropertyValue('ruby-align')).toBe(
                    value
                );
            }
        );
    });

    it('exports cloned models and freshly repastes generically without editing metadata', () => {
        run(ruby('distribute-letter'));
        const output = document.createElement('div');
        contentModelToDom(
            document,
            output,
            cloneModel(editor.getContentModelCopy('clean'), { includeCachedElement: false }),
            createModelToDomContext()
        );
        expect(output.innerHTML).not.toContain('data-editing-info');
        configure();
        run(output.innerHTML, false);
        expect(alignments()).toEqual(['space-between']);
    });

    it('honors inline modern precedence over legacy class declarations', () => {
        run(
            ruby('center', undefined, undefined, 'class="native"'),
            true,
            '<style>.native{ruby-align:distribute-letter}</style>'
        );
        expect(alignments()).toEqual(['center']);
    });

    it('honors scoped class overrides and inline aliases over class modern values', () => {
        run(
            '<div class="scope">' +
                ruby('', undefined, undefined, 'class="native"') +
                '</div>' +
                ruby('left', undefined, undefined, 'class="modern"'),
            true,
            '<style>.native{ruby-align:distribute-space}.scope .native{ruby-align:distribute-letter}' +
                '.modern{ruby-align:center}</style>'
        );
        expect(alignments()).toEqual(['space-between', 'start']);
    });

    it('preserves inherited standard scope and explicit initial/unset resets', () => {
        run(
            '<div style="ruby-align:center">' +
                ruby('') +
                ruby('initial') +
                ruby('unset') +
                ruby('space-between') +
                '</div>',
            false
        );
        expect(alignments()).toEqual(['center', 'space-around', 'center', 'space-between']);
    });

    it('retains the established inline General paragraph context and typography', () => {
        run(
            '<p style="font:32px Yu Gothic;line-height:64px">前' +
                ruby('distribute-letter') +
                '<b>後</b></p>'
        );
        expect(alignments()).toEqual(['space-between']);
        const element = root.querySelector('ruby')!;
        expect(element.querySelector('p,div')).toBeNull();
        expect(getComputedStyle(element).fontSize).toBe('32px');
        expect(element.closest('p')!.textContent).toBe('前漢字編集内容(あいうえ)後');
    });

    it('handles short long single annotations and multiple pairs without text mutation', () => {
        run(
            ruby('distribute-letter', '漢', 'あいうえおかきく') +
                ruby('distribute-space', '漢字編集内容', 'あ') +
                '<ruby style="ruby-align:distribute-letter">漢<rt>あい</rt>字<rt>うえ</rt></ruby>'
        );
        expect(alignments()).toEqual(['space-between', 'space-around', 'space-between']);
        expect(Array.from(root.querySelectorAll('ruby')).map(e => e.textContent)).toEqual([
            '漢(あいうえおかきく)',
            '漢字編集内容(あ)',
            '漢あい字うえ',
        ]);
    });

    it('supports both directions and supplied standard writing modes', () => {
        const modes = ['horizontal-tb', 'vertical-rl', 'vertical-lr', 'sideways-lr', 'sideways-rl'];
        run(
            modes
                .map(mode =>
                    ['ltr', 'rtl']
                        .map(
                            direction =>
                                '<p style="writing-mode:' +
                                mode +
                                ';direction:' +
                                direction +
                                '">' +
                                ruby('left') +
                                '</p>'
                        )
                        .join('')
                )
                .join('')
        );
        expect(alignments()).toEqual(Array(10).fill('start'));
        expect(
            Array.from(root.querySelectorAll('ruby')).map(e => getComputedStyle(e).writingMode)
        ).toEqual(modes.reduce<string[]>((result, mode) => result.concat(mode, mode), []));
    });

    it('does not broaden unqualified Latin Bopomofo mixed or missing legacy modes', () => {
        root.style.setProperty('ruby-align', 'center');
        run(
            ruby('distribute-letter', 'Latin', 'abcd') +
                ruby('distribute-space', '漢字', 'ㄅㄆㄇ') +
                ruby('distribute-letter', '漢A', 'あい') +
                ruby('right') +
                ruby('rightvertical') +
                ruby('auto') +
                ruby('malformed')
        );
        expect(alignments()).toEqual(Array(7).fill('center'));
        expect(root.querySelector('[style*="ruby-align"]')).toBeNull();
    });

    it('does not translate legacy values for generic non-Word input', () => {
        run(ruby('distribute-letter'), false);
        expect(alignments()).toEqual(['space-around']);
    });

    it('rejects native and modern formatting through canonical property policy', () => {
        configure({ 'ruby-align': false });
        run(ruby('distribute-letter') + ruby('center'));
        expect(root.querySelector('[style*="ruby-align"]')).toBeNull();
    });

    it('rejects source style attributes and class aliases without fallback resurrection', () => {
        configure({}, { style: false });
        run(
            ruby('distribute-letter') + ruby('', undefined, undefined, 'class="native"'),
            true,
            '<style>.native{ruby-align:distribute-space}</style>'
        );
        expect(root.querySelector('[style*="ruby-align"]')).toBeNull();
    });

    it('transforms canonical aliases and modern values through property policy', () => {
        configure({ 'ruby-align': () => 'start' });
        run(ruby('distribute-letter') + ruby('center'));
        expect(alignments()).toEqual(['start', 'start']);
    });

    it('honors source attribute transforms before projecting the legacy value', () => {
        configure({}, { style: value => value.replace(/distribute-letter/g, 'left') });
        run(ruby('distribute-letter'));
        expect(alignments()).toEqual(['start']);
    });

    it('rejects malformed canonical sanitizer output instead of falling back to native formatting', () => {
        configure({ 'ruby-align': () => 'center;color:red' });
        run(ruby('distribute-letter') + ruby('space-between'));
        expect(root.querySelector('[style*="ruby-align"]')).toBeNull();
    });

    it('honors default parser disablement for modern and native values', () => {
        configure({}, {}, { formatParserOverride: { rubyAlign: null } });
        run(ruby('center') + ruby('distribute-letter'));
        expect(root.querySelector('[style*="ruby-align"]')).toBeNull();
    });

    it('honors a default parser replacement followed by canonical policy', () => {
        configure(
            { 'ruby-align': value => (value == 'start' ? 'space-around' : value) },
            {},
            {
                formatParserOverride: {
                    rubyAlign: format => {
                        format.rubyAlign = 'start';
                    },
                },
            }
        );
        run(ruby('center') + ruby('distribute-letter'));
        expect(alignments()).toEqual(['space-around', 'space-around']);
    });

    it('honors late parser replacement without reapplying a native alias', () => {
        configure({}, {}, undefined, event => {
            if (event.eventType == 'beforePaste') {
                event.domToModelOption.formatParserOverride.rubyAlign = format => {
                    format.rubyAlign = 'center';
                };
            }
        });
        run(ruby('distribute-letter'));
        expect(alignments()).toEqual(['center']);
        expect(rubies(editor.getContentModelCopy('clean'))[0].format.rubyAlign).toBe('center');
    });

    it('preserves alignment during selected formatting and undo redo', () => {
        run(ruby('distribute-letter'));
        selectRuby();
        applySegmentFormat(editor, { textColor: 'blue' });
        expect(alignments()).toEqual(['space-between']);
        expect(root.querySelector('ruby')!.textContent).toBe('漢字編集内容(あいうえ)');
        undo(editor);
        expect(alignments()).toEqual(['space-between']);
        redo(editor);
        expect(alignments()).toEqual(['space-between']);
    });

    it('clears selected alignment from typed and cached General formatting', () => {
        run(ruby('distribute-letter'));
        expect(alignments()).toEqual(['space-between']);
        selectRuby();
        clearFormat(editor);
        expect(root.querySelector('[style*="ruby-align"]')).toBeNull();
        expect(rubies(editor.getContentModelCopy('clean'))[0].format.rubyAlign).toBeUndefined();
        expect(root.querySelector('ruby')!.textContent).toBe('漢字編集内容(あいうえ)');
    });

    it('restores a pasted ruby and its alignment on undo redo', () => {
        run(ruby('distribute-space'));
        undo(editor);
        expect(root.querySelector('ruby')).toBeNull();
        redo(editor);
        expect(alignments()).toEqual(['space-around']);
        expect(rubies(editor.getContentModelCopy('clean'))[0].format.rubyAlign).toBe(
            'space-around'
        );
    });
});
