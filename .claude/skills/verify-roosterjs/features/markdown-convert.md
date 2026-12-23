# Markdown convert

A user turns Markdown text into editor content, or editor content into Markdown. In the demo, that's the side pane's Markdown Editor: type Markdown and click Convert, or click Create Markdown from editor content. Markdown copied as text and pasted with Ctrl+V is converted too, since the demo turns on auto-conversion, and the Paragraph tab's Paste as Markdown converts the clipboard on request. The conversion is the `roosterjs-content-model-markdown` package. Formatting typed with Markdown markers, such as `*bold*`, is [Markdown typing](markdown-typing.md), and how a paste works in general is [paste](paste.md).

Status: 🟢 completed. 12 samples pass with rooster on `3dafc3a` (2026-12-17), and checks on them caught four fixed bugs on the commits before the fixes: #3480, #3434, #3405, and #3365 (see [Driving it with rooster](#driving-it-with-rooster)). Still unchecked: the pane's Empty line and RTL options, images, quotes and lists inside each other, links in headings and tables, table styles from `tableStyles` (#3483), Undo auto-converted markdown, Paste as Markdown, a clipboard with HTML that isn't a thin wrapper, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **The Markdown Editor pane** (`controlsV2/sidePane/MarkdownPane/MarkdownPane.tsx`; `MarkdownPanePlugin.ts` registers it as the `plainText` side pane) has a text box and four buttons. **Convert** replaces everything in the editor with the box's Markdown, converted by `convertMarkdownToContentModel`, as one undo step. **Create Markdown from editor content** replaces the box's text with the editor's content as Markdown, from `convertContentModelToMarkdown`. **Clear** empties the box, and **Clear editor** empties the editor. Above the box, **Empty line** (Preserve, Remove, or Merge, the default) and **RTL** set how Convert reads the Markdown.
-   **Markdown to content** reads one line at a time (`markdown/markdownToModel/processor/markdownProcessor.ts`):
    -   `#` to `######` and a space make headings 1 to 6, bold, at sizes from 2em to 0.67em (`markdown/constants/headings.ts`).
    -   Exactly `---` makes a horizontal line.
    -   Lines that start and end with `|` make a table when the second is a divider like `|:---|---:|` and at least one row follows it; otherwise they stay paragraphs. The colons align each column, and the table gets black borders unless the host passes `tableStyles` (`markdown/markdownToModel/creators/createTableFromMarkdown.ts`, #3483).
    -   `>` and a space make a quote. `-`, `*`, or `+` and a space make a bullet, and any spaces before it make a second level, but no deeper. A number, a period, and a space, like `1.`, make a numbered item, and a new numbered list starts at its own first number (#3405).
    -   Within a line (`markdown/markdownToModel/utils/parseInlineSegments.ts`): `**bold**`, `*italic*`, `~~strikethrough~~`, `[text](url)` links, and `![alt](url)` images, for http, https, relative, `data:`, and `blob:` URLs. An opening marker must come before a non-space. A backslash before punctuation shows the punctuation as typed (#3365).
    -   Empty lines follow `emptyLine`: with merge, the first empty line after text is dropped, a second makes an empty paragraph, and any more are dropped; preserve keeps each as an empty paragraph; remove drops them all.
-   **Content to Markdown** (`markdown/modelToMarkdown/`) writes headings with `#`; bold, italic, and strikethrough with `**`, `*`, and `~~`, with spaces moved outside the markers (#3343); links and images (an image without alt text gets "image"); bullets and numbers, with a second level indented; quotes; tables, as the first row, a divider with each column's alignment, and the other rows; and horizontal lines as `---`. It leaves out underline, code, colors, fonts, and sizes.
-   **Auto-conversion on paste** (`markdown/plugins/MarkdownPastePlugin.ts`, #3381). After a paste from Ctrl+V (`pasteNativeEvent`), with `autoConversion` on, the plugin converts the pasted text when `isPastedContentMarkdown` says it's Markdown. The ribbon's Paste reads the clipboard itself, so its paste has no `pasteNativeEvent` and isn't converted (`controlsV2/demoButtons/pasteButton.ts`).

    -   The text has a Markdown line, a heading, quote, bullet, number, exactly `---`, or table row, or a link, image, bold, italic, or strikethrough anywhere (`markdown/publicApi/isContentMarkdown.ts`). Four or more dashes don't count (#3434).
    -   Any HTML on the clipboard only wraps the same text: `div`, `p`, `br`, and `span`, with no attributes but `class`, `style`, and `data-` ones (`markdown/publicApi/isPastedContentMarkdown.ts`).

    The plugin then merges the converted Markdown into the content as it was before the paste. Headings keep their tags and sizes, and Markdown's bold, italic, and strikethrough stay, while the text takes the rest of the format at the caret, such as its font and color (#3443, #3480). The conversion is part of the paste's undo step, unless `undoConversion` is on: then it takes an undo snapshot first, so Ctrl+Z takes back just the conversion. The package's default turns both off. The demo turns on `autoConversion` (#3480) and leaves `undoConversion` off (`controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`).

-   **Paste as Markdown** on the Paragraph tab (`controlsV2/demoButtons/pasteAsMarkdownButton.ts`) reads the clipboard and pastes it as `asMarkdown`, which the plugin converts before the paste when it's Markdown ([paste](paste.md)).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click **Show side pane**, on the right edge, then **Markdown Editor**. Opening <https://microsoft.github.io/roosterjs/index.html#plainText> does both.
3. Type Markdown in the box and click **Convert**. The editor now holds only the converted Markdown; to put back what it had, click in the editor and press Ctrl+Z (Cmd+Z on a Mac).
4. Click **Create Markdown from editor content** to see the editor's content as Markdown in the box. **Clear** empties the box, and **Clear editor** empties the editor.
5. To paste Markdown, copy it from a plain-text editor, such as Notepad, click in the editor, and press Ctrl+V. To change how pastes convert, click **Editor Options** in the side pane, open **Plugins**, and use **Auto convert pasted markdown** and **Undo auto-converted markdown** under **MarkdownPaste**. Each change re-creates the editor and keeps its content.
6. **Paste as Markdown** is the last button on the **Paragraph** tab. The browser may ask for permission to read the clipboard.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives Markdown convert two ways. Scenarios open the Markdown Editor, type Markdown into its box, and click its buttons. Clipboard samples, plain text like a copy from Notepad, are pasted with Ctrl+V.

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/markdown-convert/pane-table.json --checks tools/rooster/scenarios/markdown-convert/_checks/pane-table.json
yarn rooster play tools/rooster/scenarios/markdown-convert/paste-markdown.json --checks tools/rooster/scenarios/markdown-convert/_checks/paste-markdown.json
yarn rooster down
```

Samples ([`tools/rooster/scenarios/markdown-convert/`](../../../../tools/rooster/scenarios/markdown-convert/)). The `pane-` ones open the Markdown Editor; most type Markdown and click Convert:

-   `pane-headings-rule-and-quote`: two headings, a line of text, `---`, and a quote.
-   `pane-emphasis-and-link`: bold, italic, strikethrough, and a link.
-   `pane-lists`: bullets with an indented item, and numbers.
-   `pane-table`: a table whose second column is aligned right.
-   `pane-numbered-lists-restart`: two numbered lists split by a paragraph, each starting at 1.
-   `pane-escaped-asterisks`: asterisks escaped with backslashes, outside and inside italic text.
-   `pane-round-trip-table`: inserts a 2x2 table from the ribbon and types in it, then clicks Create Markdown from editor content, Clear editor, and Convert.
-   `pane-round-trip-numbered-list`: a numbered list that starts at 5, converted, then Create Markdown from editor content, Clear editor, and Convert again. It backs a finding (see Gotchas).
-   `paste-markdown`: pastes a heading, a line with bold in it, and two bullets.
-   `paste-plain-text-with-dashes`: pastes a short note with blank lines and a line of four dashes.
-   `paste-windows-path`: pastes a heading and a line with a Windows path. It backs a finding.
-   `paste-text-option`: pastes `_vscode-notes.json`, Markdown inside a thin HTML wrapper the way a code editor copies it, so the "(Ctrl)" paste options show, then picks Paste text with Control, T. It backs a finding.

The clipboards were written by hand as plain text, and `_vscode-notes.json` as a code editor's HTML; no app made them. For any change to the Markdown package or the Markdown paste plugin, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/markdown-convert
```

Useful checks: `text` and `dom` for headings, `b`, `i`, `s`, `a` with its `href`, `hr`, and `blockquote`; `list` for each item's level, type, and number (`markerText`); `table` for cells; `css` with `effective` for a heading's size and font; and `undo` and `noPageErrors`.

Things to know when writing a scenario for the pane:

-   The pane's buttons have no labels, and Convert and Clear editor match more than one element on the page: "Convert" is also in the pane's own heading, "Convert Markdown to content model", the hidden Text Utilities pane has its own Clear editor, and Playwright counts a collapsed pane's buttons as visible. A `text` target "Convert" works, since rooster takes the visible match whose whole text it is, but two visible buttons are exactly "Clear editor". The steps click both with Playwright selectors anchored on the Markdown Editor's box, such as `textarea[title='Plain Text Editor'] + div > button:text-is('Convert')`. Create Markdown from editor content is unique, so a `text` target works.
-   Typing in the box is slow, since rooster reads the editor after each keystroke typed outside it: under two keystrokes a second. Keep each scenario's Markdown short.
-   The scenarios here check the Markdown that Create Markdown from editor content writes with a round trip, converting it back, since they were written when rooster's checks looked only inside the editor; a `text` check with `"page": true` reads the box now, and a screenshot shows the Markdown itself.
-   Before #3480, the demo turned auto-conversion off. A person turns it on with Editor Options → Plugins → Auto convert pasted markdown, and a step can click it (`summary:has-text('Plugins')`, then `div:text-is('Auto convert pasted markdown') > input`). For `verify` on those builds, [`_auto-conversion-on.patch`](../../../../tools/rooster/scenarios/markdown-convert/_auto-conversion-on.patch) is the one line of #3480's own demo change, so the build starts with it on, the way that person's would: pass it as `--base-patch` and, when the fix is older too, `--candidate-patch`.

Fixes proven with `verify --sample <sample> --checks <file>` on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `639dcc8` (what `git rev-parse <commit>:tools/rooster` gives). Each sample's checks are in [`_checks/`](../../../../tools/rooster/scenarios/markdown-convert/_checks/), with the same name and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/markdown-convert/pane-numbered-lists-restart.json --checks tools/rooster/scenarios/markdown-convert/_checks/pane-numbered-lists-restart.json --base 89a4ff5 --candidate cd2c125
```

Each one's checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3480 (`fc2d5c2` with the patch → `523bf94`): in `paste-markdown`, the base gives the pasted heading the size at the caret, 14.67px like the body text, and the fix keeps the heading's own size, 28px. Both keep it a heading, in Calibri and black.
-   #3434 (`8d5e38c` → `c7f9fc0`, both with the patch): in `paste-plain-text-with-dashes`, the base takes the four dashes for Markdown and converts the note, so both blank lines go and it shows four lines; the fix pastes the note as it is, six lines with both blank ones.
-   #3405 (`89a4ff5` → `cd2c125`): in `pane-numbered-lists-restart`, the base numbers the second list 3 and 4, carrying on from the first, and the fix starts it at 1 again, as written.
-   #3365 (`fabbe9a` → `a41a6ea`): in `pane-escaped-asterisks`, the base shows the backslashes, turns the first line italic, and ends the second line's italic at its escaped asterisk; the fix shows `*not italic*` as typed and upright, and keeps `italic * still italic` italic all the way through.

Every sample also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change.

On `3dafc3a`, whose product code is `master` at `11d5a33` (#3602's branch changes only `tools/rooster/` and `.claude/skills/verify-roosterjs/`), with the same browser and harness tree, all 12 samples passed their checks in `_checks/` (`run --sample <sample> --checks _checks/<sample>.json --sha 3dafc3a`) and kept the house rules. `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/markdown-convert`, found no differences. Three more checks files keep findings' assumptions and fail on master on purpose (see Gotchas): `pane-round-trip-numbered-list-keeps-its-start.json`, `paste-windows-path-stays-whole.json`, and `paste-text-option-keeps-the-markdown.json`.

For anything rooster can't drive yet, use the demo by hand. A `text` check with `"page": true` and the selector `textarea[title='Plain Text Editor']` reads the Markdown Editor's box, such as the Markdown that Create Markdown from editor content writes, but no scenario here does yet. Paste as Markdown reads the clipboard itself, so a `clipboard` step puts the Markdown there without a paste first; it fires no paste event, so a `received` check doesn't see it.

A Markdown convert bug's PR follows [The PR for a bug](../SKILL.md#the-pr-for-a-bug). For a paste, its sample is the text a person copied, such as from Notepad, saved as the Paste pane's `clipboardData.json` in `tools/rooster/samples/paste/` with its `provenance`; this map's own clipboards, like `paste-markdown.json`, are examples that sit with its scenarios. For the pane, it's a scenario in `tools/rooster/scenarios/markdown-convert/` that types the Markdown. Each comes with its checks, linked by a permalink at the PR's head. Its "Try it yourself" gives the Markdown and the steps for the public demo and the PR's preview: open the Markdown Editor, type it, and click Convert, or copy it from a plain-text editor and press Ctrl+V.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-markdown/test/` unless noted; run them with `yarn test:fast --testPathPattern=roosterjs-content-model-markdown`.

-   `#` and `##` make heading 1 and 2, and `>` with a space a quote. `markdownToModel/creators/createParagraphFromMarkdownTest.ts` "should have heading 1" and "should have heading 2"; `markdownToModel/processor/markdownProcessorTest.ts` "paragraph after blockquote ", which converts `> text`. ✅ on `3dafc3a`.
-   `**bold** *italic* ~~strike~~` make bold, italic, and strikethrough, and `[text](url)` a link. `markdownToModel/utils/parseInlineSegmentsTest.ts` "should parse bold, italic and strikethrough combined" and "should parse a markdown link". ✅ on `3dafc3a`.
-   `-` makes a bullet, spaces before it a second level, and `1.` a number. `markdownToModel/creators/createListFromMarkdownTest.ts` "should return list item for UL | -", "should return a second level list item for UL | -" (three spaces, as `pane-lists` types), and the first "should return list item for OL" (`1. text`). ✅ on `3dafc3a`.
-   A Markdown table becomes a table, aligned as its divider says, with black borders. `markdownToModel/creators/createTableFromMarkdownTest.ts` "should return table with two rows and two columns with alignment" and "applies plain markdown table styles by default". ✅ on `3dafc3a`.
-   A numbered list after a paragraph starts at its own first number. `markdownToModel/convertMarkdownToContentModelTest.ts` "should restart numbering for a new ordered list separated by a paragraph" (#3405). ✅ on `3dafc3a`.
-   An escaped asterisk shows as typed, without its backslash, and doesn't start or end italic. `markdownToModel/utils/parseInlineSegmentsTest.ts` "should treat an escaped asterisk as literal and not start italic" and "should still parse formatting around escaped markers" (#3365), with the same two lines `pane-escaped-asterisks` types. ✅ on `3dafc3a`.
-   A table written out by Create Markdown from editor content converts back to the same cells. `modelToMarkdown/creators/createMakrdownTableTest.ts` "should return table with two rows and two columns" and `markdownToModel/creators/createTableFromMarkdownTest.ts` "should return table with two rows and two columns". ✅ on `3dafc3a`, for a table inserted from the ribbon.
-   Markdown pasted with Ctrl+V is converted when auto-conversion is on: `plugins/MarkdownPastePluginTest.ts` "converts markdown on contentChanged Paste when autoConversion is true". Its heading keeps its tag and size and takes the font and color at the caret: "preserves the h1 tag and font size while inheriting other target formatting" (#3480), and the same for h2. Its bold stays bold: "preserves markdown emphasis while inheriting target strikethrough=false". ✅ on `3dafc3a`.
-   Four dashes aren't Markdown, and text that isn't Markdown isn't converted. `publicApi/isContentMarkdownTest.ts` "should not detect more than three dashes as a horizontal rule" (#3434); `plugins/MarkdownPastePluginTest.ts` "does not convert non-markdown content on contentChanged Paste when autoConversion is true". ✅ on `3dafc3a`, for a note whose only Markdown-looking line is four dashes. #3434's description says four or more dashes shouldn't make text count as Markdown, so the note pastes as it is; no test asserts the blank lines that show it, so those two checks' basis is `report`.
-   With `undoConversion` off, the plugin takes no undo snapshot of its own: `plugins/MarkdownPastePluginTest.ts` "does not take an undo snapshot when undoConversion is false". One Ctrl+Z took back the paste and the conversion together on `3dafc3a`.
-   One Ctrl+Z undoes the last change. That's the map's house rule. It held in every sample.

Needs maintainer confirmation:

-   That exactly `---` converts to a horizontal line: the converter does it (`markdown/markdownToModel/processor/markdownProcessor.ts`), and `pane-headings-rule-and-quote` saw it on `3dafc3a`, but the tests assert only that `---` counts as Markdown and that a horizontal line is written out as `---`.
-   Three findings: a backslash followed by `n` splits a line, Paste text converts Markdown again, and a numbered list's start number is lost on the way to Markdown (see Gotchas).
-   Whether Markdown convert should read the markers [Markdown typing](markdown-typing.md) formats: typing `*word*` makes it bold, and converting it makes it italic.
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   Convert replaces the whole editor, not just the selection, and Create Markdown from editor content replaces the whole box.
-   **A backslash followed by `n` splits a line.** The converter's default line split matches a real line break and also the two characters `\n` (`/\r\n|\r|\\n|\n/` in `markdown/markdownToModel/processor/markdownProcessor.ts`), so a Windows path like `C:\new\tools` in Markdown breaks into "C:" and "ew\tools", and the `n` is lost (seen with rooster on `3dafc3a`, pasting and in the pane). It's `convertMarkdownToContentModel`'s documented default (its comment gives the pattern), so the question is whether pastes and the pane should use it. No test covers a backslash followed by `n`. Needs maintainer confirmation; `_checks/paste-windows-path-stays-whole.json` keeps the assumption that the path stays whole, and fails on master on purpose.
-   **Paste text converts Markdown again.** When the clipboard has HTML, the "(Ctrl)" paste options show after the paste (`react/pasteOptions/plugin/createPasteOptionPlugin.ts`), and Paste text pastes the clipboard again as `asPlainText`. That paste still carries the Ctrl+V's `pasteNativeEvent`, and the plugin doesn't check the paste type, so it converts the Markdown again: after Paste text, `# Notes` is still a heading and `**bold**` still bold (seen with rooster on `3dafc3a`). Ctrl+Shift+V, the browser's paste as plain text, is converted too (seen with rooster on `3dafc3a`), and with the demo's options, Ctrl+Z takes back the whole paste. So from the keyboard, there's no way to keep pasted Markdown as typed without turning off auto-conversion or turning on Undo auto-converted markdown. The ribbon's Paste keeps it, since it reads the clipboard itself and its paste has no `pasteNativeEvent` (seen with rooster on `3dafc3a`). Needs maintainer confirmation; `_checks/paste-text-option-keeps-the-markdown.json` keeps the assumption that Paste text keeps the Markdown as typed, and fails on master on purpose.
-   **A numbered list's start number is lost on the way to Markdown.** Convert starts `5. Five` at 5 (`markdownToModel/creators/createListFromMarkdownTest.ts` "should use the marker number as startNumberOverride for OL"), but Create Markdown from editor content numbers every list from 1, so after a round trip the list starts at 1 (seen with rooster on `3dafc3a`). No test covers a start number in that direction. Needs maintainer confirmation; `_checks/pane-round-trip-numbered-list-keeps-its-start.json` keeps the assumption that it starts at 5 again, and fails on master on purpose.
-   This is standard Markdown, unlike what [Markdown typing](markdown-typing.md) formats: `*word*` is italic and `**word**` bold. There's no `_italic_`, `__bold__`, inline code, code block, or heading underlined with `===`, and lists go two levels deep at most.
-   Auto-conversion needs the browser's paste event: Ctrl+V and Ctrl+Shift+V convert, and so do the "(Ctrl)" paste options' pastes after one, but the ribbon's Paste doesn't. It also needs the clipboard's HTML, if any, to be a thin wrapper of the text. Markdown copied from a page that renders it pastes as that page's HTML, not as Markdown. A plain-text clipboard gets no "(Ctrl)" paste options at all: the plugin shows them only when the clipboard has HTML.
-   A pasted heading keeps its own size relative to the editor: 28px in the demo, where the body text is 11pt (14.67px).
-   Editor Options checkboxes have no labels; reach them with selectors, as above. Each option click re-creates the editor. It keeps the content and the undo history, but it forgets typing that isn't in an undo snapshot yet (see [Markdown typing](markdown-typing.md#gotchas)), so a scenario changes options first.
-   The steps ran on Windows, and macOS isn't checked. Shortcuts are written as `ControlOrMeta+<key>`, which is Cmd on a Mac. There, Playwright sends rooster's paste, Cmd+V, with the Mac editing command `paste`, and the undo house rule's Cmd+Z with `undo`. The new lines typed in the pane's box press Enter, which goes alone, since Playwright leaves out Enter's `insertNewline` in Chromium. Tab, in `pane-round-trip-table`, Control then t, in `paste-text-option`, and typed characters have no Mac command. Control on its own is the "(Ctrl)" paste options' key on every platform.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which a sample that pastes overwrites.
