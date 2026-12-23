# Zoom

A user clicks **Zoom** and picks 50%, 75%, 100%, 150%, or 200%, and the editor shows its content smaller or bigger in the same frame. The content doesn't change: an image keeps its size and text keeps its font size, so only the view scales, and zooming isn't an edit, so it takes no undo step. What has to keep working is everything the editor does with positions on screen. The editor works out the zoom from its own size on screen, and divides by it wherever it turns a distance on screen into one in the content: when a person drags the handles of an image, a table, or a horizontal line, when a table resize reads the table's sizes, and when the editor scrolls the caret into view. Clicking, selecting, and typing go through the browser, which handles the zoom itself. A host zooms its editor its own way, such as with a CSS transform on a container, and tells the plugins with a `zoomChanged` event.

Status: 🟢 completed. 14 scenarios pass with rooster on `265593d` (2026-12-18), and checks on one of them caught a fixed bug on the commit before its fix: #2685, before which a paste didn't scroll the caret into view at all (see [Driving it with rooster](#driving-it-with-rooster)). That shows the check sees a missing scroll; the fixes to zoom itself are from 2022, which rooster can't build, or in `EditorAdapter`, which the demo doesn't use. So two planted bugs, each leaving the zoom out, show that the drag checks and the paste's scroll check catch a missing zoom; the other checks aren't calibrated. One finding needs maintainer confirmation: after a mouse drag on a horizontal line's handle, Enter applies the new size and then also replaces the line with an empty line, at any zoom, and `_checks/resize-horizontal-line-then-enter-at-200-keeps-the-line.json` fails on purpose (see Gotchas). Still unchecked: 75%; the rotate and crop handles with the mouse; the table mover, the insert and select handles at a table's edges, and the table handles hiding when the zoom changes; scrolling the caret into view after Backspace, Delete, typing over a selection, or Find and replace, and scrolling up; context menus; a right-to-left page, where the editor scales from its top right; zoom in the separate window; the browser's own zoom (Ctrl+plus) and pinch zoom; and browsers and operating systems other than Edge on Windows. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **Zoom** (demo): a magnifying glass with a menu, among the buttons at the right end of the row of tabs, between Redo and Dark Mode (`controlsV2/demoButtons/zoomButton.ts`, `controlsV2/mainPane/MainPane.tsx`). Its menu has 50%, 75%, 100%, 150%, and 200%, and shows none of them as checked, whichever is on. A pick focuses the editor, sets the demo's scale, and fires `zoomChanged` with `newZoomScale` (`types/event/ZoomChangedEvent.ts`). The demo then scales the box around the editor with `transform: scale(<zoom>)` from its top left (top right when the page is right to left) and sets the box's width and height to 100% divided by the zoom, so the editor fills the same space (`renderEditor` in `MainPane.tsx`). The demo keeps the zoom when the editor is recreated or popped out, and a reload goes back to 100%.
-   **How the editor knows the zoom**: `calculateZoomScale` divides the editor's width on screen by its own width, rounded to hundredths, and gives 1 when either is 0 (`core/editor/core/DOMHelperImpl.ts`). Every feature below asks for it when it needs it, so a host's own transform or CSS `zoom` should work with or without `zoomChanged` (not checked; the demo uses a transform).
-   **What `zoomChanged` does**: the table-edit plugin removes its hover handles and forgets the table positions it measured, as it does on a scroll or a content change (`plugins/tableEdit/TableEditPlugin.ts`); the ribbon refreshes its buttons (`react/ribbon/plugin/createRibbonPlugin.ts`); and the demo's Event Viewer pane lists it with its new value (`controlsV2/sidePane/eventViewer/EventViewPane.tsx`). It's one of the few events plugins still get during a ribbon live preview (`core/coreApi/triggerEvent/triggerEvent.ts`).
-   **Dragging handles**: the drag helper that image, table, and horizontal line handles share divides the pointer's movement by the zoom it was given (`plugins/pluginUtils/DragAndDrop/DragAndDropHelper.ts`), so a handle follows the pointer at any zoom. The image-edit plugin reads the zoom when a person starts editing an image (`plugins/imageEdit/ImageEditPlugin.ts`) and passes it to its resize, rotate, and crop handles (`imageEdit/utils/getDropAndDragHelpers.ts`), which sit in a shadow root inside the editor, so they scale with it. Keyboard cropping moves in the image's own pixels at any zoom (`imageEdit/Cropper/`, #3481).
-   **Table handles**: the table-edit plugin's cell borders, corner square, mover, and edge handles are fixed-position elements on the page's body, outside the editor, placed with positions on screen, so they don't scale (`tableEdit/editors/features/`). The cell borders, the corner square, the mover, and the row and column selectors each read the zoom when they're created. A resize reads every column's width and row's height from the screen divided by the zoom (`tableEdit/editors/utils/getTableFromContentModel.ts` with `recalculateTableSize`, which `dom/domToModel/processors/tableProcessor.ts` honors), and the corner square turns the drag into a ratio of the table's size on screen (`TableResizer.ts`).
-   **Horizontal lines**: the horizontal-line plugin measures a line on screen and divides by the zoom when a person starts editing it, and its handles use the same drag helper (`plugins/horizontalLineEdit/utils/createHorizontalLineResizeContext.ts`, #3496).
-   **Keeping the caret in view**: after Enter, Backspace and Delete, typing over a selection, and paste, the editor scrolls the caret into view itself, by the distance on screen divided by the zoom (`core/coreApi/formatContentModel/scrollCaretIntoView.ts`, `dom/domUtils/scrollRectIntoView.ts`, #2685). Find and replace scrolls to a match the same way (`plugins/findReplace/utils/setMarkedIndex.ts`).
-   **Elsewhere**: an entity's editor context carries the zoom (`api/utils/createEditorContextForEntity.ts`). `EditorAdapter`, which the demo doesn't use, fires `zoomChanged` from its `setZoomScale` every time since #2843 (`packages/roosterjs-editor-adapter/lib/editor/EditorAdapter.ts`), and turns it into the legacy `ZoomChanged` event for legacy plugins (`packages/roosterjs-editor-adapter/lib/editor/utils/eventConverter.ts`).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Type some text, paste an image, or insert a table from the **Table** tab.
3. Click **Zoom**, the magnifying glass among the buttons at the right end of the row of tabs, between Redo and Dark Mode. It shows only an icon; its accessible name is "Zoom". Pick a size: the editor's frame stays the same, and the content inside shows bigger or smaller.
4. Keep editing. Click and type, select with the mouse or Shift+Arrow, and format. Click an image and drag its handles, or point at a table and drag a cell's border or the square past its bottom-right corner.
5. Pick 100% to go back. A reload also goes back to 100%.
6. To see the event, click **Show side pane**, then **Event Viewer**: each zoom shows as `zoomChanged`, "New value=" and the scale.
7. To zoom a right-to-left page, open **Editor Options** in the side pane and check **Show controls from right to left**; the editor then scales from its top right.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives zoom with scenarios, as the [tables map](tables.md#driving-it-with-rooster) does: JSON files of steps a user takes, played with `play`. A step clicks **Zoom** by its label, `{ "click": { "label": "Zoom" } }`, then a size by its text, such as `{ "click": { "text": "200%" } }`. The menu's 150% also contains the text 50%, so pick 50% with `{ "click": { "text": "50%", "nth": 0 } }`. Steps drag an image's and a horizontal line's handles by CSS selectors, which reach into their shadow roots, and a table's handles by their ids on the page; the table handles show only while the pointer rests on the table, which a click on a cell does. Every step acts like a user, through the ribbon, the keyboard, and the mouse, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/zoom/resize-image-at-200.json --checks tools/rooster/scenarios/zoom/_checks/resize-image-at-200.json
yarn rooster click --label Zoom
yarn rooster click --text 100%
yarn rooster screenshot
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/zoom/`](../../../../tools/rooster/scenarios/zoom/)); each zooms first unless it says otherwise:

-   `zoom-200-scales-the-view`: pastes `../images/_image.html`, a 200 x 100 image and two lines of text, zooms to 200%, and types at the end.
-   `zoom-back-to-100`: the same paste, zooms to 200%, then back to 100%, and types.
-   `select-and-bold-at-200`: types a line, zooms to 200%, selects its last word with Shift+ArrowLeft, and presses Ctrl+B.
-   `click-cell-at-200`: at 200%, inserts a 3x3 table, clicks C3, and types.
-   `select-cells-at-150`: at 150%, inserts a 3x3 table, drags from A1 to B2, and shades the four cells yellow.
-   `resize-image-at-200` and `resize-image-at-50`: paste the image, zoom, click it, and drag its bottom-right handle to its middle, as the image-edit map's `resize-with-corner-handle` does at 100%.
-   `crop-with-keyboard-at-200`: pastes the image, zooms to 200%, and crops it 10 px from the left and 5 px from the top with the keyboard, as the image-edit map's `crop-with-keyboard` does at 100%.
-   `resize-column-at-150`: at 150%, inserts a 3x3 table, clicks A1, and drags the border on A1's right to the middle of B1.
-   `resize-table-at-200`: at 200%, inserts a 3x3 table, clicks A1, and drags the square past the table's bottom-right corner to the middle of B3.
-   `resize-horizontal-line-at-200`: at 200%, inserts a horizontal line, clicks it, drags its right handle to its bottom one, which is at its middle, then clicks the text above and types.
-   `resize-horizontal-line-then-enter-at-200`: the same drag, then Enter, then types. It's there to record a finding (see Gotchas).
-   `enter-at-the-bottom-at-50`: pastes `_lines.html`, 70 short lines, zooms to 50%, and presses Enter 6 times, past the bottom of the editor.
-   `paste-in-the-middle-at-200`: pastes `_lines.html`, zooms to 200%, clicks the first line, and pastes the lines again there with Ctrl+V, so the paste ends far below the view, with more lines below it.

They aren't in the default `diff`, for the same reason as tables' scenarios: they click their build's ribbon. For any change to zoom, scrolling, or the image, table, and horizontal line handles, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/zoom
```

Useful checks for zoom (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `layout` measures on screen, so it shows the zoom: at 200%, a 200 x 100 image reads 400 x 200. `image` and `css` read the content's own sizes, which zoom doesn't change. A scenario that checks both shows the view scaled and the content didn't.
-   `css` `width` on a `td` reads a column's width after a table resize. The `content-model.json` a run saves has no column widths, since rooster reads the model without recalculating table sizes.
-   `layout` `topGap` shows where a line is after the editor scrolls: on `:scope > :last-child` in `enter-at-the-bottom-at-50`, and on the pasted Line 70, a `div` picked by its `text`, in `paste-in-the-middle-at-200`. `layout` adds the editor's border and padding as written in CSS to its position on screen, so at a zoom other than 100% its gaps are off by the padding's zoomed difference. Compare positions at the same zoom, and read a run's numbers before writing a range. A line that ends at the bottom of the document can't show a scroll that goes too far, since the browser stops it there, so put content below the caret, as `paste-in-the-middle-at-200` does.
-   `undo` and `noPageErrors`.

Zoom changes nothing in the editor's HTML, so rooster's undo check counts the edit before it: one Ctrl+Z after zooming undoes that edit, and the zoom stays. Each scenario still ends with an edit after its zoom. As in the image-edit map, the image scenarios end with Image Border Style, dashed, since one Ctrl+Z after an image edit doesn't put the image back exactly, and both horizontal line scenarios end with typing for the same reason.

Fix proven with `verify --sample <scenario> --checks <file>`, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `30bae2b` (what `git rev-parse <commit>:tools/rooster` gives once these files are committed). The scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/zoom/_checks/), with the same name as the scenario and the `expectedBaseFailures` the fix names; they failed on the commit before the fix, for that reason, and passed on the fix:

-   #2685 (`f8a23bb` → `a9dd82c`): in `paste-in-the-middle-at-200`, the base doesn't scroll after the second paste, so the view stays where the paste started and its last line, Line 70, is 2,495 px below the view's top; the fix scrolls Line 70 to the editor's bottom edge. #2634 had turned off scrolling the caret into view after paste, Backspace and Delete, and typing over a selection, as a stopgap for #2633's unexpected scrolling; #2685 turned it back on with the editor's own scrolling, which divides by the zoom. So this shows the check sees a missing scroll, and the planted scroll bug below shows it sees one that ignores the zoom. Since #2777, a paste of block content ends with an empty paragraph that holds the caret: on `265593d`, that line sits at the bottom edge and Line 70 one line above it. Both builds here predate #2777, so Line 70 holds the caret at the bottom edge, and the check's range covers both. They also predate the DevTools hook, so its checks are DOM checks.

    ```
    yarn rooster verify --sample tools/rooster/scenarios/zoom/paste-in-the-middle-at-200.json --checks tools/rooster/scenarios/zoom/_checks/paste-in-the-middle-at-200.json --base f8a23bb --candidate a9dd82c
    ```

The scenario also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change.

`enter-at-the-bottom-at-50` passes on both of those builds too. In June 2024 the editor left Enter on a plain line to the browser, which kept the caret in view itself, so that scenario shows what a person sees at 50%, not which code scrolled.

Planted bugs, which show that the drag checks and the paste's scroll check see a missing zoom, with the same browser and harness tree. Each patch is in the scenarios folder, and `verify` builds `265593d` with it as the base; each check failed with the patch and passed without it:

-   `_planted-drag-ignores-zoom.patch` takes the zoom out of the drag helper. With it, `resize-image-at-200` shrinks the image to 20 x 10 and `resize-image-at-50` leaves it 150 x 75, instead of about 100 x 50; `resize-column-at-150` makes A1 202 px and B1 38 px instead of about 180 and 60; `resize-table-at-200` makes every column 22 px instead of about 59; and `resize-horizontal-line-at-200` shrinks the line to 8 px. `crop-with-keyboard-at-200` passes with it, since keyboard cropping moves the crop without the drag helper's division.

    ```
    yarn rooster verify --sample tools/rooster/scenarios/zoom/resize-column-at-150.json --checks tools/rooster/scenarios/zoom/_checks/resize-column-at-150.json --base 265593d --base-patch tools/rooster/scenarios/zoom/_planted-drag-ignores-zoom.patch --candidate 265593d
    ```

-   `_planted-scroll-ignores-zoom.patch` takes the zoom out of `scrollRectIntoView`. With it, the editor scrolls twice as far as it needs at 200%, so in `paste-in-the-middle-at-200`, Line 70 ends 1,363 px above the view's top. `enter-at-the-bottom-at-50` doesn't change with it: the line ends in the same place, so something else, most likely Edge, brings the caret into view after Enter too.

Fixes that couldn't be calibrated:

-   #1226 (the Content Model's table cell sizes left out the zoom) and #1383 (in roosterjs 8, the image edit frame sat outside the editor, since #1377, and didn't follow its zoom): rooster can't build their 2022 commits. Their webpack 4 build fails under rooster's Node with `error:0308010C`, the OpenSSL 3 change (seen on `42b6c5c`, #1383's parent). Their demo had a Zoom button with the same sizes. #719, #732, and #755, from early 2022, added zoom to image editing, table resizing, and the editor rather than fixing it.
-   #2843 (`EditorAdapter` no longer fired the zoom event when a host set its zoom; it now fires it every time): the demo doesn't use `EditorAdapter`.

On `265593d`, with the same browser and harness tree, all 14 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`). Their basis is the map where a test asserts the result, and an assumption everywhere else; the expected results below say which. `_checks/resize-horizontal-line-then-enter-at-200-keeps-the-line.json`, the finding's, fails there on purpose (see Gotchas). `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/zoom`, found no differences, and the house rules held on every scenario.

What rooster can't drive yet, by hand in the demo:

-   The table handles hiding when the zoom changes: point at a table so its handles show, then pick another size from **Zoom**. The handles go away until the pointer moves again. rooster's checks can't see them, since they're outside the editor.
-   The browser's own zoom (Ctrl+plus) and pinch zoom: zoom the page, then drag an image's corner and paste below the view. Both scale the editor's width on screen and its own width together, so the editor's zoom should stay 1 (not checked yet).
-   The separate window: click **Open in a separate window** after zooming; the editor there keeps the zoom.

A zoom bug's PR gives its starting content as a scenario in `tools/rooster/scenarios/zoom/`, with its checks in `_checks/`, as [the tables map says](tables.md#driving-it-with-rooster) for a table bug, and its "Try it yourself" writes the steps out as what a person clicks and types, such as: **Zoom**, 200%, then a click on the image and a drag from its bottom-right handle to its middle.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `scrollRectIntoView`. None of the tests cited here are Chrome-only.

-   The editor's zoom is its width on screen divided by its own width, and 1 when it can't tell. `packages/roosterjs-content-model-core/test/editor/core/DOMHelperImplTest.ts` "calculateZoomScale 1" and "calculateZoomScale 2". Not checked with rooster directly; every drag and scroll scenario depends on it.
-   When the caret is below the view, the editor scrolls down by the distance on screen divided by the zoom, so the caret ends at the bottom edge; above the view, it scrolls up the same way; in view, it doesn't scroll. `packages/roosterjs-content-model-dom/test/domUtils/scrollRectIntoViewTest.ts` "need to scroll down, with zoom" and "need to scroll up, with zoom"; `packages/roosterjs-content-model-core/test/coreApi/formatContentModel/scrollCaretIntoViewTest.ts` "range selection, not reverted, caret is below view, zoom scale=0.5", "range selection, not reverted, caret is above view, zoom scale=2", and "range selection, not reverted, caret is in view, zoom scale=2". ✅ on `265593d` for scrolling down after a paste at 200% (`paste-in-the-middle-at-200`), which a planted bug without the division fails.
-   A paste of text scrolls the caret into view; a paste of only an image doesn't. `packages/roosterjs-content-model-core/test/command/paste/mergePasteContentTest.ts` "should scroll caret into view when fragment is a paragraph" and "should not scroll caret into view when fragment is a single image". ✅ on `265593d` for text, at 200% (`paste-in-the-middle-at-200`).
-   A table resize reads the table's sizes from the screen divided by the zoom, so a column the drag doesn't touch keeps its width. `packages/roosterjs-content-model-dom/test/domToModel/processors/tableProcessorTest.ts` "calculate table size with zoom scale". ✅ on `265593d`: at 150%, C1 stays 120 px (`resize-column-at-150`).
-   Keyboard cropping moves one of the image's own pixels per arrow key, not one on screen. `imageEdit/Cropper/keyboardCropTest.ts` "crops in logical pixels regardless of zoom and RTL direction" checks it at a CSS `zoom` of 2, where the demo uses a transform; `imageEdit/Cropper/ImageCropKeyboardHelperTest.ts` "reuses the drag handler for one-pixel corner cropping and key repeats". ✅ on `265593d` at the demo's 200%: 190 x 95 (`crop-with-keyboard-at-200`), as the image-edit map's `crop-with-keyboard` gets at 100%.
-   Resizing a horizontal line at a zoom of 2 divides both its measured size and the drag by the zoom. `horizontalLineEdit/HorizontalLineEditPluginTest.ts` "accounts for editor zoom". ✅ on `265593d`: the line goes from 581 px to about 286 px (`resize-horizontal-line-at-200`), with the size applied by a click rather than the test's Enter on a handle (see Gotchas).
-   Bold on selected text bolds just that text. `packages/roosterjs-content-model-api/test/publicApi/segment/toggleBoldTest.ts` "With selection", as in the [text-style map](text-style.md), with no zoom; nothing on that path reads the zoom. ✅ on `265593d` at 200% (`select-and-bold-at-200`).
-   `zoomChanged` removes the table handles. `tableEdit/tableEditPluginTest.ts` "onPluginEvent - zoomChanged". Not checked with rooster (see above).
-   One Ctrl+Z undoes each scenario's last edit, and zooming isn't one. That's the map's house rule; no test asserts it for zoom. It held in every scenario.

Needs maintainer confirmation:

-   Whether a drag on an image's or a table's handles should move them by the pointer's distance in the content's own pixels at any zoom. The drag helper divides by the zoom, and the horizontal line plugin's test drags through it at a zoom of 2, but the helper's own test passes 1 (`pluginUtils/DragAndDropHelperTest.ts`), as do the table resizers' (`tableEdit/cellResizerTest.ts`, `tableResizerTest.ts`), and the image-edit plugin's tests don't set a zoom. Seen with rooster on `265593d`: a corner drag to the image's middle leaves it about 100 x 50 at both 200% and 50% (`resize-image-at-200`, `resize-image-at-50`), a column border dragged across half of B1 at 150% moves about 60 px (`resize-column-at-150`), and the corner square dragged to B3 at 200% halves every column (`resize-table-at-200`). Their checks are assumptions until this is confirmed.
-   Whether zoom should only scale the view: at 200%, the content keeps its own sizes and the editor shows them twice as big (`zoom-200-scales-the-view`, `zoom-back-to-100`). That's how the demo zooms; no test drives it.
-   Whether a click and a drag at zoom should reach the cell under the pointer, as they do at 100% (`click-cell-at-200`, `select-cells-at-150`). The browser finds the cell; no test covers it.
-   Whether Enter at the bottom of the view should bring the new line into view at any zoom. It does at 50% (`enter-at-the-bottom-at-50`), and `plugins/edit/keyboardEnter.ts` asks for the scroll, but no test asserts that Enter scrolls, and the line ends in the same place with the planted scroll bug, so the scenario can't tell the editor's scroll from Edge's. Its position checks are assumptions.
-   Whether a key the resize doesn't use, such as Enter, should act on a horizontal line that's still selected after a mouse drag on its handle (`resize-horizontal-line-then-enter-at-200`, whose `_checks/resize-horizontal-line-then-enter-at-200-keeps-the-line.json` fails on `265593d` on purpose; see Gotchas).
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   Zoom is the demo's, not the editor's: the editor has no zoom option, and a host scales its editor itself. The editor works out the zoom from its own size on screen whenever it needs it, so a host's zoom should work without `zoomChanged` (not checked), but the table handles stay where they were measured until the pointer moves.
-   **Zoom** shows only a magnifying glass, so click it by its label. It's not on the ribbon under the tabs; it's among the buttons at the right end of the row of tabs. Its menu never shows the current size as checked.
-   The menu's 150% contains the text 50%: a rooster step that clicks 50% by its text needs `"nth": 0`.
-   Zooming doesn't change the editor's HTML or take an undo step, so Ctrl+Z after zooming undoes the edit before it, and the editor stays zoomed.
-   `layout` reads sizes on screen, which zoom scales; `css` and `image` read the content's own sizes, which it doesn't. Don't compare a `layout` value at one zoom with one at another.
-   The table handles are on the page's body, outside the editor, with fixed positions: they don't scale with the zoom, rooster's checks can't see them, and drag steps reach them by their ids, `#verticalResizer` (a cell's right border), `#horizontalResizer` (its bottom border), `#_Table_Resizer` (the square past the bottom-right corner), and `#_Table_Mover` (the square before the top-left corner). They show only while the pointer rests on the table, which a click on a cell does, and a zoom, scroll, or content change removes them.
-   Image and horizontal line handles are in shadow roots inside the editor, so they scale with the zoom. Drag steps reach them with selectors such as `.r_resizeH[data-x='e'][data-y='s']` and `[data-resize-handle='e']`.
-   Positions depend on the window and the fonts. `enter-at-the-bottom-at-50` and `paste-in-the-middle-at-200` give a line's position as a range for rooster's 1280 x 800 window, where the editor is 648 px tall, and Windows fonts.
-   After Enter, the caret's line ends in the same place with or without the editor's division by the zoom (seen with `_planted-scroll-ignores-zoom.patch` on `265593d`), most likely because Edge keeps the caret in view itself, so a scenario that presses Enter can't tell whether the editor's scroll divided by the zoom. A paste with lines below the caret can.
-   After a mouse drag on a horizontal line's handle, the focus stays in the editor, so Enter isn't a handle key: `HorizontalLineEditPlugin.ts` applies the new size, then passes Enter on to the editor, as its test "commits before EditPlugin processes Enter in the editor" expects. That test moves the selection into text first; in the demo, the line is still selected, so Enter replaces it with an empty line, at 100% too. The zoom test, "accounts for editor zoom", presses Enter on a handle, which the plugin keeps for itself. Seen with rooster on `265593d` in `resize-horizontal-line-then-enter-at-200`, where `_checks/resize-horizontal-line-then-enter-at-200-keeps-the-line.json` fails on purpose, so `resize-horizontal-line-at-200` applies the size with a click instead. Needs maintainer confirmation. Other keys after a drag, such as a letter or Backspace, take the same path (from the code, not run); they're the horizontal-lines area's to map.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which the scenarios that paste overwrite.
-   The scenarios ran on Windows, and macOS isn't checked. On a Mac, Playwright sends Edge some keys with a Mac editing command (`macEditingCommands` in playwright-core 1.65.1): Shift+ArrowLeft as `moveLeftAndModifySelection`, which selects one character to the left, as on Windows (`select-and-bold-at-200`); ArrowRight and ArrowDown as `moveRight` and `moveDown` (`crop-with-keyboard-at-200`, where the focus is on a crop handle, not in the text); and End as `scrollToEndOfDocument`, a scroll that doesn't move the caret, so in `resize-horizontal-line-at-200` the typing lands where the click put it, which its checks don't read. It drops every `insert…` command, so Enter goes out with no editing command (`enter-at-the-bottom-at-50`, `crop-with-keyboard-at-200`, `resize-horizontal-line-then-enter-at-200`), and Tab has no Mac command at all (`crop-with-keyboard-at-200`, `resize-column-at-150`). Shortcuts are written as `ControlOrMeta+<key>`, which is Cmd on a Mac: Cmd+B has no Mac command (`select-and-bold-at-200`), rooster's paste and the Cmd+V in `paste-in-the-middle-at-200` go with `paste`, and the undo house rule's Cmd+Z with `undo`.
