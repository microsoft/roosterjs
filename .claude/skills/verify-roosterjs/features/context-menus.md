# Context menus

A user right-clicks in the editor, or presses Shift+F10 or the Menu key, and gets a menu for what's there: in a numbered list, Restart at 1 and Set numbering value; in a table cell, Insert, Delete, Merge, Split, Align cell, Align table, and Shading; on a selected image, alt text, sizes, crop, remove, rotate, flip, copy, and cut. Where more than one applies, such as a numbered list in a table cell, the menus join with a divider. Most items call the same APIs as the ribbon's buttons, and one Ctrl+Z undoes each change. What a change does to a list, a table, or an image belongs to [lists](lists.md), [tables](tables.md), [images](images.md), and [image-edit](image-edit.md). This page maps the menus themselves: when each one appears, how to reach its items with the mouse and the keyboard, and what each item calls.

Status: 🟢 completed. 16 scenarios pass with rooster on `265593d` (2026-12-18), and checks on them caught two past bugs on the commits before their fixes: #3007 and #3246 (see [Driving it with rooster](#driving-it-with-rooster)). They also tell apart the commits before and after #3275, which made Align cell align a cell's list items too. Four findings need maintainer confirmation: Shift+F10 with table cells selected opens no menu; since #3422, a right-click on selected cells selects the clicked cell's text instead, so the menu's Merge selected cells merges nothing; Shift+F10 on selected text collapses the selection to its start; and a bulleted item under a numbered one gets the list menu, whose items change nothing (see [Gotchas](#gotchas)). Still unchecked: a right-click itself, which a `rightClick` step can do now, but no scenario here does yet; Insert above, left, and right; Delete column and Delete table; Merge below, left, and right; Split horizontally; Align cell's right, top, middle, and bottom; Align table left and center; the other shading colors; Restart at 1 and Set numbering value on a list's first item; on the image menu, Add alternate text, which [images](images.md) checks, Size (image-edit checks Medium), Crop image, Rotate image, Flip image, and Copy image; the Editor Options that turn the menus off; touch and pen; Safari; browsers other than Edge; and macOS. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

Three layers make the menus:

-   **Which items, for which node**: `core/corePlugin/contextMenu/ContextMenuPlugin.ts`, a core plugin in every editor, handles the editor's `contextmenu` event. It asks every plugin that has `getContextMenuItems`, a context menu provider, for its items for one node: after a right-click, the node under the mouse; after a touch or a pen, the node under it (#3159); from the keyboard, the node where the selection is. For that, it collapses a text selection to its start and takes that node; for a selected image or selected cells, it takes the image or the table (`getSelectionRootNode`). It joins the providers' items with a divider between groups and fires a `contextMenu` event with them (`packages/roosterjs-content-model-core/test/corePlugin/contextMenu/ContextMenuPluginTest.ts` 'Trigger contextmenu event, skip reselect' and 'Trigger contextmenu event using keyboard').
-   **Showing them**: `plugins/contextMenuBase/ContextMenuPluginBase.ts` shows a menu for that event at the event's position on the page and stops the browser's own menu, unless the host sets `allowDefaultMenu`. With no items, it shows nothing and lets the browser's own menu open. A new menu closes the one before it (`packages/roosterjs-content-model-plugins/test/contextMenuBase/ContextMenuPluginBaseTest.ts` 'onPluginEvent creates container, prevents default and renders menu', 'onPluginEvent ignores contextMenu event with empty items', and 'onPluginEvent reuses existing container on a second event and dismisses the previous menu').
-   **Drawing them**: `react/contextMenu/plugin/createContextMenuPlugin.tsx` draws the menu as a Fluent UI `ContextualMenu`, and `react/contextMenu/utils/createContextMenuProvider.ts` turns a menu's items into its entries. A top-level item's name is its text and its `aria-label`; an item with sub-items opens a submenu, whose items have only their text. The providers take localized strings (`react/contextMenu/types/ContextMenuItemStringKeys.ts`); the demo passes none, so the menus show the English text in the code.

