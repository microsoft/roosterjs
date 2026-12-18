# Drag and drop

A user selects text, list items, table cells, or an image and drags it to another place in the editor, which moves it there, or holds Ctrl while letting go, which copies it. A user also drags things in from outside the editor, such as a link on the page, a selection in another app, or an image file from the desktop, and drags a selection out into another text box. `DragAndDropPlugin` handles each drop through the Content Model and cancels the browser's own drop, so a drop is one change that one Ctrl+Z undoes, and HTML dropped from outside goes through the same sanitizing as a paste. A drop of content dragged inside the editor takes the experimental `HandleDropInternalContent` path, which the demo turns on, along with `FilterInvisibleUnicode`, which drops don't read. Without it, the browser drops that content itself. Selecting is the [selection](selection.md) area, the frame on a clicked image is [image-edit](image-edit.md), and the table's move and resize handles are `table-edit`.

Status: 🟢 completed. 9 scenarios pass with rooster on `265593d` (2026-12-18), and checks on them caught four past bugs on the commits before their fixes: #3436, #3440, #3422, and #3424 (see [Driving it with rooster](#driving-it-with-rooster)). A tenth scenario's checks catch #2772 the same way, and fail on `265593d` too: dragging an image while its editing frame shows hasn't moved it since #3417. That's one of four findings that need maintainer confirmation. The others: a link dragged in from the demo's title bar shows white on white, a dragged table row leaves an empty row behind, and a moved image keeps `_dragging` in its id. Still unchecked: Ctrl+drag to copy, anything dragged in from outside the page (files, other apps, and HTML with something to sanitize), a drop between two words, a press on selected text in the middle of a line, content that isn't editable, entities, dark mode, touch, browsers other than Edge, and macOS. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

The ribbon has no drag-and-drop button: every entry point is the mouse.

