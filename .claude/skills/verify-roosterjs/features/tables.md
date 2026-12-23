# Tables

A user inserts a table from the ribbon, types in its cells, and changes it: formats it with a style or options such as a total row or last column; shades cells; sets borders; inserts and deletes rows and columns; merges and splits cells; sets cell sizes and distributes rows and columns; fits the columns to their content or to the window, or fixes their widths, with AutoFit; and aligns cells and the whole table. Each change edits the table through the Content Model, and one Ctrl+Z undoes it. Hover handles (insert, resize, move, and select) are a separate area, `table-edit`.

Status: 🟢 completed. 12 scenarios pass with rooster on `master` at `b560b8e` (2026-12-15), and checks on them caught four fixed bugs on the commits before the fixes: #3453, #3462, #3277, and #3246 (see [Driving it with rooster](#driving-it-with-rooster)). 4 more scenarios, for AutoFit, pass on `b78dcc9` (2026-12-23), from #3650, which added it. A check on one of them caught Fixed Column Width widening columns narrower than 30px on an earlier commit of that pull request, `52e41a3`. Still unchecked: Format Table styles, Header Row, First Column, banded rows and columns, Table Title, border colors and widths and the other border positions, Insert above and left, Delete row and table, Shift cells, Merge above, below, left, and right, Split vertically, Cell height, Distribute rows, AutoFit on merged cells, AutoFit Window as the window resizes (only a one-off script has tried it), Align table left and right, the cell alignments other than left, Shift+Arrow and triple-click selection, the right-click menu, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

Every entry point below is on the ribbon's **Table** tab (`controlsV2/tabs/ribbonButtons.ts`). Every button except Insert table is disabled unless the caret or the selection is in a table (`formatState.isInTable`):

