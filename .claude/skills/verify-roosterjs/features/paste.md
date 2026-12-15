# Paste

A user copies content from somewhere, such as a web page, Word, Excel, PowerPoint, OneNote, Google Sheets, or Word Online, and pastes it into the editor. RoosterJS reads the clipboard, works out where the content came from, cleans it up for that source, and merges it at the caret, keeping the source formatting by default. Right after the paste, a small "(Ctrl)" button offers other ways to paste the same content.

Status: 🟡 drafted. Eight cases are ✅ proven with rooster, and a maintain pass on 2026-12-10 saw most of the expected results below on `cc69e7f` (see [Driving it with rooster](#driving-it-with-rooster)). Still unchecked: the ribbon buttons, the Paste pane, Paste as image, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

Entry points:

-   Ctrl+V (Cmd+V on Mac): the browser's `paste` event reaches `CopyPastePlugin`, which calls `paste()` with the host's `defaultPasteType` (`normal` unless set). `core/corePlugin/copyPaste/CopyPastePlugin.ts`, `core/command/paste/paste.ts`.
-   **Paste** ribbon button (Paragraph and Main tabs): reads the clipboard with the async Clipboard API, then pastes as `normal`. `controlsV2/demoButtons/pasteButton.ts`, `demo/scripts/utils/readClipboardData.ts`.
-   **Paste as Markdown** ribbon button: the same read, pasted as `asMarkdown`. `controlsV2/demoButtons/pasteAsMarkdownButton.ts`.
-   Paste-options "(Ctrl)" button, shown after a paste that had text and HTML: Paste as is (P), Paste text (T), Paste text and merge format (M), and Paste as image (I). Each option replaces the last result, starting again from the content as it was before the first paste. `react/pasteOptions/`.
-   **API Playground → Paste** pane (demo only): keeps the last paste's clipboard data, exports or imports it as `clipboardData.json`, and pastes it again with a chosen Paste Type. `controlsV2/sidePane/apiPlayground/paste/PastePane.tsx`.

Paste types (`types/enum/PasteType.ts`, applied in `core/command/paste/mergePasteContent.ts`):

-   `normal`: keep the source formatting. Pasted text with no color of its own becomes black.
-   `mergeFormat`: use the destination's formatting, but keep the source's bold, italic, underline, and strikethrough (`dom/modelApi/editing/mergeModel.ts`).
-   `asPlainText`: paste the text only.
-   `asImage`: paste the clipboard's image, if it has one. With no image, it pastes the HTML, or else the text (`dom/domUtils/event/createPasteFragment.ts`).
-   `asMarkdown`: convert Markdown text. Needs `MarkdownPastePlugin`, and only applies when the clipboard data didn't come from a browser paste event, as with the ribbon button (`markdown/plugins/MarkdownPastePlugin.ts`).

Paste sources (`KnownPasteSourceType` in `plugins/paste/pasteSourceValidations/getDocumentSource.ts`), checked in this order; the first match wins:

-   `wordDesktop` → `plugins/paste/WordDesktop/`.
-   `excelDesktop`, `excelOnline` → `plugins/paste/Excel/`, for `normal` and `mergeFormat` only.
-   `powerPointDesktop` → `plugins/paste/PowerPoint/`.
-   `wacComponents` (Word Online) → `plugins/paste/WacComponents/`.
-   `googleSheets` → keeps the `google-sheets-html-origin` element.
-   `singleImage` → never returned today: its only caller, `PastePlugin`, doesn't pass `shouldConvertSingleImage`.
-   `excelNonNativeEvent` (an Excel `web data/shadow-workbook` item plus one table) → `plugins/paste/Excel/`, also for `normal` and `mergeFormat` only.
-   `oneNoteDesktop` → `plugins/paste/oneNote/`.
-   `default` → shared cleanup only. Every source also gets the shared parsers (links, table borders, image sizes) and `DefaultSanitizers` (`plugins/paste/PastePlugin.ts`).

Markdown auto-conversion: when `MarkdownPastePlugin` has `autoConversion` on, Markdown-looking text from a Ctrl+V is converted right after the paste. The demo turns it on; the package default is off.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html#api/paste>, or <http://localhost:3000/#api/paste> after `yarn start`. The side pane opens on **API Playground** with **Paste** selected and shows "No clipboard data available. Please paste content into the editor or import a JSON file."
2. Copy content in the source app, click in the editor, and press Ctrl+V. The pane now shows "Clipboard available. Export or paste with options below." and a small "(Ctrl)" button appears near the caret.
3. To paste another way, click "(Ctrl)" and pick an option, or press and release Ctrl, then press P, T, M, or I. You can also choose a **Paste Type** in the pane and click **Paste**.
4. To inspect the result, switch the side pane to **Content Model**. Hover a row to show 🔎 (Content), 🖹 (Format), and 🅙 (JSON); click 🔎 on "Document" to expand it.
5. **Paste** and **Paste as Markdown** are on the ribbon's Paragraph and Main tabs. The browser may ask for clipboard permission first.
6. To start clean between runs, click **Presets** → **Wipe Editor**, or press Ctrl+A and then Delete. Avoid `?preset=wipe` for now (see Gotchas).

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) pastes with a real Ctrl+V in Edge or Chrome, on the commit you name, and saves what happened.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster paste tools/rooster/samples/paste/word-desktop-nested-bullets.json --checks checks.json
yarn rooster undo
yarn rooster down
```

`paste` reloads the demo, so each paste starts empty. It prints the paste path the editor took. `PastePlugin` doesn't report the path, so rooster infers it from the processors and parsers each source adds to the `beforePaste` event (for example `wordDesktop`, seen from the `wordContainerParser` parser). It also prints which source RoosterJS's own detection rules give for the clipboard and for what the editor got, and what was lost in between when they disagree. It saves the Content Model, HTML, text, computed styles, a screenshot, and the HTML the paste event delivered, in `.personal/rooster/sessions/<name>/`.

To check a paste type other than `normal`, use the "(Ctrl)" paste options after the paste, like a user: `yarn rooster key Control t` for Paste text (`asPlainText`), or Control then `m`, `i`, or `p` for merge format, Paste as image, or Paste as is. `click --text "(Ctrl)"` and then `click --title "Paste text (T)"` is the mouse way. Add `--checks` to check the result. To type or format after a paste instead, press `key Escape` first (see Gotchas).

Samples: [`tools/rooster/samples/paste/`](../../../../tools/rooster/samples/paste/README.md) has 46 clipboards, covering every source above: 28 from the e2e tests listed below, plus 18 synthetic ones. Those are plain text, web pages, an image, Word line heights in percent, Word lists with their indent written inline, style sheets where a more specific rule comes before a later `p` rule, PowerPoint tables with a list in a cell (and a PowerPoint list outside a table as their control), a Word list with bold numbered headings and a bold item, and Word and web lists whose items carry their own italic and underline, on and off, including an item that turns italic off inside an italic block or an italic item and has one italic word again. To add one, capture it with the manual route below and pass the `.json` to `paste`. When `diff` can't see a change you know about, that's a missing sample, unless no paste can reach it (see Gotchas).

Before writing checks, paste once without them and read the `editor.html` it saves: the demo puts a heading's text straight into its `li`, and writes "Lead:" as a `<b>` inside a span it shares with the next words, so selectors written from the sample often find nothing.

Useful checks for paste (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `pasteSource`: the path the editor took: `wordDesktop`, `wacComponents`, `excel` (all three Excel sources look the same), `powerPointDesktop`, `oneNoteDesktop`, `googleSheets`, or `default`. With `"from": "editor"`, RoosterJS's rules on what the editor got, which tell `excelDesktop` from `excelOnline`. With `"from": "clipboard"`, the same rules on the clipboard as received, which works on builds from before the DevTools hook.
-   `list`: each item's nesting level, list type, text, marker text (`markerText`, the bullet or number as it shows, such as `"2.1"` or `"•"`), and left margin. For how the markers look, use `css` with `"pseudo": "::marker"`, or `"markersMatchText": ["fontSize", "fontFamily"]` to require every bullet or number to look like its own item's text. It compares each marker with the element holding its item's first text, so an item whose text sits right in its `li`, as the demo often writes it, can't fail it; the result names those items, and only `css` on `::marker` pins them. `"markersInside": "td"` requires every marker's ink to stay inside its table cell, and `"textOnMarkerLine": true` requires each item's text to start on its marker's line. After a PowerPoint paste, markers in table cells are smaller than their text on purpose (see Gotchas), so check those with `markersInside`, not `markersMatchText`.
-   `layout`: where a pasted table or list item sits in the editor, and whether it's centered; with `"within": "td"`, where it sits inside its cell. Ranges such as `"height": { "min": 1 }` work for any number.
-   `css` for text color, alignment, and spacing. For bold, italic, underline, or highlight, add `"effective": true` so it reads what the text shows, or `"piece": "Plain body"` to read one part of the element's text. Without a `selector`, `text` reads the outermost element whose whole text it is, such as a list with one item, and `piece` alone reads that text wherever it first shows in the editor; `pseudo` needs a `selector`. `dom`, `table`, `text`, `image`, and `model` for what the paste produced; then `undo` (with `"expect": { "empty": true }`, one Ctrl+Z must leave the editor empty) and `noPageErrors`.

Compare two builds, for any change to paste:

```
yarn rooster diff --base <merge-base> --candidate <head>
```

It pastes every sample into both builds and reports every difference in the Content Model, HTML, computed styles, text, and paste path, with side-by-side screenshots. On every sample it also checks that the paste was handled, that the page raised no errors, and that one Ctrl+Z put the editor back. Each difference is either intended or a bug.

For one fix's before and after, give `verify` a sample and checks instead of a kept case: `yarn rooster verify --sample <file> --checks <file> --base <sha> --candidate <sha>`. It says verified when some check fails on the base and every check passes on the candidate.

Kept cases, one per kind of check, each failing on a known-bad build and passing on a known-good one (`yarn rooster verify <case> --base <sha> --candidate <sha>`, or all of them with `yarn rooster selftest`):

-   ✅ `word-online-table-padding` (`css`, #3485): the base `c785db6` renders the "Owner" cell's `padding:0` as `1px`, and the candidate `69bbe67` renders `0px`. "Plain cell" is `2px 3px` on both, so it can't tell them apart on its own.
-   ✅ `word-desktop-nested-list` (`list`, `model`, and `layout`, #3469): on the base `7a998cc`, nested items get Word's left margin (`96px` and `144px`) on top of the list's indent, so "Compose window" starts `136px` into the editor, and nested levels get `marginTop: "1em"`. On `c9e400c`, the margins are `0px`, the item starts at `80px`, and the top margin is `"0in"`.
-   ✅ `word-heading-bold-leak` (`dom`, and `css` on `::marker` and with `effective`, #3484): the base `5da4980` wraps "Body after subsection", "Table body", and "Body after table" in `<b>`, so 6 elements are bold, and the bold "Subsection" heading's number has weight 400. `c785db6` keeps only the 3 the source made bold, and the number is 700. The `<b>` sits inside the span, so the span's own weight reads 400 on both builds. Read with `effective`, "Body after subsection" is 700 on the base and 400 on the fix.
-   ✅ `oversized-image` (`image`, #3199): on the base `80e65b7`, an image declared 3000×1500 renders `1208px` × `1500px`, squeezed to the editor's width but not its height. On `84d11b0` it renders at its natural `200px` × `100px`. Both builds predate the DevTools hook, so this case checks the DOM only.
-   ✅ `pasted-table-rows` (`table` and `text`), `undo-restores` (`undo`, both ways), and `no-page-errors` (`noPageErrors`): no fixed bug was at hand, so each known-bad build is `cc69e7f` with a planted patch, applied only to a throwaway copy. They drop a pasted table's last row (3 rows, no "Saturday"), add a second undo step (one Ctrl+Z leaves the pasted text), and throw an uncaught error after the paste.
-   ✅ `markers-inside-cell` (`list` with `markersInside`, which reads marker ink from pixels): also planted, on `cc69e7f`. Its patch takes the indent off lists in table cells, so in `word-desktop-bullets-cm-margins` the numbers' ink starts 8.5px to 9.5px outside the cell's inner edge, while each list item's own box stays inside the cell (a `layout` check with `within` passes on both builds). On `cc69e7f`, all 6 numbers stay at least 30.5px inside.

All eight were proven on 2026-12-10 by `yarn rooster selftest` with harness commit `2f785a6`, `browser` mode, and Microsoft Edge 158.0.4370.61 (headless). The same run drove the documented first drive through the command line, caught a deliberately wrong build (blocked), and found no differences between two copies of `cc69e7f` across all 37 samples. `word-online-table-padding` was also proven on 2026-12-01, 2026-12-08, and 2026-12-09.

`diff`, proven on 2026-12-10 with harness `efcb752`:

-   `c785db6` → `69bbe67` (#3485): 4 of the 37 samples changed, all Word Online, including the "Owner" cell's padding going from `1px` to `0px`. The other 33 were the same, and the house rules held on all 37.
-   `cc69e7f` against itself, twice (once in `selftest`): no differences.
-   `cc69e7f` against itself plus a planted patch that turns pasted text red (kept out of the repo), on the 32 samples the library had then: 22 changed. The other 10 give their text its own color, so a red default can't show. Border colors that only follow the text color are folded into the color change.
-   On `3abd612`, from before the DevTools hook (2026-12-09, harness `d7263cf`), `paste` with text, list, Undo, and page-error checks passed, and a Content Model check was blocked, as expected.

Older commits: `e09c2c5` predates both #3442 and the DevTools hook. With no setting, `up` installed its lockfile through this checkout's `.npmrc` registry (harness `d7263cf`). With harness `1d52e3a`, `paste` passed list-item position, `::marker` color and size, every bullet matching its own text, text color and alignment, a table that isn't centered, an empty editor after one Ctrl+Z, and no page errors.

A maintain pass on 2026-12-10 checked this page against `master` at `cc69e7f`, with harness `efcb752`, `browser` mode, Microsoft Edge 158.0.4370.61 (headless), and a healthy doctor before every paste:

-   `diff` from the last release, `d909f11` (9.63.0), to `cc69e7f`: no differences on any of the 37 samples, and the house rules held.
-   Every sample took the path this page predicts, and the four kept cases with a real fix also pass on `cc69e7f`. `selftest` re-proved all seven cases, with the same values as above.
-   The detection, Google Sheets, `shadow-workbook`, Markdown, "(Ctrl)" button, and clipboard gotchas below behaved as described. The pass also found a new one: the demo hides `xmlns:w` from detection.
-   "✅ on `cc69e7f`" in the list below means that result's rooster checks passed in this pass.

The practice loop's tune-up was proven on 2026-12-10 with harness tree `d2361b0` (what `git rev-parse <commit>:tools/rooster` gives), `browser` mode, and Microsoft Edge 158.0.4370.61 (headless):

-   `selftest` passed: the first drive, all eight cases, the wrong build, and no differences between two copies of one build across all 42 samples.
-   Where correct comes from, on `3abd612` → `0f59e67` (#3398) with a reproducer's frozen checks for three PowerPoint table samples. With no basis, `verify` said not fixed on all three, because the real fix shrinks markers in table cells. With a basis on every check, it said needs judgment on all three: only `assumption` checks failed (markers matching their text's size, and item positions whose ranges assumed full-size markers). A `report` check with `markersInside` passed on the fix and failed a build that fixes only the table. A planted bad fix that shrinks the markers in a later, separate edit came back not fixed: one Ctrl+Z (`map`) left the table.
-   `diff` now reads the style each piece of text shows. On `acfec82` → `282eea5`, `word-desktop-list-fonts` lists `Text "Subsection": fontWeight 700 → 400`, which only the Content Model showed before. On `5da4980` → `c785db6`, the new `word-desktop-bold-list-heading` lists `Text "Label every tray": fontWeight 400 → 700`. On `3abd612` → `0f59e67`, the new PowerPoint table samples show `Elements: table 0 → 1, …`, and their control stays the same. `c785db6` → `69bbe67` still changes 4 of the 42 samples, all Word Online.
-   Builds: a patched build of `0f59e67` that reused its kept install was ready in 62 seconds, against 297 and 366 seconds for fresh installs before, and its bundle matched the unpatched build byte for byte. With `ROOSTER_BUILD_CACHE`, a second checkout used a build copied in by hand, and the first checkout reused the second's build and its kept install. On Node 24.14.0 for Windows, `doctor` now exits 0 after "Healthy." instead of crashing.

The edge sweep's samples were proven on 2026-12-11 with harness tree `c3ed0a8`, `browser` mode, and Microsoft Edge 158.0.4370.61 (headless), on `master` at `b88c6b3`. Two versions of the fix for list items' own italic and underline (#3521) ran as patches, kept out of the repo: the first, `abaac10`, and the corrected one, `958831f`, which leaves out only `italic: true` and `underline: true`.

-   `b88c6b3` → `abaac10`: 4 of the 46 samples changed, all four new ones, and only where an item turns italic or underline on. In `word-desktop-list-italic-underline`, `Text "Tent poles, in the blue bag": fontStyle normal → italic` and `Text "Sleeping bags for everyone": textDecorationLine none → underline`; the italic-style item and Word's numbered Heading 4 turned italic, and so did the italic items in both web lists. The other 42 samples were the same. `958831f` changed the same samples the same way, and `abaac10` → `958831f` was the same on all 46.
-   A practice patch that leaves out only `italic: false` and `underline: false` (kept out of the repo) changed one sample: `web-italic-item-table-list`, with `Text "tested": fontStyle italic → normal`. That's the case a reviewer found, in the one sample where the base puts a list item inside italic.
-   So no paste tells the first version from the corrected one: the first version also stops list items from implying italic, which takes away the context the bug needs (see Gotchas). The corrected version's unit tests cover it.
-   `c785db6` → `69bbe67` (#3485) still changes 4 of the 46 samples, all Word Online.

To capture a new sample, or for anything rooster can't drive yet, use the manual route:

1. Capture: paste the real content once with Ctrl+V. In the Paste pane, open **Advanced actions** and tick "Should mask the text content in clipboard". It replaces the plain text and the text between HTML tags with ■, but leaves attributes, links, and images alone. Style rules count as text between tags: unless they sit inside an HTML comment, as Word writes them, a masked capture loses its style sheet. Click **Export Clipboard Data** to save `clipboardData.json`, keep it in `.personal/`, and check that it's public-safe before sharing it. The repo's Google Sheets fixture shows the same ■ runs, even in its `<style>`.
2. Replay: **Import Clipboard Data**, choose a **Paste Type**, and click **Paste**. This calls `paste()` directly, so it skips the browser paste event and `CopyPastePlugin`. It replays a fixture; it doesn't prove Ctrl+V works.
3. Read after the paste: the computed styles of the pasted elements (for example, `getComputedStyle(li).listStyleType`) and the Content Model pane.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/paste/e2e/` unless noted. The repo's test command runs them: `yarn test:fast --testPathPattern=paste`.

-   Word: body text around numbered headings, in bullets, and in or after tables keeps the body font (Aptos, 10pt, black, normal weight); bold lead-ins stay bold, and heading colors stay. `cmPasteFromWordTest.ts` "E2E isolate Word list fonts from following paragraphs and tables" (Chrome only). The normal weight is ✅ proven by rooster (`word-heading-bold-leak`, above), and all of it is ✅ on `cc69e7f`.
-   Word: numbered headings keep their labels (1, 2.1, 3.1) as inside list markers, start flush with the editor's left edge, and keep their top spacing; an ordinary bullet list keeps 40px left padding. `cmPasteFromWordTest.ts` "E2E preserve Word numbered heading labels and spacing" (Chrome only). ✅ on `cc69e7f`.
-   Word: nested list levels get no top margin. `wordNestedListMarginTest.ts` (Chrome only). ✅ Proven by rooster (`word-desktop-nested-list`, above).
-   Word: in a list without Word's fake bullet markup (the bullet written as text), each bullet or number uses its own item's font and size, not a stale font from an earlier element. `packages/roosterjs-content-model-plugins/test/paste/word/processPastedContentFromWordDesktopTest.ts` "List item format holder should use its own font, not a stale font from a previous element, when there is no Word fake bullet markup" (#3471). When Word writes the bullet as text in the Symbol font, the marker keeps Symbol (same file, "List with Headings in sub level 1"). Both ✅ on `cc69e7f`.
-   Word Online: numbered headings keep labels such as 2.1.1 and their color, start flush left, and keep text on the marker line; plain body text after them stays black and normal weight. `cmPasteFromWacTest.ts` "Preserve Word Online outline labels, alignment, and heading marker fonts". ✅ on `cc69e7f`, including text on the marker line (`list` with `textOnMarkerLine`, which also passes on both sides of #3485).
-   Word Online: table cell padding, 8pt superscripts and subscripts, and bullet indents are kept. `cmPasteFromWacTest.ts` "Preserve Word Online table padding and explicitly sized superscripts and subscripts". The cell padding is ✅ proven by rooster (`word-online-table-padding`, above), and all of it is ✅ on `cc69e7f`.
-   Word Online: empty paragraphs after tables keep their height and lose the selection highlight, and no extra lines appear. `cmPasteFromWacTest.ts` "Preserve empty Word Online paragraphs after tables without adding lines to populated paragraphs". ✅ on `cc69e7f`, including the heights: all five paragraphs are 17.6px tall (`layout` with `"height": { "min": 1 }`). Before #3485 (`c785db6`), the sample came out with only 2 paragraphs.
-   Excel desktop, Excel Online, and Excel `shadow-workbook` pastes run the Excel handler (`cmPasteFromExcelTest.ts`, `cmPasteFromExcelOnlineTest.ts`, `cmPasteFromExcelNonNativeTest.ts`, each "E2E"). Borderless cells get a `1px solid rgb(212, 212, 212)` border (`cmPasteFromExcelNonNativeTest.ts`). ✅ on `cc69e7f` for Excel desktop and Excel Online; the `shadow-workbook` sample can't reach the Excel handler with Ctrl+V (see Gotchas).
-   Excel: cell text color is kept. `cmPasteFromExcelOnlineTest.ts` "E2E Table with table cells with text color"; `cmPasteFromExcelTest.ts` "Copy Table with text color in cell" (Chrome only). ✅ on `cc69e7f`.
-   `asImage` with an image on the clipboard inserts one image and skips the Excel handler. `cmPasteFromExcelTest.ts` "E2E paste as image".
-   An HTML table keeps its cell borders. `cmPasteTest.ts` "Paste Table and keep borders" (Chrome only). ✅ on `cc69e7f`.
-   PowerPoint and OneNote pastes run their handlers and match full expected Content Models (`cmPasteFromPowerPointDesktopTest.ts`, `cmPasteFromOneNoteTest.ts`). Their paths are ✅ on `cc69e7f`; the models weren't compared. Google Sheets content stays inside its `google-sheets-html-origin` element, around the table (`cmPasteFromGoggleSheetsTest.ts`, Chrome only).
-   PowerPoint: a table whose cells hold lists pastes as one table, with each list inside its cell. Markers of lists in cells drop the list's font size, so wide numbers stay inside the cell. Lists outside tables keep their marker size. `packages/roosterjs-content-model-plugins/test/paste/powerPoint/processPastedContentFromPowerPointTest.ts` "processPastedContentFromPowerPoint list handling" (#3398). ✅ on `cc69e7f`: `powerpoint-table-bulleted-cell`, `powerpoint-table-numbered-cell`, and `powerpoint-table-big-numbers` each paste as one table with the PowerPoint rows and cells and the list in its cell; the markers are 14px against 24px text (37.3px for the 28pt numbers that start at 9), and their ink stays inside the cell. In `powerpoint-bullets-outside-table`, the bullets stay 24px like their text.
-   `normal` makes uncolored text black, except in an image-only paste; `windowtext` becomes black. `asPlainText` takes the current format and drops bold, italic, and underline; `mergeFormat` takes the current size and color and keeps bold, italic, and underline. `packages/roosterjs-content-model-core/test/command/paste/mergePasteContentTest.ts` and `pasteTest.ts`. Black for uncolored text and for `windowtext` is ✅ on `cc69e7f`. So are both paste types, through the "(Ctrl)" options by keyboard and by mouse: red 24px Georgia text with bold, italic, and underline came out as the empty editor's Calibri 11pt black with no emphasis for `asPlainText`, and in 11pt black with its bold, italic, and underline for `mergeFormat`.

Needs maintainer confirmation:

-   Expected results in Safari, Firefox, Edge, Android, and iOS for the Chrome-only tests above.
-   Expected results for sources with no e2e test, such as web pages and other editors.
-   Whether `singleImage` should be reachable from `PastePlugin`.
-   Which paste options should appear, and when. Today all four always appear, so Paste as image shows even with no image on the clipboard (`react/pasteOptions/`).
-   Expected list spacing and image alignment after a paste with `WordLikeStyles` on.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   Detection reads markup, so trimming a fixture can change the path. Word desktop needs `xmlns:w` on `<html>` or `<meta name="ProgId" content="Word.Document">` (`dom/domUtils/retrieveDocumentMetadata.ts`); in the demo, only the `<meta>` counts (see below). Word Online needs a match for `WAC_IDENTIFY_SELECTOR` (`plugins/paste/WacComponents/constants.ts`): Word Online list markup, image wrappers, comment highlights, or table helper `div`s. A table-only fixture without them can fall through to `default`. Check the result against that source's expected shape, or spy on the handler in a test as the e2e tests do.
-   Excel handling runs only for `normal` and `mergeFormat` (`plugins/paste/PastePlugin.ts`). Core `pasteTest.ts` "Excel Online | Plain Text" checks that a plain-text paste skips it, and `cmPasteFromExcelTest.ts` "E2E paste as image" checks the same for an image paste. The default border is skipped when the host sets `allowExcelNoBorderTable` (demo: Editor Options → Plugins → Paste → "Do not add border for Excel table").
-   On Android, RoosterJS leaves the paste to the browser unless the clipboard has a text item or a typed file; Office apps put an untyped file there (`shouldPreventDefaultPaste` in `CopyPastePlugin.ts`).
-   Safari strips Word's clipboard metadata, so Word detection falls back to scanning the raw HTML (`isWordDesktopDocument.ts`). Real Safari runs need `yarn test:safari` on macOS.
-   The demo turns on Markdown auto-conversion, so Markdown-looking text changes right after Ctrl+V; the package default is off. Replayed JSON keeps the captured `pasteNativeEvent` flag, so Markdown handling follows how the content was first pasted, not how you replay it.
-   The Paste pane records a paste only while the side pane is open and API Playground has Paste selected (`MainPane.tsx` attaches side-pane plugins only then; `ApiPlaygroundPane.tsx` forwards events to the selected entry).
-   The ribbon Paste buttons need clipboard-read permission. Without it they silently do nothing (`readClipboardData` returns null); that's "couldn't run".
-   The "(Ctrl)" button only appears after a paste with both text and `text/html`, so a sample with no text, like `word-desktop-nested-bullets`, never shows it. While it shows, pressing Ctrl opens its options (`createPasteOptionPlugin.ts`). A shortcut the editor handles, such as Ctrl+I, still applies, since `ShortcutPlugin` takes it alone (`willHandleEventExclusively`), but the options stay open. While they're open, the left and right arrows move between them, and the next P, T, M, or I, or Enter, pastes again over the result. Other keys, and Ctrl chords the editor has no shortcut for, such as Ctrl+Home, close the button and then act as usual; Escape only closes it. So to type or format right after a paste, press Escape first. `yarn rooster key` and `click` say what happened to the button. Seen with rooster on `b88c6b3`, which builds the same demo bundle as `cc69e7f` and `6ddabe4`.
-   Editing commands start from the editor's live Content Model, which can hold a format the page doesn't show. On `b88c6b3`, `word-desktop-list-italic-underline` pastes "Tent poles, in the blue bag" upright, but the live model has `italic: true` on that item and its text. So the first Ctrl+I on it writes `italic: false`, a `font-style: normal` span with no visible change, and the second puts `italic: true` back, still upright. `content-model.json`, the page re-parsed, has no italic on that item; `content-model-live.json`, which rooster saves next to it, is what Ctrl+I acts on. Before simulating a fix with keyboard formatting, read the live model, and check what changed on the page, not just that a command ran.
-   `itChromeOnly` tests run only in Chrome; Edge and Firefox skip them. `yarn test:fast` runs Chrome: on `cc69e7f`, `yarn test:fast --testPathPattern=cmPasteFromWordTest` ran all 8 tests, 7 of them Chrome-only. On commits before #3340 (2026-05-12), `itChromeOnly` reads a `browser` setting that no Karma config sets, so those tests never run there, in any browser.
-   The `WordLikeStyles` experimental feature (#3482) changes list spacing and image alignment. Record whether it was on.
-   A bullet or number is its `li`'s `::marker`, so it takes its font, size, and color from the `li`. The editor writes those onto the `li` from each ListItem's `formatHolder.format` in the Content Model (`dom/modelToDom/handlers/handleListItem.ts`), so a marker can differ from its text when that format is stale. Check markers with `css` and `"pseudo": "::marker"`, or `list` with `markersMatchText`. Word's Symbol-font bullets keep Symbol on the marker, as the tests expect, so `markersMatchText` with `fontFamily` fails on them; compare `fontSize` there.
-   After a PowerPoint paste, a list in a table cell has markers smaller than its text, by design: the PowerPoint handler drops the list's font size from markers in cells so wide numbers fit (#3398). So `markersMatchText` fails in table cells after a PowerPoint paste. To check that the numbers stay inside the cell, use `list` with `"markersInside": "td"`. With `powerpoint-table-big-numbers`, it fails a build that fixes the table but keeps the 28pt numbers (the ink of "10." starts 2.6px outside the cell) and passes the real fix (at least 30.4px inside). Neither `markersMatchText` nor a check of where each item's box starts tells those two apart.
-   The editor writes bold, italic, and underline as `<b>`, `<i>`, and `<u>` inside each segment's span, so the span's own computed `fontWeight` can read 400 while its text is bold. Check text formatting with `css` and `"effective": true`, or with the Content Model.
-   Underline and strikethrough are decorations a child can't remove: an element draws them across everything inside it ([`text-decoration`](https://developer.mozilla.org/en-US/docs/Web/CSS/text-decoration)). So when a fix touches them, check removing them too (Ctrl+U on part of the text), not only adding them. Read that part with `piece`: its own computed style says `none` even while a parent's underline runs through it.
-   Some contexts can't be reached by paste. When the editor writes a list item, the item's text skips any format the `<li>` already shows: its `formatHolder` format, stacked on whatever the surroundings imply (`dom/modelToDom/handlers/handleListItem.ts`). In the demo, only a list item can make italic implied around another list item: the default implied formats (`dom/config/defaultContentModelFormatMap.ts`) have no italic, links imply underline only for their own text, and the demo's override only sets `p` margins. So once a fix stops list items from implying italic, nothing implies it, and how a list item passes on `italic: false` can't show in any paste. Cover that with a unit test. On the base, `web-italic-item-table-list` puts a list item inside an italic item, so a change that drops only `italic: false` shows there.
-   Google Sheets detection can't fire in the demo. The demo turns pasted HTML into a document with DOMPurify (`demo/scripts/utils/trustedHTMLHandler.ts`), which removes the unknown `<google-sheets-html-origin>` element before `isGoogleSheetDocument` looks for it, so a Google Sheets paste takes the `default` path, through Ctrl+V and the Paste pane alike. A host with its own `trustedHTMLHandler` may differ. Needs maintainer confirmation that this is intended.
-   The same DOMPurify step drops prefixed `<html>` attributes, such as `xmlns:w` and Excel's `xmlns:x`, before detection. So in the demo, Word desktop is detected only from its ProgId `<meta>`, and Excel desktop is detected as Excel Online, which runs the same handler. A trimmed Word fixture with `xmlns:w` but no ProgId takes `default` (seen with rooster on `cc69e7f`; `received-clipboard.html` still has `xmlns:w`). `paste` now says so on every such paste: by RoosterJS's rules the clipboard is `wordDesktop` (or `excelDesktop`), but the editor got `default` (or `excelOnline`), because `xmlns:w` (or `xmlns:x`) was lost. Needs maintainer confirmation that this is intended.
-   A Ctrl+V paste event doesn't carry web custom clipboard formats such as Excel's `web data/shadow-workbook`, even when they're on the clipboard, so `excelNonNativeEvent` isn't reachable with Ctrl+V. It's for apps that read the clipboard themselves; the ribbon's Paste button, which reads it with the async Clipboard API, may reach it (not checked).
-   With `?preset=wipe` in the URL, clicking **Paste** in the Paste pane can leave the editor empty while the "(Ctrl)" button still appears; without the preset it works. A likely cause: `MainPane.renderEditor` reads `?preset` and applies it every time it runs. Whether clicking **Paste** makes it run again isn't confirmed, so treat it as a possible demo bug and clear the editor with Ctrl+A and Delete instead.
-   The browser rewrites HTML that a script puts on the clipboard. Edge 158 keeps Word's `<html>` attributes, `<meta name=ProgId>`, `<style>`, and conditional comments, but wraps a fragment in `<html><head></head><body>` and turns `<![if !supportLists]>` into `<!--[if !supportLists]-->`. `received-clipboard.html` in each rooster result shows what the paste event delivered.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours, and parallel runs don't touch each other's. With `--headed`, the browser uses the system clipboard.