-   **Moving selected text**: a `dragstart` inside the editor tells `DragAndDropPlugin` (`plugins/dragAndDrop/DragAndDropPlugin.ts`) the drag started there. On the drop, `DOMEventPlugin` fires `beforeDrop` (`core/corePlugin/domEvent/DOMEventPlugin.ts`), and with `HandleDropInternalContent` on, `handleDroppedInternalContent` (`plugins/dragAndDrop/utils/handleDroppedInternalContent.ts`) cancels the browser's drop. It finds where the mouse let go (`getNodePositionFromEvent`), copies the Content Model trimmed to the selection (`cloneModelForPaste`, `trimModelForSelection`), deletes the selection, merges the copy there (`mergeModel`), and selects what it dropped, all in one `formatContentModel` call through `formatInsertPointWithContentModel` (#3412; #3421 put it behind the flag). The change's source is Format.
-   **Copying with Ctrl**: with Ctrl or Cmd (`metaKey`) down when the mouse lets go, the selection isn't deleted, so the drop copies it (#3428).
-   **Lists**: the delete runs `reorderList` (`plugins/dragAndDrop/utils/reorderList.ts`). When the deleted selection started a paragraph in a list item, that paragraph and what follows it in the item leave the item, so a list item's whole text dragged out of the list leaves no empty bullet (#3436). Content dropped on an empty line right after a list joins the list as its last item (`mergeParagraphAfterList` in `dom/modelApi/editing/mergeModel.ts`, #3440), from inside or outside the editor.
-   **Table cells**: a single press inside selected cells turns the cell selection into a browser selection of the pressed cell's text, so the browser can start a drag, and hides the cells' gray (`setTableDragSelection` in `core/corePlugin/selection/SelectionPlugin.ts`, #3422). The editor still holds the cell selection, so the drop moves every selected cell's content, which lands as a table. While cells are dragged, the drag image is a thin caret (`adjustDraggingCursor`). A press and release without a drag clears the selection.
-   **Images**: a press on an image selects it (`SelectionPlugin`), so dragging an image that isn't selected yet moves it like text. `ImageEditPlugin` (`plugins/imageEdit/ImageEditPlugin.ts`) adds `_dragging` to a dragged image's id on `dragstart` and takes it off on `dragend` (#2893). A press on an image whose editing frame shows first removes the frame, so the image under it can be dragged, and for a drop the browser makes itself, `ImageEditPlugin` deletes the dragged image and selects the dropped one (`onDropHandler`; both #2772).
-   **Dragging out**: when a selection dropped in another text box makes the browser delete it from the editor, with a `beforeinput` of type `deleteByDrag`, the plugin cancels that and deletes the selection itself, with `reorderList`, as a change whose source is DragOutOfEditor (#3424). The text box gets what the browser drops there.
-   **Dropping from outside**: a drag that didn't start in the editor goes to `handleDroppedExternalContent` (`plugins/dragAndDrop/utils/handleDroppedExternalContent.ts`), whether or not `HandleDropInternalContent` is on. It takes `text/html`, `text/plain`, `text/uri-list`, and image files (#3429), and leaves any other drop to the browser. HTML goes through `createModelFromHtml` with the same sanitizers as a paste (`DefaultSanitizers` in `plugins/pluginUtils/Sanitizers/DefaultSanitizers.ts`, #3501), after the tags in the deprecated `forbiddenElements` option are removed (`cleanForbiddenElements`, #3319). Plain text without HTML, and an image without text, go through `createPasteFragment` (`dom/domUtils/event/createPasteFragment.ts`), as a paste does. Then `mergeModel` puts it where the mouse let go. A host allows or removes more tags, styles, and attributes with the plugin's second constructor argument, `domToModelForSanitizing`.
-   **Content that isn't editable**: `DOMEventPlugin` cancels a `dragstart` from content that isn't editable, such as a read-only entity.
-   **Turning it off**: in the side pane's Editor Options, Plugins → DragAndDrop turns the plugin off, and Experimental features → HandleDropInternalContent turns off its handling of drops from inside the editor. A drop the plugin doesn't handle is the browser's: `DOMEventPlugin` then takes an undo snapshot and fires `contentChanged` with source Drop, on the next frame.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type a few lines.
3. Select what to move: drag across text, or hold Shift and press the arrow keys. To move cells, drag from one cell to another, so they turn gray. To move an image, don't click it first: a click shows its editing frame (see Needs maintainer confirmation).
4. Press on the selection or the image, drag it to where it should go, and let go. It moves there and stays selected. To copy instead, hold Ctrl (Cmd on a Mac) as you let go.
5. To drag something in, drag a link from the title bar, such as Wiki, a selection from another page, or an image file from the desktop, and drop it in the editor.
6. To drag something out, click **Show side pane**, then **Markdown Editor**, and drag a selection from the editor into the pane's text box.
7. Ctrl+Z undoes a drop, or a drag out.
8. To watch drops, open the side pane's **Event Viewer** (`#event` at the end of the URL). Each drop shows as `beforeDrop`, then `contentChanged` with its source: Format for a drop the plugin made, DragOutOfEditor for a drag out, and Drop for a drop the browser made.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives drag and drop with [scenarios](../../../../tools/rooster/README.md#scenarios): JSON files of steps a user takes, played with `play`. A `drag` step presses the mouse in the middle of one element, moves it in 10 steps to the middle of another, and lets go. In Chromium, Playwright turns that into a real drag: the page gets `dragstart`, `dragenter`, `dragover`, and `drop`, carrying the data a person's drag carries, but the drag never leaves the browser. The scenarios select with counted Shift+Left presses, then drag from the line or list item that the selection ends: the middle of a line is past the end of its text, and Chromium counts a press there as a press on a selection that ends the line. They drop on another line, whose middle puts the drop at that line's end, or on an empty line. Every step acts like a user, through the ribbon, the keyboard, and the mouse, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/drag-drop/move-list-item-out-of-list.json --checks tools/rooster/scenarios/drag-drop/_checks/move-list-item-out-of-list.json
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/drag-drop/`](../../../../tools/rooster/scenarios/drag-drop/)); each starts from an empty editor:

-   `move-line-to-end-of-line`: types Apple and Banana on two lines, selects Banana, and drags it to the end of Apple.
-   `move-bold-word-to-next-line`: types "Plain bold" and Next on two lines, makes "bold" bold, and drags it to the end of Next.
-   `move-two-lines`: types One, Two, and Three on three lines, selects Two and Three, and drags them to the end of One.
-   `move-list-item-out-of-list`: makes a bulleted list of Apple and Banana from the Paragraph tab, with Fruit on the line after it, and drags Banana to the end of Fruit.
-   `drop-on-empty-line-after-list`: makes a bulleted list of Apple and Banana, an empty line after it, and Cherry below that, and drags Cherry onto the empty line.
-   `drag-selected-row-below-table`: inserts a 2 x 2 table from the Table tab, types in its cells, selects its first row, and drags the row to the empty line below the table.
-   `move-image-to-next-line`: pastes a small image, types Below on the next line, and drags the image, without clicking it first, to the end of Below. It ends by typing Done after the image (see Gotchas).
-   `drag-word-out-of-the-editor`: opens the side pane's Markdown Editor, types "Keep Move" in the editor, and drags Move into the pane's text box.
-   `drag-link-in-from-title-bar`: types See, then drags the Wiki link from the demo's title bar to the end of that line.
-   `_drag-clicked-image`: pastes a small image, types Below, clicks the image so its editing frame shows, and drags the image in the frame to the end of Below. On every build checked, one Ctrl+Z after this drag doesn't put the editor back as it was, so its checks have no undo check, and its `_` name keeps it out of `diff`.

Like the table scenarios, they aren't in the default `diff`. For any change to drag and drop, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/drag-drop
```

Useful checks for drag and drop (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `text` with a `selector` such as `:scope > div:nth-child(2)`, for what each line holds after the drop.
-   `model` with `where`, such as `{ "segmentType": "Text", "text": "Banana", "isSelected": true }`, for what stays selected.
-   `list` for items that left a list or joined one, and `table` with `nth` for cells that landed as a table.
-   `css` with `piece`, for the format a dragged word kept.
-   `dom` with `:has()`, such as `:scope > div:has(img)` with `textContains`, for the line an image landed on.
-   `undo` and `noPageErrors`.

What rooster can't do yet, and the manual route:

-   Hold a key during a drag, so Ctrl+drag (#3428) is unchecked. By hand: select a word, drag it to another line, and hold Ctrl as you let go. The word should stay where it was, with a copy where you let go.
-   Drag something in from outside the page: a file from the desktop, a selection in another app or browser window, or HTML with something to sanitize (#3429, #3319, #3501). A drag from the demo page itself, like the title bar's Wiki link, is as far as a scenario reaches, and its HTML has nothing to remove. By hand: drag an image file from the desktop, or a selection from another web page, into the editor.
-   Press or drop anywhere but the middle of an element. A drop between two words, or a press on a selected word in the middle of a line, needs an element of its own around that spot, like the bold word in `move-bold-word-to-next-line`. By hand: drag a selected word to the middle of another line.
-   Read what landed outside the editor, such as in the Markdown Editor's text box. By hand: look at the box after the drag.
-   Touch: rooster drives a mouse.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `bb2e07f` (what `git rev-parse <commit>:tools/rooster` gives). These builds predate the DevTools hook (#3455), so the checks read the DOM only. Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/drag-drop/_checks/), with the same name as the scenario, without the `_`, and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/drag-drop/move-list-item-out-of-list.json --checks tools/rooster/scenarios/drag-drop/_checks/move-list-item-out-of-list.json --base 2fee697 --candidate 1397196
```

Each scenario's checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3436 (`2fee697` → `1397196`): in `move-list-item-out-of-list`, the base leaves an empty bullet after Apple, where Banana was, and the fix leaves Apple alone in the list.
-   #3440 (`ca88324` → `f2f25e6`): in `drop-on-empty-line-after-list`, the base drops Cherry on the empty line after the list, as a line of its own, and the fix makes Cherry the list's third item, with the empty line still after the list.
-   #3422 (`13b4728` → `d1ad2e8`): in `drag-selected-row-below-table`, the press on the base clears the cell selection, as #3422 says, and the drag carries only B1's text below the table, as a line, while A1 stays in the table. The fix moves A1 and B1 below the table, as a table of their own.
-   #3424 (`32be7da` → `676eebd`): in `drag-word-out-of-the-editor`, both builds take Move out of the editor. On the base, the browser deletes it, and one Ctrl+Z doesn't bring it back; with the fix, the editor deletes it as a change of its own, and one Ctrl+Z does.
-   #2772 (`e97ff6e` → `70bec5a`, from August 2024): in `_drag-clicked-image`, the base leaves the image where it was and adds an empty line at the end, and the fix moves the image to the end of Below. On `265593d`, the same checks fail again (see Needs maintainer confirmation).

Every scenario also kept the house rules on both builds, except where the fix is about them: on #3424's base, one Ctrl+Z after the drag out doesn't put the editor back, which is the bug, and `_drag-clicked-image` has no undo check.

Checked, and not calibrated:

-   #3412 and #3421 added the drop of content dragged inside the editor, and put it behind `HandleDropInternalContent`. Before them, the browser dropped that content itself: a new way to drop, not a fix.
-   #3428 needs a key held during the drag, and #3429, #3319, and #3501 change drops from outside the page.
-   #2893 takes `_dragging` off an image's id when a drag ends without a drop, which nobody sees in the editor. A drop in the editor still leaves it (see Needs maintainer confirmation).
-   #3435 is touch, for the image and table handles.

On `265593d`, with the same browser on Windows 11 and the same harness tree, all 9 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`); the expected results below say which checks' basis is the map. The four files that hold this page's findings failed on purpose: `_checks/drag-clicked-image.json` on #2772's own check, and the other three only on their check whose basis is an assumption. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/drag-drop`, found no differences, and the house rules held on every scenario.

A drag-and-drop bug's PR adds the scenario that shows the bug to `tools/rooster/scenarios/drag-drop/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)). Its "Try it yourself" writes the steps out as what a person types, selects, and drags on the public demo and on the PR's preview, from an empty editor as `play` starts.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/dragAndDrop/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `dragAndDrop`. Most of them call the drop handlers with a mocked event and a stubbed copy of the selection, so they say what the handlers do with what they're given, not what a given drag gives. None of the tests cited here are Chrome-only.

-   A drag without Ctrl moves the selection: the editor deletes it where it was and inserts it where the mouse let go, next to the text there. `utils/handleDroppedInternalContentTest.ts` "should delete the original selection when ctrl key is not pressed", "should insert dropped content at the correct position", and "should merge dropped content into existing model with text". ✅ on `265593d` (`move-line-to-end-of-line`, `move-bold-word-to-next-line`).
-   What was dropped stays selected. Same file, "should set selection after merging dropped content". ✅ on `265593d` (`move-line-to-end-of-line`, with a `model` check).
-   A dragged word keeps its format. Same file, "should merge dropped bold text into model" and "should merge partially dragged text preserving its formatting". ✅ on `265593d` (`move-bold-word-to-next-line`).
-   Several dragged lines all land. Same file, "should merge multiple dropped paragraphs into model". ✅ on `265593d` (`move-two-lines`); how they land is an assumption (see below).
-   A list item's whole text dragged out of its list leaves no empty item, and lands after the line it's dropped on. `utils/reorderListTest.ts` "removes the selected paragraph and following blocks from the list item" (#3436), and `utils/handleDroppedInternalContentTest.ts` "should reorder list items when moving a list item out of the list", for this case: two items, the second dragged to a line after the list. ✅ on `265593d` (`move-list-item-out-of-list`).
-   Content dropped on an empty line right after a list joins the list as its last item, and an empty line stays after the list. `utils/handleDroppedInternalContentTest.ts` and `utils/handleDroppedExternalContentTest.ts` "should merge dropped content on an empty line after a list as the last list item" (#3440); the internal one's drag holds Ctrl, so it copies. ✅ on `265593d`, for a move (`drop-on-empty-line-after-list`).
-   Dragged cells land as a table. `utils/handleDroppedInternalContentTest.ts` "should merge dragged table cells into model" and "should merge a partial selection of table cells into model". ✅ on `265593d` (`drag-selected-row-below-table`). That a press inside selected cells starts the drag comes from #3422's description; no test asserts it.
-   With Ctrl down, a drop copies. Same file, "should not delete the original selection when ctrl key is pressed" (#3428). Not checked with rooster yet.
-   A selection dragged out of the editor is deleted by the editor, as a DragOutOfEditor change. `DragAndDropPluginTest.ts` "should delete the selection for deleteByDrag after an internal drag" and "should reorder the list when dragging a list item out of the editor" (#3424). ✅ on `265593d` for a word (`drag-word-out-of-the-editor`).
-   Content dragged in from outside lands where the mouse let go, next to the text there. `utils/handleDroppedExternalContentTest.ts` "should create range at correct position" and "should merge dropped content into existing model with text". ✅ on `265593d` (`drag-link-in-from-title-bar`).
-   HTML dropped from outside is sanitized like a paste: event handlers, `javascript:` URLs, and elements such as `script`, `iframe`, `svg`, `math`, and `form` don't survive. `utils/handleDroppedExternalContentSanitizeTest.ts` "should not keep script vectors from dropped HTML: …" (nine payloads), and `utils/handleDroppedExternalContentTest.ts` "should remove iframe by default through sanitizing even without forbidden elements" and "should apply sanitizing options to dropped HTML" (#3501). Not checked with rooster yet: a drag from the demo page has nothing to remove.
-   Plain text and an image file dropped from outside are inserted too. `utils/handleDroppedExternalContentTest.ts` "should insert plain text content when only plain text is available", "should merge dropped plain text into model when only plain text is available", and "should insert an image when a single image file is dropped" (#3429). Not checked with rooster yet.
-   A drag from content that isn't editable doesn't start, and a drop no plugin handles takes an undo snapshot and fires `contentChanged` with source Drop. `packages/roosterjs-content-model-core/test/corePlugin/domEvent/DomEventPluginTest.ts` "Trigger onDragStart event on readonly element" and "Trigger onDrop event". Not checked with rooster yet: the demo has no read-only content to drag, and its plugin handles every drop a scenario makes.
-   One Ctrl+Z undoes a drop. That's the map's house rule; no test asserts it for a drop, and #3424's description asks it for a drag out. It held in every scenario except the image ones (see Gotchas).

Needs maintainer confirmation:

-   **Whether a clicked image should still drag.** #2772 made it work: on `70bec5a`, `_drag-clicked-image` moves the image to the end of Below. On `265593d`, the press removes the editing frame, but no drag starts (the page gets no `dragstart`), so the image stays where it was. It stopped with #3417, which skips setting the DOM selection when image editing starts: bisecting with rooster across the 483 first-parent commits from `70bec5a` to `265593d`, the same checks pass on `200d6ea` and fail on `9bc4083`, #3417's commit (`verify --base 9bc4083 --candidate 200d6ea` says verified). An image that isn't selected still drags (`move-image-to-next-line`). `_checks/drag-clicked-image.json` fails on `265593d`. Playwright sends the mouse through Chromium's input pipeline as a person's mouse goes, but check by hand in Edge before calling it a regression.
-   **Whether a link dragged in from the page should keep the page's class.** The Wiki link lands as a link, with the title bar's class, since `linkFormatHandler` keeps an anchor's class as `anchorClass` (`dom/formatHandlers/segment/linkFormatHandler.ts`). The demo styles that class white, so the link is white on the editor's white, `rgb(255, 255, 255)`, where a link typed in the editor is the browser's blue, `rgb(0, 0, 238)`. `_checks/drag-link-in-from-title-bar-link-color.json` assumes it shows like a typed link, and fails on `265593d` on purpose.
-   **Whether a dragged whole row should leave the table.** Dragging the selected first row below the table moves its text there, as a table, but the row stays in the first table, empty, the way a cut leaves selected cells. Shift+Delete on a selected row deletes the row (#3270). `_checks/drag-selected-row-below-table-removes-the-row.json` assumes the row leaves, and fails on `265593d` on purpose.
-   **Whether a moved image should keep `_dragging` in its id.** A drag adds it, and #2893 takes it off when the drag ends, "If the image is never dropped". After a drop in the editor, the moved image keeps it: its id is `image_0_dragging`, and one Ctrl+Z puts the image back with the id unchanged. Nobody sees an id, but it stays in the content. `_checks/move-image-to-next-line-without-dragging-id.json` assumes it's gone, and fails on `265593d` on purpose.
-   What the scenarios check as assumptions, since no test asserts them: a dragged line's text joins the end of the line it's dropped on, and a second line follows on a line of its own; a line whose text was all dragged away stays, empty; a dragged image moves; and a dropped link stays a link, with its address.
-   Expected results in Safari, Firefox, Android, and iOS, and on macOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The demo turns on `HandleDropInternalContent`. Without it, the browser drops content dragged inside the editor itself, so neither list fix (#3436, #3440) applies to it, and the change's source is Drop. A drag out of the editor is the plugin's either way.
-   A drop the plugin made shows as Format, not Drop: in the Event Viewer's `contentChanged`, and in rooster's "content changed". Drop is only for drops the browser made.
-   A press past the end of a line counts as a press on the selection only when the selection ends that line, so a scenario's drag starts from the line that its selection ends. A drop on that same line is refused: the browser sends no `drop`, only `dragend`, and the editor doesn't change. Drop on another line.
-   A link in the editor doesn't drag by itself: a press on it starts no drag. Select it first, then drag the selection (seen with rooster on `265593d`).
-   While a clicked image's editing frame shows, the editor has two `img` elements: the image, hidden, and its copy in the frame, in a shadow root that rooster's CSS selectors reach. So `_drag-clicked-image` drags `#RoosterJsContentDiv img` with `"nth": 1`, the one a person sees.
-   One Ctrl+Z after an image drop puts the image back, but with `_dragging` still in its id, and rooster's undo check compares the Content Model, which holds the id, so it counts that as a difference. That's why `move-image-to-next-line` ends by typing Done: the house rule's Ctrl+Z undoes the typing. After a drag of a clicked image, one Ctrl+Z doesn't put the editor back on any build checked, `70bec5a` and `265593d` included, so `_drag-clicked-image` has no undo check.
-   Cells dragged out of a table land as a table with the same `id` as the table they came from (`table_0`), until selecting one renames it. Don't pick tables by `id` in checks.
-   A drag of a whole line leaves that line, empty, and a drag of two whole lines leaves one empty line where they were.
-   The copy checks `ctrlKey` and `metaKey`, so on a Mac it's Cmd. A Mac's own modifier for copying in a drag is Option, which this code doesn't check. #2772 also noted that dragging an image was broken on a Mac even without the image plugin. The steps here ran on Windows; macOS isn't checked.
-   A drag in rooster never leaves the headless browser: Playwright stops it before it reaches the system, so a scenario can't drop on another app, and nothing outside the page sees the drag.