-   **Insert table** (also on the Insert tab): a 10×10 grid of squares. The square for N columns and M rows calls `insertTable` with the demo's black borders (`react/ribbon/buttons/insertTableButton.tsx`, `api/table/insertTable.ts`). A new table's columns start 120px wide with up to 4 columns, 100px with up to 6, and 70px beyond (#3223).
-   **Cell height** and **Cell width** boxes: `setTableCellSize` (`api/table/setTableCellSize.ts`). A box applies as you type, once the value is at least the minimum, 22px for height and 30px for width (`dom/modelApi/editing/normalizeTable.ts`); a smaller value shows "Enter a size of at least N px." (`controlsV2/demoButtons/tableCellSizeButtons.tsx`, #3500).
-   **Format Table**: table styles such as Table Grid, Plain Table 1 to 5, and Grid and List Tables with accents, applied with `formatTable` (`controlsV2/demoButtons/formatTableButton.ts`, `api/table/formatTable.ts`, `dom/modelApi/editing/applyTableFormat.ts`).
-   **Set table shade color**: a color picker; `setTableCellShade` shades every cell with the selection in it (`api/table/setTableCellShade.ts`, `dom/modelApi/editing/setTableCellBackgroundColor.ts`).
-   **Table Title**: a dialog, "Insert Table", with a Title field (`controlsV2/demoButtons/tableTitleButton.ts`).
-   **Options**: Header Row, First Column, Total Row, Last Column, Banded Columns, and Banded Rows. Each toggles that option with `formatTable` (`controlsV2/demoButtons/tableOptionsButton.ts`). Total Row and Last Column came in #3509.
-   **Insert** (Insert above, below, left, right), **Delete** (Delete column, row, table, Shift cells up, Shift cells left), **Merge** (Merge above, below, left, right, Merge selected cells), **Split** (Split horizontally, vertically), **Align table cell** (Align left, center, right, top, middle, bottom), and **Align table** (Align left, center, right). Each calls `editTable` with a `TableOperation` (`controlsV2/demoButtons/tableEditButtons.ts`, `api/table/editTable.ts`, `types/enum/TableOperation.ts`), which runs the matching function in `packages/roosterjs-content-model-api/lib/modelApi/table/`, such as `insertTableRow`, `mergeTableCells`, `splitTableCellHorizontally`, or `alignTableCellHorizontally`, or for Align table, `alignTableAndDivider` in `modelApi/block/` (#3497).
-   **Table Border** (All, No, Left, Right, Top, Bottom, Inside, and Outside Borders) draws with the pen that **Table Border Color**, **Table Border Width** (0.25 to 6 pt), and **Table Border Style** (dashed, dotted, solid, groove, ridge, inset, outset, and double, which the menu lists as "doubled") set (`api/table/applyTableBorderFormat.ts`, `controlsV2/demoButtons/tableBorder*Button.ts`). Applying a border that every targeted edge already has turns it off (#3464).
-   **Distribute columns** and **Distribute rows**: `editTable(editor, 'distributeColumns')` and `editTable(editor, 'distributeRows')` even out the selected columns or rows. A single selected column or row (including a caret) distributes the whole table; merged cells include all the dimensions they cover. Distribution leaves unselected sizes alone. Like other `editTable` operations, the table is then normalized and its style reapplied, even when no sizes could be distributed. Row heights are minimums, so content can grow (`api/table/editTable.ts`, `modelApi/table/distributeTableSize.ts`, #3510).
-   **AutoFit** (AutoFit Contents, AutoFit Window, Fixed Column Width): `editTable` with `autoFitContents`, `autoFitWindow`, or `fixedColumnWidth`, a `TableAutoFitOperation` (`controlsV2/demoButtons/tableEditButtons.ts`, `api/table/editTable.ts`, `types/enum/TableOperation.ts`), resizes the whole table from its columns' current widths (`modelApi/table/autoFitTable.ts`). AutoFit Contents removes the table's width and layout and every column's and cell's width, so the browser fits each column to its content: short columns shrink, and text widens its column until the table is as wide as the editor, then wraps. AutoFit Window makes the table 100% wide with a fixed layout and gives each cell its column's share of the width as a percentage, so the table spans the editor and keeps its proportions as the window resizes. Fixed Column Width keeps each column's width in pixels, even one narrower than the 30px minimum of Cell width and of dragging a border, with a fixed layout and the table as wide as its columns, so the table keeps its width, and text wraps inside its column and makes its row taller instead of widening the column. AutoFit Contents and AutoFit Window also set every row back to the 22px minimum, even one with a height from Cell height, since heights measured before the columns changed would keep rows tall. Nothing records which one a table has: each resizes the table once, and later edits size it as usual. The right-click menu doesn't offer AutoFit.

Elsewhere:

-   Selecting cells: drag from one cell to another, triple-click a cell, or extend a cell selection with Shift+Arrow (`core/corePlugin/selection/SelectionPlugin.ts`). A style rule with `!important` highlights the selected cells (`core/coreApi/setDOMSelection/setTableCellsStyle.ts`).
-   Tab moves to the next cell and selects its content, Shift+Tab moves back, and Tab in the last cell adds a row (`SelectionPlugin.ts`, `plugins/edit/tabUtils/handleTabOnTableCell.ts`).
-   Right-clicking a cell opens the table menu: Insert, Delete, Merge, Split, Align cell, Align table, and Shading (`react/contextMenu/menus/createTableEditMenuProvider.ts`; on in the demo through the `tableMenu` option).
-   **Clear format** (Paragraph tab) on selected cells clears their formatting but keeps their borders, width, height, and vertical alignment (`packages/roosterjs-content-model-api/lib/modelApi/common/clearModelFormat.ts`, #3277).
-   Right to left (Paragraph tab) sets the direction of the paragraphs in the selected cells, not of the cells (`packages/roosterjs-content-model-api/lib/modelApi/block/setModelDirection.ts`). A cell gets a direction of its own from pasted HTML, such as `<td dir="rtl">`, and Align table cell follows it (#3246).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor, click the **Table** tab, and click **Insert table**, its first button. Pick a square in the grid: each square's accessible name is "<columns> x <rows> table".
3. Type in the first cell, and press Tab to move to the next one.
4. To select cells, drag from one cell to another. The selected cells turn gray.
5. Use the Table tab's buttons on the caret's cell or on the selected cells. Many show only an icon; hover one for its name. At widths like 1280px, the last three buttons, Align table cell, Align table, and AutoFit, move under **More commands** (⋯). The Merge menu stays disabled until you select more than one cell.
6. Ctrl+Z undoes each change.
7. To start from a ready-made table, click **Show side pane**, then **Presets**, and pick Simple Table, Simple Table With Header, or Merged Table No Text; or add `?preset=sTable`, `?preset=sTableWithHeader`, or `?preset=mTableNoText` to the URL (`controlsV2/sidePane/presets/allPresets/tablePresets.ts`).

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives tables with scenarios: JSON files of steps a user takes, played with `play`. A step clicks a ribbon button by its `aria-label` (`label`), a menu item by its text, a color by its `title`, or a table cell by its position (`cell`); presses keys; types; or drags from one cell to another to select them. A scenario can paste a clipboard first. Every step acts like a user, through the ribbon and the mouse, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/tables/merge-row-with-outside-borders.json --checks tools/rooster/scenarios/tables/_checks/merge-row-with-outside-borders.json
yarn rooster click --cell 1,0      # or --label "Merge", or --text "Merge selected cells"
yarn rooster undo
yarn rooster down
```

`play` reloads the demo, so each scenario starts with an empty editor, then says what each step did: whether it changed the editor's HTML, and the content changes the editor reported. It saves the same evidence as `paste`. One Ctrl+Z, from an `undo` check or the house rule, undoes the scenario's last change: the last thing a step did that changed the editor's HTML, such as its last key, or the last word it typed, other than selecting cells (see Gotchas).

Scenarios ([`tools/rooster/scenarios/tables/`](../../../../tools/rooster/scenarios/tables/)); each inserts a table from the ribbon unless it says otherwise, and most type in its cells first:

-   `insert-row-below-merged-cell`: merges A1 and A2, then inserts a row below B2.
-   `insert-column-right-of-merged-cell`: merges A1 and B1, then inserts a column right of B2.
-   `merge-row-with-outside-borders`: gives the first row dashed outside borders, then merges it.
-   `clear-format-in-table`: shades A1 red, gives the first row dashed outside borders, then clears the row's formatting.
-   `shade-cell-black`: shades A1 black.
-   `total-row-and-last-column`: turns on Total Row and Last Column.
-   `split-cell-horizontally`: splits A1 horizontally.
-   `delete-column`: deletes column B.
-   `align-table-center`: centers the table, from More commands.
-   `cell-width-then-distribute-columns`: types 200 in Cell width for A1, then distributes the columns.
-   `rtl-cell-align-left`: pastes `_rtl-cells.html`, a table whose cells are right to left, then aligns the first cell left, from More commands.
-   `tab-in-last-cell`: types in each cell with Tab between them, then presses Tab in the last cell.
-   `autofit-contents`: types ID, Status, and a long note in the first row, then picks AutoFit Contents, from More commands.
-   `autofit-window`: types 60 in Cell width for A1, then picks AutoFit Window, from More commands.
-   `autofit-fixed-column-width`: types ID and Status, picks Fixed Column Width, from More commands, then types a sentence in C1 and a string with no spaces in B2.
-   `autofit-contents-then-fixed-column-width`: picks AutoFit Contents as `autofit-contents` does, then Fixed Column Width, from More commands.

They aren't in the default `diff`: a scenario clicks its build's ribbon, and older builds lack some of these controls. For any change to tables, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/tables
```

Useful checks for tables (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `table`: the rows, the columns, and each cell's text, row by row as the DOM has them. A merged cell is one cell, and its paragraphs' text is joined with a space ("A1 A2").
-   `dom` with `td[rowspan]` or `td[colspan]` and `attributes`, for merges.
-   `css` on a cell, picked with `"selector": "td"` and its `text`: `backgroundColor`, `borderTopStyle` and the other sides, `width`, `height`, `direction`, and `textAlign`. Add `"effective": true` for what the text shows, such as bold in a total row or the text color on a shaded cell.
-   `layout` with `"centered": true` for Align table; with `leftGap` and `rightGap` of 0 for a table as wide as the editor, after AutoFit; and with `width` or `height` on a cell picked by its `text` or `textContains`, for a column's width or text that wraps.
-   `model` with a `path` into the Content Model, such as `blocks[0].format` or `blocks[0].rows[0].cells[0].format.width`, for the sizes AutoFit leaves: the table's `width` and `tableLayout`, and a cell's percentage. In `matches`, `null` means the format must not have that field.
-   `undo` and `noPageErrors`.

Before reading colors, end the scenario with a click outside the selected cells: the selection's gray (`rgb(198, 198, 198)`) hides their own background.

Kept case (`yarn rooster verify table-insert-row-span --base 7285f40 --candidate 7fd6465`, or with all the cases in `yarn rooster selftest`):

-   ✅ `table-insert-row-span` (scenario steps, `table`, and `dom`, #3453): on the base `7285f40`, inserting a row below a row that the merged A1:A2 spans makes the merge `rowspan` 3, and the new row gets 2 cells. On `7fd6465`, the merge stays `rowspan` 2, and the new row gets 3 cells. Both builds predate the DevTools hook, so this case checks the DOM only. Proven on 2026-12-15 with harness tree `5d5c687` (what `git rev-parse <commit>:tools/rooster` gives).

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-15 with Microsoft Edge 159.0.4402.55 (headless) and harness tree `5d5c687`. Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/tables/_checks/), with the same name as the scenario and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/tables/merge-row-with-outside-borders.json --checks tools/rooster/scenarios/tables/_checks/merge-row-with-outside-borders.json --base 069e5a1 --candidate a0bd759
```

Each scenario's checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3453, rows (`7285f40` → `7fd6465`): `insert-row-below-merged-cell`, as in the kept case.
-   #3453, columns (`7285f40` → `7fd6465`): in `insert-column-right-of-merged-cell`, the base makes the merged A1:B1 `colspan` 3, and the first row gets no new cell; the fix keeps `colspan` 2 and gives it one.
-   #3462 (`069e5a1` → `a0bd759`): in `merge-row-with-outside-borders`, the base gives the merged row the first cell's own right border, the solid black line that was inside the row, and the fix gives it the last cell's dashed gray one, like the rest of the row's outline.
-   #3277 (`8cc4cbf` → `01f1d23`): in `clear-format-in-table`, the base turns the first row's dashed borders solid, like the rest of the table, and the fix keeps them dashed. Both builds clear A1's red shade and keep the cells' width and height.
-   #3246 (`febf50f` → `0b66b49`): with `_rtl-cell-align-left-before-3500.json`, a variant of `rtl-cell-align-left` that clicks Align table cell on the Table tab, as the January ribbon had it, the base puts the right-to-left cell's text on the right (`text-align: right`), and the fix puts it on the left. This one pastes first, then takes steps; its `_` name keeps it out of `diff`.

Every scenario also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change.

On `master` at `b560b8e`, with the same harness tree, all 12 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha b560b8e`), whose basis is the map; the expected results below say which. One gap showed up (see Gotchas): after `shade-cell-black`, the text in the black cell stays black, so `_checks/shade-cell-black-text-color.json`, which adds a check whose basis is an assumption, fails. `diff` of `b560b8e` against itself, with `--samples tools/rooster/scenarios/tables`, found no differences, and the house rules held on every sample.

On `58427d0`, which added AutoFit, `yarn rooster mapcheck --area tables --sha 58427d0` passed all 15 scenarios and the kept case, and `shade-cell-black-text-color` still failed on purpose (2026-12-23, Microsoft Edge 159.0.4402.55, harness tree `8526f2c`). `diff` against its parent, `09d6a07`, with `--samples tools/rooster/scenarios/tables`, found the other 12 scenarios the same, and the parent couldn't run the 3 AutoFit scenarios, since it has no AutoFit to click.

On `b78dcc9`, which keeps columns narrower than 30px under Fixed Column Width, `yarn rooster mapcheck --area tables --sha b78dcc9` passed all 16 scenarios and the kept case, and `shade-cell-black-text-color` still failed on purpose (2026-12-23, Microsoft Edge 159.0.4402.55, harness tree `7207f33`). With the same browser and harness tree, `verify --sample tools/rooster/scenarios/tables/autofit-contents-then-fixed-column-width.json --checks tools/rooster/scenarios/tables/_checks/autofit-contents-then-fixed-column-width.json --base 52e41a3 --candidate b78dcc9` proved the fix: after AutoFit Contents, Fixed Column Width on `52e41a3`, whose code is `58427d0`'s, widened the 16px ID column to 30px, so the table ended 14px past the editor's right edge; on `b78dcc9`, the column stayed 15.7px wide, and the table as wide as the editor. Both builds kept the house rules.

To capture a table for a new scenario, or for anything rooster can't drive yet, such as a right-click or a preset, use the demo by hand: the Content Model pane shows each cell's format and spans, and the Format State pane shows whether the selection can merge.

A table bug's PR gives its starting content in this map's form, a scenario (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)). It adds the scenario that shows the bug to `tools/rooster/scenarios/tables/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the scenario's steps out as what a person clicks and types on the public demo and on the PR's preview, from an empty editor as `play` starts: for example, Table, a click in the editor, Insert table, 3 x 3, a drag across the first row, then Merge and Merge selected cells. Write the steps for a person's window, not rooster's 1280px one: in a wider window, Align table cell, Align table, and AutoFit sit on the Table tab instead of under More commands. A scenario that pastes first points its `paste` at a sample in `tools/rooster/samples/paste/`, added with its `provenance` as that section says, which a person imports in the Paste pane before the clicks; to turn an HTML clipboard like `_rtl-cells.html` into one, paste it in the demo and save it with the Paste pane's Export Clipboard Data. `yarn rooster play <scenario>` replays the same steps.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-api/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `modelApi/table`. None of the tests cited here are Chrome-only.

-   Inserting a table gives the requested rows and columns of empty cells and puts the caret in the first one. `publicApi/table/insertTableTest.ts` "should insert table with proper indentation when cursor is in indented text" (a 2×2 table whose cells hold only a line break, with the caret in the first); `modelApi/table/createTableStructureTest.ts` "Create 2\*3 table" (the row and column counts). ✅ on `b560b8e`, 3×3 and 2×2, typed in cell by cell with Tab (`packages/roosterjs-content-model-core/test/corePlugin/selection/SelectionPluginTest.ts` "From Range, Press Tab").
-   Merge selected cells makes one cell that spans the selection, and keeps the borders around the merged area. `modelApi/table/mergeTableCellsTest.ts` "table with row selection", "table with column selection", and "preserves the borders that delimit the merged area" (#3462). ✅ on `b560b8e`.
-   Inserting a row or a column next to a merged cell gives the new row or column cells of their own, so the merge keeps its size. `modelApi/table/insertTableRowTest.ts` "table with complex scenario - insertBelow" and `insertTableColumnTest.ts` "table with complex scenario - insertRight" (#3453). ✅ on `b560b8e`.
-   Delete column removes the caret's column. `modelApi/table/deleteTableColumnTest.ts` "table with selection in middle". ✅ on `b560b8e`.
-   Split horizontally splits the cell in two side by side, and the cells below span both halves. `modelApi/table/splitTableCellHorizontallyTest.ts` "single cell selection". ✅ on `b560b8e`.
-   Outside Borders draws the pen's border around the selection's outline. `publicApi/table/applyTableBorderFormatTest.ts` "Outside Borders". ✅ on `b560b8e`, with the dashed pen.
-   Shading a cell black sets its background and its own text color, white. `publicApi/table/setTableCellShadeTest.ts` "Table with table content selection"; `packages/roosterjs-content-model-dom/test/modelApi/editing/setTableCellBackgroundColorTest.ts` "Set to a dark color". ✅ on `b560b8e`. The shade leaves the text's own color alone (see Gotchas).
-   Total Row makes the last row header cells and bold; Last Column makes the last column bold; neither changes the first row or column. `packages/roosterjs-content-model-dom/test/modelApi/editing/applyTableFormatTest.ts` "Apply total row and last column without changing the first row or column". ✅ on `b560b8e`.
-   Distribute columns with a caret in a cell makes every column the same width and keeps the table's width. `publicApi/table/editTableDistributionTest.ts` "distributes all columns for a caret in a cell". ✅ on `b560b8e`: 200px and 120px became 160px and 160px.
-   AutoFit Contents removes the table's, columns', and cells' widths, so each column fits its content. `modelApi/table/autoFitTableTest.ts` "autoFitContents removes table, column and cell sizes so columns fit their content". ✅ on `58427d0`: the ID and Status columns shrank to 16px and 40px, the note's column took the rest of the editor's width, and the note wrapped.
-   AutoFit Window makes the table 100% wide with a fixed layout, and keeps the columns' proportions as percentages, a merged cell taking those of every column it covers. `autoFitTableTest.ts` "autoFitWindow makes the table 100% wide and keeps column proportions in percentages" and "autoFitWindow gives a merged cell the percentages of all the columns it covers". ✅ on `58427d0`: columns of 60px, 120px, and 120px became 20%, 40%, and 40% of a table as wide as the editor. A one-off script on the same build resized the window to 900px and 1600px, and the table stayed as wide as the editor, at 20%, 40%, and 40%.
-   Fixed Column Width keeps the columns' widths in pixels with a fixed layout, and the table as wide as its columns, so text typed afterwards wraps instead of widening a column. `autoFitTableTest.ts` "fixedColumnWidth keeps the current column widths in pixels with fixed layout". ✅ on `58427d0`: the columns stayed 120px, a sentence wrapped and made its row 93px tall, and a string with no spaces broke across lines inside its column (see Gotchas). A column narrower than 30px, such as one AutoFit Contents shrank, keeps its width too, so the table doesn't grow: `autoFitTableTest.ts` "fixedColumnWidth keeps columns narrower than the minimum cell width, so the table does not grow". ✅ on `b78dcc9`: after AutoFit Contents, the ID column stayed 15.7px, and the table stayed as wide as the editor.
-   Align table, Align center centers the table. `modelApi/block/alignTableAndDividerTest.ts` "Align table to center". ✅ on `b560b8e` (`layout` with `centered`).
-   In a right-to-left cell, Align left aligns to the end, which is the left. `modelApi/table/alignTableCellTest.ts` "align to left - RTL" (#3246). ✅ on `b560b8e`.
-   Clear format on selected cells keeps their borders, width, height, and vertical alignment, and clears the rest of their format, including the shade. `modelApi/common/clearModelFormatTest.ts` "Model with selection under table should preserve borders", "should preserve verticalAlign", "should preserve height and width", and "should clear non-preserved properties and keep preserved ones" (#3277). ✅ on `b560b8e` for the borders, width, height, and shade; rooster doesn't check vertical alignment yet.
-   One Ctrl+Z undoes each of these changes. That's the map's house rule; no test asserts it for tables. It held in every scenario.
-   Tab in the last cell adds a row of empty cells and puts the caret in its first cell. `packages/roosterjs-content-model-plugins/test/edit/tabUtils/handleTabOnTableCellTest.ts` "Create new row". ✅ on `b560b8e`.
-   Cell size: `publicApi/table/setTableCellSizeTest.ts`, such as "clamps dimensions to the resizer minimums". Distribute rows: `editTableDistributionTest.ts` "distributes all rows for a caret in a cell". Border toggling: `applyTableBorderFormatTest.ts` "toggle borders" (#3464). Not checked with rooster yet.

Needs maintainer confirmation:

-   Whether shading should also recolor text that has its own color (see Gotchas).
-   Whether the Table tab's Merge menu should stay disabled for Merge above, below, left, and right with just a caret; the right-click menu offers them with a caret.
-   Whether AutoFit Contents and AutoFit Window should keep a row height set with Cell height; they set every row back to the minimum.
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The ribbon gives its buttons no `title`, and many show only an icon, but each has its name as an `aria-label`, so steps click them with `label`. "Insert" names both the Insert tab and the Table tab's Insert menu, so pick the menu with `"nth": 1`.
-   The Table tab overflows at rooster's 1280px window since #3500 added the Cell height and Cell width boxes: Align table cell, Align table, and AutoFit sit under **More commands**. There, "Align table" matches both items, so pick it with `"nth": 1`. Builds from before #3500 have the two Align buttons on the tab, so a scenario for them needs its own steps.
-   A `text` click matches any visible text that contains it, the editor's text too, and with several matches it picks the one whose whole text it is. So a scenario that types a menu item's name, then clicks the item by its text, clicks the typed text instead on a build without that item, and `diff` reports a change instead of a step it couldn't run. Keep menu names out of typed text.
-   Every Table tab button except Insert table is disabled until the caret or selection is in a table, and the whole Merge menu stays disabled until you select more than one cell: `canMergeTableCell` is set only for a selection that spans cells (`dom/modelApi/editing/retrieveModelFormatState.ts`). rooster blocks a step that clicks a disabled control.
-   Table Border Color, Width, and Style only set the pen; nothing changes until you pick a Table Border position. The pen starts as a 1px solid gray line (`rgb(171, 171, 171)`).
-   The Cell height and Cell width boxes apply as you type, without Enter: each keystroke that leaves a value at or above the minimum applies it (`controlsV2/demoButtons/tableCellSizeButtons.tsx`). Typing 200 in Cell width applies 200 once, but typing 300 applies 30, then 300, as two separate changes.
-   Selected cells show the selection's gray (`rgb(198, 198, 198)`) through a style rule with `!important`, which hides their own background color. Click another cell before reading colors.
-   Selecting cells gives the table an `id` (`table_0`), which changes the editor's HTML but takes no undo snapshot, so rooster's undo check doesn't count it as a change: after a scenario that ends by selecting cells, one Ctrl+Z undoes the change before the selection.
-   Selecting alone doesn't take an undo snapshot, so after Ctrl+Z the selection comes back as the last snapshot had it, not as it was right before the last change. rooster's undo check compares the Content Model without the selection after a step. The editor may also write a table's attributes in another order after an undo, so rooster compares the HTML as a DOM.
-   One step can make several changes that the editor undoes one at a time, so rooster splits a step where it knows the editor's undo does, and the undo check undoes the last part. Each key of a `key` step is a part, such as each Enter, but in the editor a run of the same Backspace or Delete is one part, and so are characters, which split like typed text. Text typed in the editor splits before a space that follows other text and on both sides of a new line, so after typing "Hello world", one Ctrl+Z leaves "Hello". Text typed anywhere else, such as in Cell width, splits into keystrokes. After an undo or redo key, rooster can't tell what one more Ctrl+Z undoes, so the undo check is blocked. rooster follows the undo step an auto-format adds, such as a list from typing "1. ", but typing, or a run of the same Backspace or Delete, that carries on from one step into the next may have none, so an undo check right after it can fail on a correct build. Every scenario here ends with a click or a key.
-   A shade leaves text with its own color alone: `setTableCellShade` sets the cell's background and its own text color but doesn't pass `applyToSegments`, unlike table styles, whose adaptive text color #3247 fixed. The demo gives typed text its own black (`defaultFormat` in `controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`), so after Set table shade color → Black, typed text stays black on black and can't be seen (seen with rooster on `b560b8e`; `css` with `effective` reads `rgb(0, 0, 0)` on `rgb(0, 0, 0)`). A host without a default text color may differ. Needs maintainer confirmation.
-   Right to left (Paragraph tab) doesn't change a cell's own direction, so Align table cell keeps treating the cell as left to right. A cell gets its own direction from pasted HTML: `tableProcessor` copies the `td`'s block format, `direction` included, into the cell's format (`dom/domToModel/processors/tableProcessor.ts`). That's why `rtl-cell-align-left` pastes.
-   A cell's `textAlign` of `start` or `end` is written as `left` or `right` by the cell's own direction: `handleTable` applies the block formats to each cell, and `textAlignFormatHandler` maps `start` to `left` in a left-to-right cell and to `right` in a right-to-left one (`dom/formatHandlers/block/textAlignFormatHandler.ts`). Check it with `css` `textAlign`, which reads the computed value.
-   In the editor, a string with no spaces breaks across lines inside a Fixed Column Width column: Edge gives the editor, a `contenteditable` element, `overflow-wrap: break-word`, which its cells inherit (the demo's styles don't set it), and the fixed layout holds the column to its width. In the automatic layout, without AutoFit or after AutoFit Contents, that style doesn't keep a column narrower than such a string, so the string widens its column, past the editor's width if it's long enough. Seen on `58427d0`: 50 characters widened a 120px column to about 340px without AutoFit, and 240 characters after AutoFit Contents made the table wider than the editor.
-   After AutoFit Window, the cells' widths are percentages. A column inserted next to them copies its neighbor's percentage, so the columns add up to more than 100%, and Edge scales them down to fit the table (seen with a one-off script on `58427d0`: 20%, 20%, 40%, and 40% showed as 16.7%, 16.7%, 33.3%, and 33.3%). AutoFit Window again brings them back to 100%.
-   After an `editTable` change, such as Distribute columns or an AutoFit, the cells' paragraphs no longer carry the demo's default text color (`color: rgb(0, 0, 0)`), and typing in a cell puts it back, so `play` reports that typing as "content changed: Format" though the text looks the same (seen with rooster on `58427d0`).
-   rooster can't load `?preset=` URLs or right-click yet: `play` always opens the demo without a query, and a step clicks with the left button. Make tables from the ribbon or a paste instead.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which a scenario that pastes overwrites.
