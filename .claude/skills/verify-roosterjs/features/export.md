# Export

A user clicks **Export** and picks as HTML, as HTML (fast version), or as Plain Text, and the demo opens a new window with the editor's content in that form. Export reads a copy, so the editor's content, its selection, and dark mode stay as they were, and exporting isn't an edit, so it takes no undo step. The one change is that a click on **Export** ends an image edit in progress, which writes the image. as HTML renders the Content Model; the fast version copies the editor's own HTML and turns dark mode colors back to light ones; as Plain Text gives the text, with each paragraph, list item, and table cell on its own line. Plugins clean their temporary content out of the copy first, such as an entity's or an image edit's. A host calls `exportContent` with its own options; with no mode, it gets the fast version.

Status: 🟢 completed. 7 scenarios pass with rooster on `265593d` (2026-12-18). rooster can't read the new window, so they check what export has to leave alone in the editor: its content, its selection, dark mode, and the undo history, with no page errors; the window is checked by hand (see [Driving it with rooster](#driving-it-with-rooster)). Every export fix since the Content Model came in changed only what the window shows, so none could be calibrated. Instead, a planted bug, the fast version working on the editor itself instead of a copy, makes `export-in-dark-mode`'s checks fail. It can't reach as HTML or as Plain Text, and in light mode `export-as-html-fast` passes with it, so the other six scenarios' checks aren't calibrated. Two findings need maintainer confirmation, both seen only in the export window, so no checks file can hold them: as Plain Text writes the text into the window as HTML, so text that looks like a tag, such as `<b>`, shows as formatting (DOMPurify still sanitizes it, so it's a display problem, not an injection); and it keeps a pasted text's own line breaks and spaces, which the editor doesn't show (see Gotchas). Still unchecked: the export window, except by hand in headless Edge; entities, links, horizontal lines, and an image being edited; the API's `PlainTextFast` mode, which the demo doesn't offer; export from the separate window; and browsers and operating systems other than Edge on Windows. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **Export** (demo): an arrow with a menu, among the buttons at the right end of the row of tabs, between Dark Mode and Open in a separate window (`controlsV2/demoButtons/exportContentButton.ts`, `controlsV2/mainPane/MainPane.tsx`). Its menu has as HTML, as HTML (fast version), and as Plain Text. Each opens a new, blank window with `window.open()`, cleans the result with DOMPurify as a whole document, and writes it there with `document.write`. Unlike Zoom and Dark Mode, it doesn't put the focus back in the editor.
-   **as HTML**: `exportContent(editor, 'HTML', options)` takes a copy of the Content Model without the selection (`getContentModelCopy('clean')`, #2491), renders it into a new element, and broadcasts `extractContentWithDom` so plugins can clean that element (`core/command/exportContent/exportContent.ts`). The demo passes `defaultContentModelFormatOverride` with no margins for paragraphs and wraps the result in `<html><head><style>p{margin-top:0;margin-bottom:0;}</style></head><body>…</body></html>`, so a paragraph whose margins aren't the default gets them written out (#3097).
-   **as HTML (fast version)**: `exportContent(editor, 'HTMLFast')` copies the editor's DOM into a separate HTML document (`getClonedRoot` in `core/editor/core/DOMHelperImpl.ts`, #2805; a separate document since #3170, by default since #3327), and in dark mode turns the copy's colors, table borders included, back to light ones (#3109, #3216). Then it broadcasts `extractContentWithDom`. The demo adds no `<style>`.
-   **as Plain Text**: `exportContent(editor, 'PlainText', callbacks)` turns a copy of the Content Model into text (`dom/modelToText/contentModelToText.ts`): paragraphs, line breaks, list items, and table cells each end a line with `\r\n`; a horizontal line is 40 underscores; an entity in a line is its text, and an entity block is an empty line; and an image is a space, unless a callback says otherwise (#2605). The demo's callback gives `[Image]`, and it puts the text inside `<pre>`.
-   **Cleaning the copy** (`extractContentWithDom`): the entity plugin removes each entity's `contentEditable` and asks its owner for its final content with `replaceTemporaryContent` (`core/corePlugin/entity/EntityPlugin.ts`); the image-edit plugin removes `data-editing-info` from images (`plugins/imageEdit/ImageEditPlugin.ts`); the horizontal-line plugin removes the wrapper it puts around a line it's editing (`plugins/horizontalLineEdit/HorizontalLineEditPlugin.ts`); and the keyboard crop controls stay out (#3481). It's one of the few events plugins still get during a ribbon live preview (`core/coreApi/triggerEvent/triggerEvent.ts`).
-   **Elsewhere**: `exportContent` also has `PlainTextFast`, the editor's `textContent`, which the demo doesn't offer. `EditorAdapter` uses it for the legacy `getContent` (`packages/roosterjs-editor-adapter/lib/editor/EditorAdapter.ts`), which the demo doesn't use.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Type, format, paste, or insert a table, a list, or an image.
3. Click **Export**, the arrow among the buttons at the right end of the row of tabs, between Dark Mode and Open in a separate window. It shows only an icon; its accessible name is "Export".
4. Pick **as HTML**, **as HTML (fast version)**, or **as Plain Text**. A new tab or window opens with the result. Its address is `about:blank`, so to read its HTML, open the browser's DevTools there.
5. Go back to the demo and click in the editor before typing again: Export leaves the focus on its button.
6. In dark mode, the two HTML exports have light mode colors.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives export with scenarios, as the [tables map](tables.md#driving-it-with-rooster) does: JSON files of steps a user takes, played with `play`. A step clicks **Export** by its label, `{ "click": { "label": "Export" } }`, then a menu item by its text. as HTML (fast version) also contains the text as HTML, so pick as HTML with `{ "click": { "text": "as HTML", "nth": 0 } }`. Every step acts like a user, through the ribbon, the keyboard, and the mouse, never through editor APIs.

rooster's checks read the editor, and the export goes to a new window, which they can't see. So the scenarios check what export has to leave alone, after the export: the editor's content, its selection, dark mode, and that one Ctrl+Z still undoes the edit before the export, with no page errors.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/export/export-in-dark-mode.json --checks tools/rooster/scenarios/export/_checks/export-in-dark-mode.json
yarn rooster click --label Export
yarn rooster click --text "as Plain Text"
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/export/`](../../../../tools/rooster/scenarios/export/)); each ends by exporting, unless it says otherwise:

-   `export-as-html`: makes a numbered list of two items from the Paragraph tab, then exports as HTML.
-   `export-as-html-fast`: pastes `../images/_image.html`, a 200 x 100 image and two lines of text, then exports as HTML (fast version).
-   `export-as-plain-text`: inserts a 2x2 table and types in each cell, then exports as Plain Text.
-   `export-in-dark-mode`: types a red line, switches to dark mode, types more, then exports as HTML (fast version).
-   `export-in-dark-mode-as-html`: the same, exporting as HTML.
-   `export-with-cells-selected`: inserts a 2x2 table, types in the first row, drags across it to select it, then exports as HTML.
-   `export-every-way-then-type`: types a word, exports it every way the menu offers, then clicks in the editor and types more.

They aren't in the default `diff`, for the same reason as tables' scenarios: they click their build's ribbon. For any change to export, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/export
```

Useful checks for export (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `table`, `list`, `image`, and `text` show the editor's content is as it was.
-   `css` with no selector reads the editor itself, which stays `rgb(51, 51, 51)` with white text in dark mode, and `"piece"` reads one part of the text, such as a red word's dark red. `dom` with `[style*="--darkColor"]` counts the dark mode colors left in the HTML.
-   `model` with `where` and `isSelected` counts selected cells; `css` on a `td` reads the selection's gray, `rgb(198, 198, 198)`.
-   `undo` and `noPageErrors`.

Export changes nothing in the editor's HTML unless an image edit is in progress (see Gotchas), so rooster's undo check counts the edit before it. Each scenario but `export-every-way-then-type` ends with the export.

Every export fix since the Content Model came in changed only what the export window shows, which rooster can't read, so none could be calibrated:

-   #3216 (table borders in dark mode, for the fast version), #3097 (paragraph margins in as HTML), #3170 (a separate document, so a plugin setting an image's `src` in the copy doesn't download it), and #3109, which added the fast version: the window's HTML, or what the browser downloads.
-   #2491 (no selection in the export), #2531 (the whole editor with a logical root), #2566 (an extra empty line in plain text), and #2605 (plain text callbacks): the window's content. Their commits, from March to May 2024, don't build with rooster either: the [dark mode map](dark-mode.md#driving-it-with-rooster) found March 2024 builds stop on generated files `yarn rooster build` doesn't make, and the [copy and cut](copy-cut.md#driving-it-with-rooster) and [pickers](picker.md#driving-it-with-rooster) maps found April and May 2024 builds stop on 419 TypeScript errors.

Instead, a planted bug shows that `export-in-dark-mode`'s checks see a change to the editor, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `30bae2b` (what `git rev-parse <commit>:tools/rooster` gives once these files are committed). `_planted-export-on-the-editor.patch` makes `getClonedRoot` return the editor's own element instead of a copy. Only the fast version calls it, so with the patch, the fast version turns the editor's own colors to light ones in dark mode. With it, `export-in-dark-mode` fails: the red shows light red, `rgb(200, 38, 19)`, on the dark gray, no `var()` colors are left, and one Ctrl+Z no longer undoes the typing. Without it, the scenario passes:

```
yarn rooster verify --sample tools/rooster/scenarios/export/export-in-dark-mode.json --checks tools/rooster/scenarios/export/_checks/export-in-dark-mode.json --base 265593d --base-patch tools/rooster/scenarios/export/_planted-export-on-the-editor.patch --candidate 265593d
```

The patch can't reach as HTML or as Plain Text, and in light mode, `export-as-html-fast` passes with it (`run --patch`, same browser and harness tree), since its editor has nothing the fast version changes there. So the other six scenarios' checks aren't calibrated.

On `265593d`, with the same browser and harness tree, all 7 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`). Their checks on the editor are assumptions, since no test exports from a live editor and reads it back (see Needs maintainer confirmation); the house rules are the map's. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/export`, found no differences, and the house rules held on every scenario.

What rooster can't drive yet, by hand in the demo, after each export in a new tab: open DevTools there and read the `<html>` element. What each shows, seen in headless Edge on `265593d`:

-   as HTML: the `<style>` with no paragraph margins in `<head>`, then the content, with each line in a `div` with the demo's default font, `font-family: Calibri; font-size: 11pt; color: rgb(0, 0, 0)`. A pasted paragraph keeps its own `margin-top: 1em; margin-bottom: 1em`.
-   as HTML (fast version): the editor's HTML, without the `<style>`. In dark mode, its colors are the light ones, such as `color: rgb(200, 38, 19)` for red, with no `var(--darkColor…)`.
-   as Plain Text: `<pre>` with one line per paragraph, list item, and table cell, such as `Intro`, `A1`, `B1`, `A2`, and `B2` for a line and a 2x2 table, with no list numbers, and `[Image]` for an image. A text's own line breaks and spaces show too (see Gotchas).

An export bug's PR gives its starting content as a scenario in `tools/rooster/scenarios/export/`, with its checks in `_checks/`, as [the tables map says](tables.md#driving-it-with-rooster) for a table bug; since rooster can't read the window, its "Try it yourself" says what to look for in the export window's DevTools, on the public demo and on the PR's preview.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-core/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `exportContent`. None of the tests cited here are Chrome-only.

-   as HTML renders a copy of the Content Model without the selection, then lets plugins clean it. `command/exportContent/exportContentTest.ts` "HTML" and "HTML with options". Not checked with rooster (the export window).
-   The fast version copies the editor's DOM into a separate document, lets plugins clean the copy, and in dark mode turns the copy's colors, table borders included, back to light ones. `editor/core/DOMHelperImplTest.ts` "getClonedRoot"; `exportContentTest.ts` "HTMLFast in light mode" and "HTMLFast in dark mode". Not checked with rooster (the export window).
-   Plain text puts paragraphs, line breaks, list items, and table cells on their own lines with `\r\n`, a horizontal line as 40 underscores, an entity in a line as its text, and an image as a space, unless a callback, like the demo's `[Image]`, says otherwise. `packages/roosterjs-content-model-dom/test/modelToText/contentModelToTextTest.ts` "model with paragraphs", "model with paragraph and br", "model with list", "model with table", "model with divider (HR)", "model with entity" (an entity in a line), "model with paragraph and image", and "With callbacks"; `exportContentTest.ts` "PlainText with callback". Not checked with rooster (the export window).
-   Plugins clean their temporary content out of the copy: entities get `replaceTemporaryContent`, images lose their edit info, horizontal line wrappers go away, and the keyboard crop controls stay out. `corePlugin/entity/EntityPluginTest.ts` "ExtractContentWithDom event", "Has entity"; `packages/roosterjs-content-model-plugins/test/imageEdit/ImageEditPluginTest.ts` "extractContentWithDom"; `packages/roosterjs-content-model-plugins/test/horizontalLineEdit/HorizontalLineEditPluginTest.ts` "removes editing wrappers from exported DOM"; `packages/roosterjs-content-model-plugins/test/imageEdit/Cropper/keyboardCropTest.ts` "keeps focus UI out of exported content". Not checked with rooster.
-   One Ctrl+Z undoes each scenario's last edit, and exporting isn't one. That's the map's house rule; no test asserts it for export. It held in every scenario, and no export raised a page error.

Needs maintainer confirmation:

-   Whether exporting should leave the editor as it was: its content, its selection, and dark mode. Every mode works on a copy (see Sub-features), but no test exports from a live editor and reads it back. Seen with rooster on `265593d`: the list, the image, the table, and the text are unchanged, two selected cells stay selected, and the editor stays dark, with the red still dark red and the model still light red, after either HTML export. The scenarios' checks on the editor are assumptions until this is confirmed.
-   Whether a click on **Export** should end an image edit in progress, which writes the image, a change rooster's undo check counts (see Gotchas).
-   Whether as Plain Text should show text that looks like a tag as written (see Gotchas). rooster can't read the export window, so no checks file holds it; it was seen by hand in headless Edge on `265593d`.
-   Whether as Plain Text should keep a pasted text's own line breaks and spaces, which the editor shows as one space (see Gotchas). Seen the same way.
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   **Export** shows only an arrow, so click it by its label. It's not on the ribbon under the tabs; it's among the buttons at the right end of the row of tabs.
-   as HTML (fast version) contains the text as HTML: a rooster step that clicks as HTML by its text needs `"nth": 0`.
-   The export goes to a new window, which rooster's checks can't read. In a person's browser, it opens as a new tab or window whose address is `about:blank`, so read its HTML in DevTools there.
-   Export leaves the focus on its button, so keys typed right after it don't reach the editor until a click in the editor: in a rooster session, typing right after an export changed nothing (seen on `265593d`). rooster sends keys to whatever has the focus, and its undo check puts the focus back in the editor first, so `export-every-way-then-type` clicks in the editor before typing.
-   as Plain Text writes the text into the window as HTML, inside `<pre>`, without escaping it (`exportContentButton.ts`). DOMPurify still sanitizes it, as it does the HTML exports, so scripts are stripped and it only changes how the text shows: text that looks like a tag becomes one. Typed `Hello <b>bold</b> & more` shows as "Hello **bold** & more", with the tags gone (seen in headless Edge on `265593d`). The HTML exports escape it, as `Hello &lt;b&gt;bold&lt;/b&gt; &amp; more`. `exportContent` returns the right text; it's the demo's window. Needs maintainer confirmation.
-   Plain text keeps a text's own line breaks and spaces, which the editor shows as one space: after pasting `_image.html`, whose source puts a line break and four spaces before "Text after the image.", the editor shows that text on the image's line, and as Plain Text shows `[Image]`, then the text on its own line after four spaces (seen in headless Edge on `265593d`). The editor's HTML keeps them in the text, and `contentModelToText` copies the text as it is. Needs maintainer confirmation.
-   A click on Export ends an image edit first, so the export gets the finished image, not the edit's frame (seen in headless Edge on `265593d`). rooster's undo check counts that as a change, so no scenario exports while an image shows its handles.
-   Both HTML exports keep the editor's own markup, such as the `data-editing-info` a table or a list carries for later edits (seen in headless Edge on `265593d`).
-   Dark mode switches change the editor's HTML but take no undo step, so the dark mode scenarios type after switching, as the [dark mode map](dark-mode.md#gotchas) says.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which `export-as-html-fast` overwrites.
-   The scenarios ran on Windows, and macOS isn't checked. On a Mac, Playwright sends Edge some keys with a Mac editing command (`macEditingCommands` in playwright-core 1.65.1): Shift+Home as `moveToBeginningOfDocumentAndModifySelection`, which selects to the start of the whole document, the same here, since the line is the only one, and End as `scrollToEndOfDocument`, a scroll that doesn't move the caret (both in `export-in-dark-mode` and `export-in-dark-mode-as-html`). So on a Mac, End leaves "Red text" selected, " stays dark" would replace it, and those two scenarios' checks would fail. It drops every `insert…` command, so Enter goes out with no editing command (`export-as-html`), and Tab has no Mac command at all (`export-as-plain-text`, `export-with-cells-selected`). rooster's paste in `export-as-html-fast` is Cmd+V, which goes with `paste`, and the undo house rule's Cmd+Z goes with `undo`.
