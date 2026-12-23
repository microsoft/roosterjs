# Copy and cut

A user selects text, list items, table cells, or an image, copies it with Ctrl+C or cuts it with Ctrl+X, and pastes it with Ctrl+V, back in the editor or in another app. The editor writes the clipboard itself: it trims a copy of its Content Model to the selection, writes that as HTML and as plain text, and cancels the browser's own copy. A cut also deletes the selection, as one change that one Ctrl+Z undoes. Pasting is its own area, [paste](paste.md). This page covers what a copy or a cut puts on the clipboard, what a cut leaves behind, and what pasting it back into the editor gives.

Status: 🟢 completed. 16 scenarios pass with rooster on `3dafc3a` (2026-12-17), and checks on them caught three fixed bugs on the commits before the fixes: #3000, #3302, and #3399 (see [Driving it with rooster](#driving-it-with-rooster)). Most of what the scenarios check is still an assumption, because no test copies something and pastes it back. Still unchecked: Copy image and Cut image from the right-click menu, copying to or from other apps, a selection that starts just before a table (#2287), entities, dark mode, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **Ctrl+C** (Cmd+C on Mac): the browser's `copy` event reaches `CopyPastePlugin` (`core/corePlugin/copyPaste/CopyPastePlugin.ts`), which gets the content from `getContentForCopy` (`core/command/cutCopy/getContentForCopy.ts`). That takes a copy of the Content Model and trims it to the selection (`trimModelForSelection` in `dom/domUtils/selection/`: `pruneUnselectedModel`, and for selected cells, `preprocessTable`). When the selection starts just before a table and the selected text is in its first cell, `adjustSelectionForCopyCut` drops that start, so the copy is the selected text, not the cell (#2287). It writes the trimmed model as HTML into a detached `div`, wrapping a table in a `div` of its own, and fires `beforeCutCopy` with that `div` as `clonedRoot`, so a plugin can change it. Then it puts the `div`'s HTML on the clipboard as `text/html`, and its plain text as `text/plain` (`contentModelToText`, read back from the `div` since #3356), and cancels the browser's copy.
-   **Ctrl+X** (Cmd+X): the same, then one `formatContentModel` call deletes the selection with `ChangeSource.Cut`: `deleteSelection` with the `deleteEmptyList` step (`core/corePlugin/copyPaste/utils/deleteEmptyList.ts`). A cut in the middle of a list leaves an empty item where the cut items were. When the first cut item has nothing before it, or what's before it was cut too, and the cut empties what comes after it, `deleteEmptyList` turns that item into a plain line, so a cut of a whole list at the top of the editor leaves no empty bullet (#2248).
-   **Shift+Delete**: with text selected, the editor leaves it to the browser, which fires a cut (`plugins/edit/keyboardDelete.ts`, #2585). With a whole row, a whole column, or the whole table selected, the editor deletes them instead (#3270), and nothing goes on the clipboard (see Needs maintainer confirmation).
-   **Copy image** and **Cut image**, in an image's right-click menu, call `document.execCommand('copy')` or `('cut')`, so they go through the same events (`react/contextMenu/menus/createImageEditMenuProvider.tsx`; on in the demo through the `imageMenu` option).
-   The ribbon has no Copy or Cut button. Its **Paste** button (Paragraph tab) reads the clipboard itself (see [paste](paste.md)).
-   **Pasting back**: Ctrl+V pastes the copy through the editor's paste code ([paste](paste.md)). Copied cells pasted into a cell fill the table from that cell, adding rows and columns as needed (`mergeModel`, `dom/modelApi/editing/mergeModel.ts`). With the caret right after a table, they join it as rows (#3449). Each pasted cell's merge with the cell above is reset (#3399), so a copy of a cell merged down a column pastes one row tall, with empty cells under it. A copy of cells merged across columns keeps its merge (seen with rooster on `3dafc3a`).
-   **`beforeCutCopy`** (`types/event/BeforeCutCopyEvent.ts`): a host or plugin can change `clonedRoot`, and since #3356 the plain text follows its changes. No plugin in the demo changes it. The Event Viewer pane lists each one, with `isCut`.
-   **`CustomCopyCut`** has graduated. #3000 added it so the editor writes the clipboard itself, instead of letting the browser copy a hidden `div` that held the selection, and turned it on in the demo. #3178 made that the only path, and #3205 moved the flag to `GraduatedExperimentalFeature`, which is kept only for backward compatibility. The demo's Experimental features list no longer shows it.
-   **Safari**: with an image selected, `adjustImageSelectionOnSafari` turns the image selection into a range around the image when the copy or cut event arrives, not on keydown, which in Safari stopped Cmd+C and Cmd+X from copying (`core/command/cutCopy/adjustImageSelectionOnSafari.ts`, #2792).
-   `getContentForCopy` is a public API of `roosterjs-content-model-core` (#3182): it returns the HTML and the text that a copy or cut of the current selection puts on the clipboard.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type, or paste something to copy.
3. Select what to copy. Drag across text, or use Shift with the arrow keys, Home, and End. Drag from one table cell to another to select cells; they turn gray. Click an image to select it; a frame with handles appears around it.
4. Press Ctrl+C to copy, or Ctrl+X or Shift+Delete to cut. For an image, right-click it for Copy image or Cut image.
5. Click where it should go and press Ctrl+V. Right after the paste, the "(Ctrl)" button offers Paste text (press Ctrl, then T), which pastes the plain text the copy wrote instead.
6. Ctrl+Z undoes the paste, or the cut.
7. To watch copies and cuts, open the side pane's Event Viewer (`#event` at the end of the URL): each one shows up as `beforeCutCopy`, with `isCut`.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives copy and cut with [scenarios](../../../../tools/rooster/README.md#scenarios): JSON files of steps a user takes, played with `play`. A step presses `ControlOrMeta+c`, `ControlOrMeta+x`, or `Shift+Delete`, and a later one presses `ControlOrMeta+v` where the content should go. Each headless browser has its own clipboard, so a copy in a scenario pastes back in the same scenario without touching yours. Write shortcuts as `ControlOrMeta+<key>`, which is Ctrl on Windows and Linux and Cmd on a Mac. Select with Home or End and a count of `Shift+ArrowLeft` or `Shift+ArrowRight`, not by word: Ctrl+Right lands at the start of the next word on Windows, and at the end of the current one on Linux.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/copy-cut/copy-row-below-table.json --checks tools/rooster/scenarios/copy-cut/_checks/copy-row-below-table.json
yarn rooster click --cell 1,0      # the second row's first cell
yarn rooster key ControlOrMeta+v   # pastes the copied row again, from that cell
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/copy-cut/`](../../../../tools/rooster/scenarios/copy-cut/)); each starts from an empty editor:

-   `copy-bold-red-word`: types "Plain bold", makes "bold" bold and red, copies it, and pastes it on a new line.
-   `copy-across-paragraphs`: copies from the middle of one line to the middle of the next, and pastes it on a new line.
-   `cut-across-paragraphs`: cuts from the middle of one line to the middle of the next. It ends with the cut, so the house rule's Ctrl+Z checks that one undo brings it back.
-   `shift-delete-then-paste`: cuts a line with Shift+Delete and pastes it at the end of the next line.
-   `copy-list-items`: copies two items of a bulleted list and pastes them after a line below the list.
-   `cut-list-items`: cuts the middle two items of a four-item bulleted list.
-   `cut-whole-list-after-a-line`: types a line, then a two-item bulleted list and a line after it, and cuts both items.
-   `copy-row-below-table`: copies a table's first row and pastes it right after the table.
-   `copy-row-paste-as-text`: the same, then picks Paste text from the "(Ctrl)" options.
-   `copy-word-into-shaded-cell`: copies a word from A1 and pastes it into B1, shaded yellow.
-   `paste-split-cells-into-table`: splits A1 horizontally, into two cells side by side, and B1 vertically, so A1's halves span two rows, then copies the halves and pastes them into B3.
-   `paste-merged-cells-into-table`: merges column A into one cell and column B into another, then copies both and pastes them into C1.
-   `shift-delete-row-then-paste`: copies a word, selects a table's first row, presses Shift+Delete, and pastes below the table.
-   `cut-text-and-table`: types a line, adds a table below it, selects everything, and cuts.
-   `copy-image`: pastes a small image, clicks it, copies it, and pastes it right after itself.
-   `cut-image-to-next-line`: pastes a small image, types a line below it, cuts the image, and pastes it at the end of that line. It ends with the paste (see Gotchas).

Like the table scenarios, they aren't in the default `diff`. For any change to copy, cut, or pasting the editor's own content back, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/copy-cut
```

Useful checks for copy and cut (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `text` for what's left and what pasted back.
-   `dom` with `:scope > div` for the editor's lines, and with `td` or `td[rowspan]` and `text` for cells.
-   `table`, `list`, and `image`.
-   `css` with `"effective": true` for the format a copy kept, including the background behind its text.
-   `undo` and `noPageErrors`.

What rooster can't do yet, or no scenario here does yet, and the manual route:

-   Read the clipboard without a paste. A `received` check reads what a paste event got, so a copy then a Ctrl+V shows what the copy put there, but the scenarios here were written before it: they check what lands in the editor after the paste back, and Paste text stands in for reading `text/plain`. By hand: open the API Playground's Paste pane (`#api/paste`), copy, paste with Ctrl+V, then click **Export Clipboard Data**, which saves the HTML and text the paste got.
-   Copy image and Cut image, on an image's right-click menu. A `rightClick` step opens the menu, but no scenario here does yet. By hand: right-click an image, pick Copy image or Cut image, then click elsewhere and press Ctrl+V.
-   Undo a cut of a clicked image. Ctrl+X there makes two changes in one key: Ctrl ends the image's editing and writes the image back without its frame, then the cut deletes it. One Ctrl+Z undoes only the cut. rooster's undo check compares the editor without the frame, so it can check that, but no scenario does yet: `cut-image-to-next-line` ends with the paste.
-   Build commits from May 2024. The demo builds of #2659's commits (`2b5d0a5` and `ffdb5bd`) fail with 419 TypeScript errors, most of them in the legacy `roosterjs-editor-*` packages, so #2659 isn't calibrated.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `84f0774` (what `git rev-parse <commit>:tools/rooster` gives). These builds predate the DevTools hook (#3455), so the checks read the DOM only. Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/copy-cut/_checks/), with the same name as the scenario and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/copy-cut/copy-word-into-shaded-cell.json --checks tools/rooster/scenarios/copy-cut/_checks/copy-word-into-shaded-cell.json --base ab2bb52 --candidate e103fd2
```

Each scenario's checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3000 (`ab2bb52` → `e103fd2`): in `copy-word-into-shaded-cell`, the base pastes the word on a white box in the yellow cell. Its copy went through a hidden `div` with a white background, and the browser wrote that background onto the copied word (`background-color: rgb(255, 255, 255)`). With the fix, the editor writes the clipboard from its own HTML, so the word shows on the yellow. #3000 also turned `CustomCopyCut` on in the demo, which is what lets the demo show it.
-   #3302 (`33090f1` → `a199764`): in `paste-merged-cells-into-table`, the base throws "Cannot read properties of undefined (reading 'cells')" and pastes nothing. The fix pastes M and N into C1 and D1.
-   #3399 (`0f59e67` → `4e8f7ca`): in `paste-split-cells-into-table`, the base pastes X and Y as cells two rows tall, merged with the cells under them. The fix pastes them one row tall.

Every scenario also kept the house rules on both builds: no page errors, other than the error #3302 fixes, and one Ctrl+Z undid its last change.

Checked, and not calibrated:

-   #3356 builds the plain text from `clonedRoot` after `beforeCutCopy`, which matters when a plugin changes the copy. No plugin in the demo changes it, and `diff` of `1b17aad` and `48760de`, the commits before and with the fix, found no differences in these scenarios (DOM only: both builds predate the DevTools hook), so these scenarios can't see it.
-   #2813 named the hidden `div` that copies went through before #3000, for hosts that watch focus. Nothing in the demo shows it, and since #3182 the copy's `div` isn't added to the page at all.
-   #2659 fixed #2578, where cutting text together with a table left the table behind. `cut-text-and-table` covers that case on `3dafc3a`, but rooster can't build the fix's commits (see above).
-   #2792 changes only Safari's copy of a selected image, and rooster drives Edge and Chrome.

On `3dafc3a`, the tip of #3602, whose `packages/` and `demo/` are master's at `11d5a33`, with the same browser on Windows 11 and the same harness tree, all 16 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`). The two files that hold this page's findings, `_checks/shift-delete-row-then-paste-as-cut.json` and `_checks/cut-whole-list-after-a-line-leaves-no-bullet.json`, each failed only their check whose basis is an assumption, on purpose. `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/copy-cut`, found no differences, and the house rules held on every scenario.

A copy or cut bug's PR adds the scenario that shows the bug to `tools/rooster/scenarios/copy-cut/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)). Its "Try it yourself" writes the steps out as what a person types, clicks, and presses on the public demo and on the PR's preview, from an empty editor as `play` starts.

What the RoosterJS team expects, as asserted by existing tests. Run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `copyPaste`. None of the tests cited here are Chrome-only.

-   A copy leaves the editor as it was, and a copy with nothing selected does nothing. `packages/roosterjs-content-model-core/test/corePlugin/copyPaste/CopyPastePluginTest.ts` "Selection not Collapsed and normal selection" and "Selection Collapsed", under "Copy". ✅ on `3dafc3a`: the copied lines stay as they were (`copy-across-paragraphs`).
-   A copy or a cut puts the editor's HTML for the selection on the clipboard as `text/html`, and its text as `text/plain`. A copied table is wrapped in a `div`, and a copied image's plain text is a space. Same file, the "withCustomCopyCutEnabled" tests under "Copy" and "Cut", and "onNodeCreated with table". They mock the step that writes the HTML, so they don't say what HTML a given selection gives, and no scenario here reads the clipboard yet (see above).
-   A cut deletes the selection in one change. Same file, "Selection not Collapsed" and the table and image ones, under "Cut" and "withCustomCopyCutEnabled". That one Ctrl+Z undoes it is the map's house rule; no test asserts it for a cut. ✅ on `3dafc3a` (`cut-across-paragraphs`, `cut-list-items`, `cut-whole-list-after-a-line`, `cut-text-and-table`).
-   A cut of the middle items of a list leaves an empty item where they were, and a cut of every item of a list with nothing before it leaves a plain empty line. `packages/roosterjs-content-model-core/test/corePlugin/copyPaste/utils/deleteEmptyListTest.ts` "Delete in the middle on the list" (its name has two spaces after "the") and "Delete all list". ✅ on `3dafc3a` for the middle (`cut-list-items`).
-   A cut deletes the selected text across lines and keeps the text before it. `packages/roosterjs-content-model-dom/test/modelApi/editing/deleteSelectionTest.ts` "Multiple text selection in multiple paragraphs". ✅ on `3dafc3a` (`cut-across-paragraphs`, `cut-whole-list-after-a-line`).
-   A copy keeps only what's selected. `packages/roosterjs-content-model-dom/test/domUtils/selection/trimModelForSelectionTest.ts` "should prune unselected content from model".
-   Plain text puts each paragraph, list item, and cell on a line of its own, without bullets or numbers. `packages/roosterjs-content-model-dom/test/modelToText/contentModelToTextTest.ts` "model with paragraphs", "model with list", and "model with table".
-   Shift+Delete with text selected is left to the browser, to cut. `packages/roosterjs-content-model-plugins/test/edit/keyboardDeleteTest.ts` "Delete+Shift on range selection should not call formatContentModel to allow browser cut". ✅ on `3dafc3a` (`shift-delete-then-paste`, where the cut line pastes back, as #2585's description asks).
-   Shift+Delete with a whole row selected deletes the row. Same file, "Delete with Shift on table selection with whole row selected should delete row" (#3270). ✅ on `3dafc3a` (`shift-delete-row-then-paste`).
-   Paste text, right after a paste, starts again from the content as it was before the paste. `packages/roosterjs-content-model-core/test/command/paste/mergePasteContentTest.ts` "clone model for second paste, and clear cache". ✅ on `3dafc3a` (`copy-row-paste-as-text`: the table is back to three rows).
-   With the caret right after a table, a pasted table joins it as rows. `packages/roosterjs-content-model-dom/test/modelApi/editing/mergeModelTest.ts` "Merge table after a table with the same number of columns" (#3449). ✅ on `3dafc3a` (`copy-row-below-table`).
-   Cells pasted into a table lose their merge with the cell above, so a copy of a cell merged down a column pastes one row tall, with empty cells under it. Same file, "table to table, merge source table with spanAbove cells - should reset spanAbove on merged cells" (#3399). ✅ on `3dafc3a` (`paste-split-cells-into-table`).
-   Copied cells with whole rows merged from above paste into a table without an error, starting at the caret's cell. Same file, "table to table, merge table where source has spanAbove cells - should use logical offsets" (#3302). ✅ on `3dafc3a` (`paste-merged-cells-into-table`).
-   A selection that runs across a whole table selects its cells, and deleting a table whose cells are all selected deletes the table. `packages/roosterjs-content-model-dom/test/modelApi/selection/setSelectionTest.ts` "Table inside range selection" (#2659) and `packages/roosterjs-content-model-dom/test/modelApi/editing/deleteSelectionTest.ts` "All table cell selection". ✅ on `3dafc3a` (`cut-text-and-table`, where the cut takes the text and the table, as #2578 asks).

Needs maintainer confirmation:

-   What a copy pasted back should give, as a whole. No test copies a selection and pastes it back, since the copy tests mock the HTML they write. So the scenarios check what `3dafc3a` does, as assumptions: a copied word keeps its bold, its color, and the editor's font; part of two lines pastes as two lines; list items paste as a list of their own; a copied row's plain text pastes one cell per line; a word pasted into a shaded cell lands in it and leaves its shade alone; the cells that copied cells came from keep their merges; a copied or cut image pastes as an image; and after a cut across two lines, the text after the selection stays, and what's left joins into one line.
-   **Whether Shift+Delete on a selected row should also put the row on the clipboard.** With text selected, Shift+Delete cuts (#2585). With a whole row, column, or table selected, it deletes them (#3270), but nothing goes on the clipboard, so the next Ctrl+V pastes whatever was copied before. `_checks/shift-delete-row-then-paste-as-cut.json` assumes the row goes on the clipboard, and fails on `3dafc3a` on purpose.
-   **Whether a cut of a whole list should leave an empty bullet when a line comes before the list.** With nothing before the list, the cut leaves a plain line ("Delete all list", and #2248's description: "When cut the whole list from the editor, remove all elements"). With a line before it, an empty bullet stays: `deleteEmptyList` turns the first cut item into a plain line only when nothing comes before it, or what comes before it was cut too. `_checks/cut-whole-list-after-a-line-leaves-no-bullet.json` assumes no bullet stays, and fails on `3dafc3a` on purpose.
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   A browser keeps its clipboard from one scenario to the next: a session's across `play`s, and `diff`'s across the samples it plays on one build. So a paste can bring back what an earlier scenario copied. Each `run` and `verify` starts a fresh browser, with an empty clipboard. Every scenario here copies or cuts what it pastes first, as `shift-delete-row-then-paste` copies "Earlier".
-   After a click on an image, the next key ends the image's editing before it does anything else (`plugins/imageEdit/ImageEditPlugin.ts`), and Ctrl, the first key of Ctrl+C or Ctrl+X, counts. So even a copy of a clicked image changes the editor (rooster says "content changed: Format"): the editor writes the image back without its editing frame. rooster's undo check leaves the frame out, so that isn't the change it checks (see above).
-   A pasted copy keeps the `id` that selecting gave the original, such as `image_0` or `table_0`, so two images or two tables can share one until selecting one of them renames it (`core/coreApi/setEditorStyle/ensureUniqueId.ts`). Don't pick them by `id` in checks.
-   With cells selected, Ctrl+End doesn't move the caret, and typing replaces the selected cells' text, so to paste below a table, click below it. How selecting behaves belongs to the selection area.
-   With the caret right after a table, a pasted table joins it as rows (#3449). To paste copied cells as a table of their own, leave a line of text between.
-   Paste text, from the "(Ctrl)" options right after a paste, pastes the `text/plain` the copy wrote: the way to see it without reading the clipboard. A list's plain text has no bullets or numbers.
-   Builds from before #3000 (2025-04-30) copy through a hidden `div` that the browser copies, and the browser adds styles of its own to the copy, such as a white background, a font size in px (`14.6667px` for 11pt), and `text-align: left`. So a `diff` across #3000 shows differences in most copy scenarios that have nothing to do with the change under test (seen with `ab2bb52` and `e103fd2`).
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours, and parallel runs don't touch each other's. With `--headed`, the browser uses the system clipboard, which the scenarios' copies and cuts overwrite.
-   The steps ran on Windows. macOS isn't checked: there Playwright plays Home and End as scrolling, Shift+Home and Shift+End as selecting to the start or end of the document, and Ctrl+Home and Ctrl+End as nothing.