The demo turns all three menus on: under **Editor Options**, the ContextMenu check box, and under it List menu, Table menu, and Image menu, all checked by default (`controlsV2/sidePane/editorOptions/Plugins.tsx`, `EditorOptionsPlugin.ts`). The image menu also needs the Image Edit plugin (`controlsV2/mainPane/MainPane.tsx`). The demo adds the providers in this order, so joined menus show the list's items, then the table's, then the image's: a numbered list in a table cell gets the list menu and the table menu, and an image in a table cell gets the table menu and the image menu (seen with rooster on `265593d`).

**List menu** (`react/contextMenu/menus/createListEditMenuProvider.ts`): for a node in an `li` that's inside an `ol` the user can edit. A bulleted list gets no menu, unless it's nested inside a numbered one (see Gotchas).

-   **Restart at 1**: `setListStartNumber(editor, 1)` (`api/list/setListStartNumber.ts`), which sets the start number of the caret's item's last level. From a later item, the list splits there, and that item starts a new list at 1.
-   **Set numbering value**: a dialog, "Set numbering value", with one box, "Set value to", which starts at the item's number: the `ol`'s `start` plus the items before it. OK, or Enter in the box, calls `setListStartNumber` with the number, unless it isn't above 0 or is the number the box started with. Like Restart at 1, from a later item the list splits there. The ribbon's Set list start number calls the same function, but its box starts at 1 (see [lists](lists.md)).

**Table menu** (`react/contextMenu/menus/createTableEditMenuProvider.ts`): for a node in a `td` or `th` of a table the user can edit. Every item but Shading calls `editTable` with a `TableOperation` (`api/table/editTable.ts`), as the Table tab's buttons do (see [tables](tables.md)):

-   **Insert**: Insert above, Insert below, Insert left, Insert right. The new row or column ends up selected (#3007).
-   **Delete**: Delete column, Delete row, Delete table.
-   **Merge**: Merge above, Merge below, Merge left, Merge right, then a divider and Merge selected cells. All five are always enabled, while the Table tab's Merge stays disabled until the selection spans cells (#3629, item 14). With just a caret, only this menu reaches Merge above, below, left, and right.
-   **Split**: Split horizontally, Split vertically.
-   **Align cell**: Align left, Align center, Align right, then a divider and Align top, Align middle, Align bottom. A cell's list items get the cell's alignment too (#3275), and in a right-to-left cell, Align left and Align right follow the cell's direction (#3246).
-   **Align table**: Align left, Align center, Align right.
-   **Shading**: a grid of 18 colors, from Cyan to Black, each a button with its name as its title. A color calls `setTableCellShade` with its light-mode value (`api/table/setTableCellShade.ts`, `react/colorPicker/utils/backgroundColors.ts`).

**Image menu** (`react/contextMenu/menus/createImageEditMenuProvider.tsx`): whenever the selection is an image. A right-click on an image selects it first (`core/corePlugin/selection/SelectionPlugin.ts`), and Shift+F10 selects an image that a text selection holds alone (#3418).

-   **Add alternate text**: a dialog with one box; OK or Enter calls `setImageAltText` (see [images](images.md)).
-   **Size**: Best fit, Small, Medium, and Original (see [image-edit](image-edit.md)).
-   **Crop image**, **Rotate image** (Left, Right), and **Flip image** (Flip Horizontally, Flip Vertically): only for an image the Image Edit plugin can draw on a canvas (see [image-edit](image-edit.md)).
-   **Remove image**: removes the selected image with the menu's own `removeImage`, one change whose API name is `DeleteImage`.
-   **Copy image** and **Cut image**: run the browser's copy or cut command (`document.execCommand`), so the editor's copy and cut handlers do the work (see [copy-cut](copy-cut.md)).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Make something with a menu: a numbered list (**Paragraph** tab, **Numbered List**), a table (**Table** tab, **Insert table**, then a square in the grid), or an image (paste one; see [images](images.md)).
3. Right-click in a numbered item, in a table cell, or on an image. On a Mac, that's Control+click or a two-finger click.
4. Or, on Windows and Linux, put the caret there and press Shift+F10, or the Menu key if the keyboard has one. For an image, select it first: put the caret just before it and press Shift+ArrowRight.
5. Click an item. An item with an arrow opens a submenu. From the keyboard, the menu opens with its first item focused: ArrowDown and ArrowUp move, and ArrowUp on the first item goes to the last; ArrowRight opens a submenu; Enter picks the focused item; and Escape closes a submenu, then the menu, and puts the focus back in the editor.
6. Ctrl+Z undoes each change.
7. To turn a menu off, click **Show side pane**, then **Editor Options**, and clear ContextMenu, or List menu, Table menu, or Image menu under it. Each option change recreates the editor.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives the menus with scenarios, as for [tables](tables.md#driving-it-with-rooster): JSON files of steps a user takes, played with `play`. The scenarios here were written before rooster could right-click, so every one opens the menu with Shift+F10, which takes the keyboard path: the menu is for the node where the selection is. The menus are on the page, outside the editor, so steps click their items like any other control, and checks read what the item did in the editor; screenshots show the menus themselves.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/context-menus/restart-at-1.json --checks tools/rooster/scenarios/context-menus/_checks/restart-at-1.json
yarn rooster key Shift+F10         # opens the menu where the caret is
yarn rooster screenshot menu.png   # the whole page, menu included
yarn rooster click --text "Restart at 1"
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/context-menus/`](../../../../tools/rooster/scenarios/context-menus/)); each builds its content from the ribbon and the keyboard, or pastes an image or a table first:

-   `restart-at-1`: makes a numbered list of three items and picks Restart at 1 in Three.
-   `set-numbering-value`: makes a numbered list of three items and, in Two, picks Set numbering value and enters 10.
-   `restart-at-1-in-table-cell`: makes a numbered list of two items in A1 of a 2 x 2 table and picks Restart at 1 in Two, from the joined list and table menu.
-   `insert-below`: in B1 of a 2 x 2 table, picks Insert, Insert below.
-   `merge-above-from-keyboard`: fills a 2 x 2 table and, in B2, picks Merge, Merge above with the keyboard only: Shift+F10, ArrowDown twice, ArrowRight, and Enter.
-   `split-vertically`: in B1, picks Split, Split vertically.
-   `delete-row`: fills a 2 x 2 table and, in B2, picks Delete, Delete row.
-   `align-cell-center-with-list`: makes a bulleted list in A1 of a 2 x 2 table and picks Align cell, Align center.
-   `rtl-cell-align-left`: pastes `../tables/_rtl-cells.html`, a table whose two cells are right to left, and in the first cell picks Align cell, Align left.
-   `align-table-right`: in B1, picks Align table, Align right.
-   `shading`: in B1, picks Shading, Yellow.
-   `remove-image`: pastes `../images/_image.html`, selects the image with Shift+ArrowRight, and picks Remove image.
-   `cut-image-then-paste`: pastes the same image, selects it, picks Cut image, then presses Ctrl+End and Ctrl+V.
-   `shift-f10-on-selected-text`: selects "world" in "Hello world", presses Shift+F10 and Escape, and types X.
-   `merge-selected-cells-from-keyboard`: fills a 2 x 2 table, selects A1 and B1 from the keyboard, presses Shift+F10, and presses the keys that reach Merge selected cells: ArrowDown twice, ArrowRight, ArrowUp, and Enter.
-   `shift-f10-in-nested-bulleted-item`: makes a numbered item, One, with a bulleted item, Two, under it, then presses Shift+F10 in Two, types X, and presses Escape.

The image scenarios paste the images area's `_image.html`, a 200 x 100 PNG with alt text, text after it, and a second paragraph, and `rtl-cell-align-left` pastes the tables area's `_rtl-cells.html`, rather than keep copies here. They aren't in the default `diff`, for the reason tables gives: a scenario clicks its build's ribbon. For any change to the menus, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/context-menus
```

Useful checks for the menus (every kind is in the [README](../../../../tools/rooster/README.md#checks)): `list` with each item's `markerText`, and `dom` with `ol + ol` and `start`, for the list menu; `table`, `dom` with `td[rowspan]` or `td[colspan]`, `css` with `backgroundColor`, `textAlign`, and `alignSelf`, and `layout` with `rightGap`, for the table menu; `image` and `dom`, for the image menu; `text` for what typing does after the menu; and `undo` and `noPageErrors`. The checks here read what an item did, not the menu itself, which a check sees only with `"page": true`: a menu that didn't open shows up as a blocked click, or, from the keyboard, as keys that reached the editor instead.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `1426058` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/context-menus/_checks/), with the same name as the scenario and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/context-menus/insert-below.json --checks tools/rooster/scenarios/context-menus/_checks/insert-below.json --base a6071da --candidate f2d2e3b
```

Each of these scenarios' checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3007 (`a6071da` → `f2d2e3b`): in `insert-below`, both builds add the row, but the base leaves the selection in B1, so the new row isn't gray, and the fix selects the new row. #3005 reported it: after an insert, the selection stayed on the old cell. Since #2988, the editor's model of a table often had no column widths, and the code that clears the old selection counted the columns by them; #3007 counts the cells instead.
-   #3246 (`febf50f` → `0b66b49`): in `rtl-cell-align-left`, the base puts the right-to-left cell's text on the right (`text-align: right`), and the fix puts it on the left. [tables](tables.md) proves the same fix from the Table tab, with a copy of its scenario for the January 2026 ribbon; the menu's steps are the same on both builds.

#3275 isn't a bug fix: it made Align cell align a cell's list items too. The same kind of check tells its commits apart: in `align-cell-center-with-list` (`5794d0a` → `abc43d1`), both builds center Item's text in A1, but the base leaves its bullet at the cell's left edge (`align-self: auto` in a block list), and #3275 centers the item as a whole, so the bullet moves in next to the text (`align-self: center` in a flex column).

All six builds predate the DevTools hook (#3455), so these checks read the DOM only. The menus have the same items in these builds, so the same steps run on both sides. Every scenario also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change.

On `265593d`, `master` when these maps ran, with the same browser, OS, and harness tree, all 16 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`), whose basis is the map unless the expected results below say otherwise. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/context-menus`, found no differences, and the house rules held on every sample. Three scenarios show findings (see Gotchas). Their checks in `_checks/` keep only the house rules, and each has a second checks file that adds what's assumed and fails on `265593d` on purpose: `_checks/shift-f10-on-selected-text-keeps-selection.json`, `_checks/merge-selected-cells-from-keyboard-merged.json`, and `_checks/shift-f10-in-nested-bulleted-item-no-list-menu.json`.

For anything rooster can't drive yet, or no scenario here does yet, use the demo by hand: a touch or a pen, the Editor Options that turn the menus off, macOS, where Shift+F10 opens no menu, and a right-click, which a `rightClick` step can do now, though no scenario here does. A right-click asks the menus about the node under the mouse rather than the selection's, so it can differ from Shift+F10, as two of the findings show.

A context menu bug's PR gives its starting content as a scenario, as tables describes (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)): it adds the scenario to `tools/rooster/scenarios/context-menus/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the steps out for a person, with a right-click where the scenario presses Shift+F10 if the bug shows that way too, such as Paragraph, a click in the editor, Numbered List, "One", Enter, "Two", Enter, "Three", then a right-click on Three and Restart at 1. `yarn rooster play <scenario>` replays the same steps.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-api/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `contextMenu`. `roosterjs-react` has no tests, so nothing tests the menus' items themselves: which ones show, their text, or the menus' own code, such as Set numbering value's box and Remove image. None of the tests cited here are Chrome-only.

-   From the keyboard, the menus are asked about the node at the start of the selection, and every provider's items are joined, with a divider between groups. `packages/roosterjs-content-model-core/test/corePlugin/contextMenu/ContextMenuPluginTest.ts` 'Trigger contextmenu event using keyboard'. ✅ on `265593d` for the list menu in a numbered item, the table menu in a cell, and the image menu on a selected image: a scenario picks from each. The joined menu for a numbered list in a cell, list items first, then a divider and the table's, was seen with rooster on `265593d`, and `restart-at-1-in-table-cell` picks from it.
-   After a right-click, they're asked about the node under the mouse. Same file, 'Trigger contextmenu event, skip reselect'. Not checked with rooster yet: a `rightClick` step can do it, but no scenario here does.
-   With no items, no menu opens, and the browser's own menu isn't stopped. `packages/roosterjs-content-model-plugins/test/contextMenuBase/ContextMenuPluginBaseTest.ts` 'onPluginEvent ignores contextMenu event with empty items'. Seen with rooster on `265593d` for Shift+F10 in a bulleted list and in a plain paragraph; a headless browser draws no menu of its own.
-   Restart at 1 in a later item starts a new list there, at 1. `publicApi/list/setListStartNumberTest.ts` 'single selected list item'; `packages/roosterjs-content-model-dom/test/modelToDom/handlers/handleListTest.ts` 'Context has UL and OL, 2 level OL list item, reuse level 1 and restart number'; `packages/roosterjs-content-model-dom/test/formatHandlers/list/listLevelThreadFormatHandlerTest.ts` 'OL with start number override'. ✅ on `265593d`: 1., 2., 1. in a list of its own, and 1., 1. in a table cell.
-   Set numbering value starts a new list at the number, and the items after it carry on. The same tests, and `handleListTest.ts` 'Context has OL, single OL list item, reuse existing OL element'. ✅ on `265593d`: 1., 10., 11.
-   Insert below adds a row under the caret's row and selects it, and B1 isn't selected anymore. `modelApi/table/insertTableRowTest.ts` 'table with single selection', and `modelApi/table/clearSelectedCellsTest.ts` 'clear selection marker', which clears a caret in a cell of a table with no column widths, as #3007 made it; the selection's #C6C6C6 gray is from `packages/roosterjs-content-model-core/test/coreApi/setDOMSelection/setDOMSelectionTest.ts` 'Select Table Cells TBODY'. ✅ on `265593d`.
-   Merge above makes the caret's cell span up into the cell above, and the merged cell keeps both cells' text. `modelApi/table/mergeTableRowTest.ts` 'table with row selection'; `packages/roosterjs-content-model-dom/test/modelApi/editing/normalizeTableTest.ts` 'Normalize a table with mixed above-spanned cells'. ✅ on `265593d`, from the keyboard.
-   Split vertically splits the caret's cell into two, one above the other, and the cell beside it spans both. `modelApi/table/splitTableCellVerticallyTest.ts` 'single cell selection'. ✅ on `265593d`.
-   Delete row removes the caret's row. `modelApi/table/deleteTableRowTest.ts` 'table with selection at end'. ✅ on `265593d`.
-   Align cell centers the cell and its list items, bullets included. `modelApi/table/alignTableCellTest.ts` 'align to center' and 'align to center with ListItem block' (#3275); `packages/roosterjs-content-model-dom/test/formatHandlers/list/listItemAlignFormatHandlerTest.ts` 'End with parent'. ✅ on `265593d`.
-   In a right-to-left cell, Align cell, Align left aligns to the end, which is the left. `alignTableCellTest.ts` 'align to left - RTL' (#3246). ✅ on `265593d`.
-   Align table, Align right, puts the table against the right edge. `modelApi/block/alignTableAndDividerTest.ts` 'Align table to right'. ✅ on `265593d`.
-   Shading shades the caret's cell and no other. `publicApi/table/setTableCellShadeTest.ts` 'Table with table content selection'. ✅ on `265593d`, with Yellow.
-   Cut image deletes the selected image. `packages/roosterjs-content-model-core/test/corePlugin/copyPaste/CopyPastePluginTest.ts`, under Cut, 'Selection not Collapsed and image selection'. ✅ on `265593d`. That Ctrl+V pastes it back with its alt text and size needs maintainer confirmation (see below).
-   Shift+F10 on a text selection that holds just an image selects the image, so the image menu opens: `packages/roosterjs-content-model-core/test/corePlugin/selection/SelectionPluginTest.ts` 'From Range, Press Shift+F10 with a single image in selection' (#3418), which [images](images.md) checks.
-   One Ctrl+Z undoes each item's change. That's the map's house rule; no test asserts it for the menus. It held in every scenario.

Needs maintainer confirmation:

-   Whether Shift+F10 with table cells selected should open the table menu, as a right-click on a cell does (see Gotchas). `_checks/merge-selected-cells-from-keyboard-merged.json` assumes so, so that the keys for Merge selected cells merge A1 and B1, and fails on `265593d`.
-   Whether a right-click on selected cells should keep them selected, as it did before #3422, so that Merge selected cells merges them (see Gotchas). A `rightClick` step can check it now, but no scenario here does yet.
-   Whether Shift+F10 should leave a text selection as it is, as a right-click does and as #3159 made a touch do (see Gotchas). `_checks/shift-f10-on-selected-text-keeps-selection.json` assumes so, so that X replaces the selected word, and fails on `265593d`.
-   Whether a bulleted item nested in a numbered list should get the list menu (see Gotchas). `_checks/shift-f10-in-nested-bulleted-item-no-list-menu.json` assumes not, so that X typed after Shift+F10 reaches the editor, and fails on `265593d`.
-   What Remove image and a pasted-back Cut image should give. No test covers the menu's `removeImage`, and no test pastes a cut image back, so `remove-image` and the last two content checks in `cut-image-then-paste` have an `assumption` basis. Every assumption held on `265593d`.
-   Whether the Table tab's Merge should stay disabled with just a caret, while this menu offers Merge above, below, left, and right (#3629, item 14).
-   Expected results in Safari, Firefox, Android, and iOS, and with touch or a pen.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The steps ran on Windows 11 in Edge, and macOS isn't checked. On a Mac, Chromium opens no context menu for Shift+F10 (`web_frame_widget_impl.cc`), and Playwright sends it with no editing command, so no scenario here reaches a menu there: a step that clicks a menu item is blocked, and keys meant for a menu go to the editor. Playwright also drops every `insert…` editing command there, so Enter and Tab, which most scenarios press, reach the editor as key events alone, and it sends Control+Home and Control+End, which the image scenarios press, with no editing command. Escape, the arrow keys, and Shift+ArrowLeft and Shift+ArrowRight get the Mac's own commands for them, and `ControlOrMeta+a` and `ControlOrMeta+v` press Cmd, which Playwright sends as select all and paste (`macEditingCommands` in `playwright-core`). On a Mac, open the menus with a right-click.
-   Shift+F10 and a right-click can give different menus. The keyboard asks about the selection's node: with cells selected, that's the table itself, which isn't inside a cell, so `getEditingTable` finds no cell and the table menu doesn't open; with nothing else to offer, no RoosterJS menu opens at all (seen with rooster on `265593d`). A right-click asks about the cell under the mouse. In a person's browser, the browser's own menu opens instead, and the keys move through it. rooster's headless browser draws no menu of its own, so there `merge-selected-cells-from-keyboard`'s keys go to the editor: the arrows leave the caret in B1, between "B" and "1", and Enter breaks B1's text into two lines. Needs maintainer confirmation.
-   A right-click on selected cells doesn't keep them selected since #3422, which made a cell selection draggable: a mouse-down inside selected cells, with either button, selects the clicked cell's text instead (`setTableDragSelection` in `core/corePlugin/selection/SelectionPlugin.ts`). #3422 puts dropping that content behind the `HandleDropInternalContent` experimental feature (`plugins/dragAndDrop/DragAndDropPlugin.ts`); the mouse-down change applies whether or not that feature is on. The table menu opens for that cell, and Merge selected cells merges nothing. Before #3422, at `13b4728`, the cells stay gray and Merge selected cells merges A1 and B1. Seen at `13b4728`, `d1ad2e8` (#3422), and `265593d` with a one-off Playwright script's right-click in headless Edge 159, from before rooster could right-click; #3629, item 3, traces a left-click symptom to the same #3422 change. Needs maintainer confirmation.
-   Shift+F10 collapses a text selection to its start, even where no menu opens. `getFocusedNode` collapses the range it gets from `getDOMSelection` to find the menus' node, and that range is the page's live selection. So after selecting "world", Shift+F10, Escape, and X, the text reads "Hello Xworld" (seen with rooster on `265593d`), and where no RoosterJS menu applies, the selection is gone before the browser's own menu opens. A right-click on the same selection keeps it, and X then replaces it ("Hello X", seen with the same one-off script). #3159 described the same collapse as wrong for a touch or a pen, whose long press selects a word, and since then they take the node under the finger instead; the keyboard still collapses. Needs maintainer confirmation.
-   A bulleted item nested in a numbered list gets the list menu, since its `li` has the numbered list's `ol` as an ancestor. Restart at 1 and Set numbering value then set the start number of the item's last level, its bulleted one, and a bulleted level's start number changes nothing (`listLevelThreadFormatHandlerTest.ts` 'UL with start number override, nothing should be changed'). Set numbering value's box starts at the numbered list's start plus all of its own items, 2 under one numbered item, and entering 5 left the HTML as it was; the ribbon's Set list start number is disabled there (seen with rooster on `265593d`). In `shift-f10-in-nested-bulleted-item`, the menu takes the X typed after Shift+F10, so it never reaches the editor. Needs maintainer confirmation.
-   After Insert, the new row or column is selected, so the next Shift+F10 opens no menu, for the reason above (seen with rooster on `265593d`). Click into a cell, or move the caret, first.
-   Top-level items carry their name as an `aria-label`, so steps can click them with `label`, such as "Shading" or "Remove image", or with `text` where nothing else on the page has that text, such as "Restart at 1". But Insert, Delete, Merge, Split, and Align table also name controls on the Table tab, so steps pick the menu's with a selector on Fluent UI's menu-item class, such as `.ms-ContextualMenu-link[aria-label='Merge']`. Submenu items have only their text, so steps click them with `text`. "Align center" and "Align right" also match a hidden element elsewhere on the page, so steps add Playwright's text match to the selector instead, as in `.ms-ContextualMenu-link:has-text('Align center')`.
-   Fluent UI opens a submenu when the mouse rests on its item, and the mouse stays where the last click left it. If the menu opens under the mouse, keys can land in the wrong submenu: with the caret in A1 right after a click on A1, Shift+F10, ArrowDown twice, ArrowRight, ArrowDown, and Enter inserted a row instead of merging (seen with rooster on `265593d`). So the table scenarios open the menu where the mouse isn't: they put the caret in column B, or the mouse rests on a ribbon button.
-   Set numbering value's box has its label, "Set value to", as an `aria-label` only since #3387. On older builds, click it with `.ms-Dialog-main input`, as [lists](lists.md) does for the ribbon's dialog. A number that isn't above 0, or the number the box started with, changes nothing.
-   After a paste, the "(Ctrl)" paste-options button shows, and the next Control, even in Ctrl+Home, opens its options. The image scenarios press Escape first, which closes the button.
-   The image menu opens for a selected image only. The image scenarios select the image from the keyboard, as [images](images.md) does, which starts no image edit; a click starts one, and [image-edit](image-edit.md#gotchas) says what an edit does to the undo check.
-   In Safari, opening the menu in a table cell can stretch the selection to the start of the next cell, so `editTable` collapses a text selection to its start before a table operation there (`fixUpSafariSelection` in `api/table/editTable.ts`, #2588; `editTableTest.ts` 'edit in safar'). rooster drives Edge and Chrome, so that isn't checked.
-   Cut image and Copy image use the browser's clipboard. A headless browser has its own, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which `cut-image-then-paste` overwrites.
-   rooster can't load `?preset=` URLs yet: `play` always opens the demo without a query, so make content from the ribbon or a paste. The scenarios here open the menus with Shift+F10, which opens no menu on a Mac; a `rightClick` step right-clicks instead.
