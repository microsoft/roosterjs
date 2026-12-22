# Font and color

A user selects text and changes its font, its size, its color, or its highlight from the ribbon's **Text** tab: Font, Font size, Increase font size, Decrease font size, Text color, and Background color, the highlight. Ctrl+Shift+Period and Ctrl+Shift+Comma grow and shrink the font too. Each one formats the selection through the Content Model, and one Ctrl+Z undoes it. Bold, italic, and the other styles are the `text-style` area, and Clear format is `clear-format`. Picking a font or a color with nothing selected and then typing is the `pending-format` area; this page doesn't cover it.

Status: 🟢 completed. 10 scenarios pass with rooster on `3dafc3a` (2026-12-17), which is `master` at `11d5a33` with #3602's harness, and a check on one of them caught a fixed bug on the commit before its fix, #3257 (see [Driving it with rooster](#driving-it-with-rooster)). One of them shows a behavior that needs maintainer confirmation: text typed right after one click into a row that Insert below just added doesn't get the row's font. Still unchecked: Decrease font size from the ribbon and Ctrl+Shift+Period (only Increase font size and Ctrl+Shift+Comma are), sizes below 8 and above 72, live preview, fonts for other scripts, colors other than Red, Blue, and Yellow, inline code, dark mode, entities, the ribbon's selected font and size, Linux and macOS, including Cmd on a Mac, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

Every entry point below is on the ribbon's **Text** tab (`controlsV2/tabs/ribbonButtons.ts`; the buttons are in `react/ribbon/buttons/`):

-   **Font**: a menu of font names, grouped by script with dividers (`fontButton.ts`). Picking one calls `setFontName` with that font's family list, such as `'Courier New',monospace` (`api/segment/setFontName.ts`). Text in inline code gets the font too.
-   **Font size**: 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, and 72 (`fontSizeButton.ts`), through `setFontSize` with the size in points (`api/segment/setFontSize.ts`). When the paragraph holds a font size of its own, `setFontSize` moves it onto each piece of text first, so the paragraph's size can't keep the line tall (#2059).
-   **Increase font size** and **Decrease font size**, and Ctrl+Shift+Period and Ctrl+Shift+Comma (Cmd on a Mac; `plugins/shortcut/shortcuts.ts`): `changeFontSize` (`api/segment/changeFontSize.ts`) moves each piece of text to the next size in that list, by 1pt below 8 and by 10pt above 72.
-   **Text color** and **Background color**: a grid of 30 text colors and 18 highlight colors, each a square with its name as its `title`, such as Red or Yellow (`react/colorPicker/utils/textColors.ts` and `backgroundColors.ts`), through `setTextColor` and `setBackgroundColor` (`api/segment/`). The ribbon passes each color's light-mode value; how colors change in dark mode is the `dark-mode` area.
-   **Live preview**: while text is selected, hovering a font, a size, or a color shows it on the selection, and leaving the item takes it away. `startLivePreview` applies the choice in shadow edit (`react/ribbon/plugin/createRibbonPlugin.ts`), so only a click keeps it.

Every button on this page goes through `formatSegmentWithContentModel` (`api/utils/formatSegmentWithContentModel.ts`), like the `text-style` area's: it formats the selected text in paragraphs, in selected table cells, and inside entities that offer their content for formatting (#3196). With just a caret inside a word, it formats the whole word; with a caret anywhere else, it sets a pending format for the next text typed.

Special cases:

-   **Lists.** Font, Font size, the font size steps, and Text color include the list item's own format, which its number is drawn with (`includingFormatHolder` is `true`), when all of the item's text is selected, so the number takes the same font, size, and color. Bold, italic, and underline don't (see the `text-style` area, and #3596).
-   **Links.** Text color also sets the link's own color, so the link doesn't stay link blue.
-   **Highlight.** Background color collapses the selection to a caret just after the last piece it highlighted, so the highlight shows instead of the selection's color.
-   **Tables.** A row or a column inserted next to a cell takes the font of that cell's first piece of text, so text typed in it matches (#3257, `packages/roosterjs-content-model-api/lib/modelApi/table/copyPreviousCellSegmentFormat.ts`), unless the click into the new row selects the cell's contents (see Needs maintainer confirmation).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor, type a line, and select some text: drag across it, double-click a word, or hold Shift and press the arrow keys.
3. Click the **Text** tab. The ribbon starts on **Main**, which has the same buttons among many others. The buttons show only an icon; hover one for its name.
4. Open **Font**, **Font size**, **Text color**, or **Background color**, and click a font, a size, or a color square. Hover a square for its color's name. Hovering a choice previews it on the selection.
5. Click **Increase font size** or **Decrease font size**, or press Ctrl+Shift+Period or Ctrl+Shift+Comma, to step through the sizes.
6. Ctrl+Z undoes each change.

To change the font in a table, insert one from the **Table** tab, type in a cell, and select the text or drag across cells. After Insert below or another insert, the new row or column is selected: click another cell before you click into it (see Gotchas).

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives fonts and colors with scenarios: JSON files of steps a user takes, played with `play`. A step clicks a ribbon button by its `aria-label` (`label`), a menu item by its text, a color by its `title`, or a table cell by its position (`cell`), presses keys, types, or drags from one cell to another. Every step acts like a user, through the ribbon, the keyboard, and the mouse, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/font-and-color/font-size-20.json --checks tools/rooster/scenarios/font-and-color/_checks/font-size-20.json
yarn rooster click --label "Text color"
yarn rooster click --title "Red"
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/font-and-color/`](../../../../tools/rooster/scenarios/font-and-color/)); each clicks the Text tab and the editor, types "Bring a warm hat", and selects "warm" with the keyboard unless it says otherwise:

-   `font-size-20`: picks Font size, 20.
-   `grow-and-shrink-font`: sets "warm" to 28 and clicks Increase font size, then sets "hat" to 28 and presses Ctrl+Shift+Comma.
-   `font-courier-new`: picks Font, Courier New.
-   `text-color-red`: picks Text color, Red.
-   `highlight-yellow`: picks Background color, Yellow.
-   `font-size-list-item`: starts a numbered list from the Paragraph tab, selects all of the item's text, then picks Font size, 20.
-   `text-color-table-cells`: inserts a 2x2 table from the Table tab, types in A1 and B1, drags across them, picks Text color, Blue, then clicks B2.
-   `font-in-new-table-row`: inserts a 2x2 table, sets "Big" in A1 to 20, inserts a row below, clicks B1 and then the new row's first cell, and types "New".
-   `font-in-new-table-row-one-click`: the same with one click straight into the new row's first cell, then "New" and Enter.
-   `text-color-on-link`: types "http://www.bing.com" and a space, which the demo turns into a link, selects the line, then picks Text color, Red.

They aren't in the default `diff`, like the table scenarios. For any change to fonts or colors, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/font-and-color
```

Useful checks for fonts and colors (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `css` with `"effective": true` and `piece`, for what one part of the text shows: `fontSize` (computed, in px: 11pt is 14.6667px and 20pt is 26.6667px), `fontFamily`, `color`, and `backgroundColor` (the nearest background painted behind the text).
-   `css` on `li` with `"pseudo": "::marker"`, for a list item's number.
-   `css` on `a`, for a link's own color.
-   `model` with `where`, such as `{ "segmentType": "Text", "isSelected": true }`, or with `path` and `matches`, to check where the selection ended up.
-   `table`, `undo`, and `noPageErrors`.

Fix proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11, and harness tree `f931429` (what `git rev-parse <commit>:tools/rooster` gives). The scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/font-and-color/_checks/), with the same name and the `expectedBaseFailures` the fix names:

```
yarn rooster verify --sample tools/rooster/scenarios/font-and-color/font-in-new-table-row.json --checks tools/rooster/scenarios/font-and-color/_checks/font-in-new-table-row.json --base ebd6b13 --candidate c4a8af9
```

-   #3257 (`ebd6b13` → `c4a8af9`): in `font-in-new-table-row`, the base types "New" in the new row at the demo's 11pt (14.6667px), and the fix types it at A1's 20pt (26.6667px). Both builds keep A1 at 20pt and keep the house rules. The check on "New" has the basis `report`, since #3257's own PR description is where it comes from. These January 2026 builds predate the DevTools hook (#3455), so this proof checks the DOM only.

On `3dafc3a`, with the same harness tree, browser, and OS, all 10 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`) and kept the house rules: no page errors, and one Ctrl+Z undid the last change. `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/font-and-color`, found no differences. One more checks file holds an assumption that fails on master on purpose, `_checks/font-in-new-table-row-one-click-keeps-font.json` (see Needs maintainer confirmation).

Each check says where its expectation comes from: `map` when a test below asserts that exact case, `report` when a bug report or a fix's own PR description expects it (each checks file's `about` says which), and `assumption` for the rest. Everything that isn't `map` is under Needs maintainer confirmation, even a `report` from a fix's own PR description, which the [map index](README.md#proof-and-skip-rules) would accept as an expected result.

What the RoosterJS team expects, as asserted by existing tests. Each test asserts the case as written here, in a plain paragraph unless it says otherwise; the same buttons in list items and table cells are under Needs maintainer confirmation. Test files are in `packages/roosterjs-content-model-api/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `publicApi/segment`. None of the tests cited here are Chrome-only.

-   Font size, Font, Text color, and Background color on selected text change it, and text outside the selection keeps its own. `publicApi/segment/setFontSizeTest.ts`, `setFontNameTest.ts`, `setTextColorTest.ts`, and `setBackgroundColorTest.ts`, "With selection" and "With separate selection". ✅ on `3dafc3a`: 20pt, Courier New, Red (`rgb(200, 38, 19)`), and Yellow (`rgb(255, 255, 0)`).
-   Increase font size and Decrease font size move to the next size in the list: 28pt grows to 36pt and shrinks to 26pt. `publicApi/segment/changeFontSizeTest.ts` "increase pt 3" and "decrease pt 4", and the other "increase pt" and "decrease pt" tests for the ends of the list. Like every button on this page, they get only the selected text: `publicApi/utils/formatSegmentWithContentModelTest.ts` "doc with selection, some segments are in expected state". ✅ on `3dafc3a`, growing from the ribbon and shrinking with Ctrl+Shift+Comma.
-   Ctrl+Shift+Period and Ctrl+Shift+Comma increase and decrease the font size, with Cmd instead of Ctrl on a Mac. `packages/roosterjs-content-model-plugins/test/shortcut/ShortcutPluginTest.ts` "increase font" and "decrease font", under Windows and Mac. ✅ on `3dafc3a` for Ctrl+Shift+Comma on Windows.
-   Background color collapses the selection to a caret right after the highlighted text. `setBackgroundColorTest.ts` "With selection". ✅ on `3dafc3a`: no text stays selected, and the caret sits right after "warm" (`model` checks).
-   Text color on a link sets the link's own color too, and it stays one link. `setTextColorTest.ts` "Set color with link". ✅ on `3dafc3a`.
-   Insert below adds the row below the selected cell's row and selects it. `modelApi/table/insertTableRowTest.ts` "table with single selection". ✅ on `3dafc3a` (`row-inserted`).
-   `copyPreviousCellSegmentFormat`, which Insert below and the other inserts call for each new cell, gives a new cell a paragraph with the font of the first text in the cell it's copied from. `modelApi/table/copyPreviousCellSegmentFormatTest.ts` "should copy format when first segment is Text" (#3257). No test inserts a row or a column next to a cell with text; rooster checks it only through the text typed in the new row (`font-in-new-table-row`), under Needs maintainer confirmation.

One Ctrl+Z undoes each change. That's the map's house rule, not a test's, and it held in every scenario.

Needs maintainer confirmation:

-   **Text typed right after one click into a row that Insert below just added doesn't get the row's font.** Insert below selects the new row. Since #3422, which made a selected range of cells draggable, a click inside a cell selection selects the clicked cell's contents (`setTableDragSelection` in `core/corePlugin/selection/SelectionPlugin.ts`), and a click without a drag leaves them selected. So in `font-in-new-table-row-one-click`, "New" replaces the cell's paragraph, which carries the 20pt font #3257 copied, and comes out at the demo's 11pt. The same steps give 20pt on `13b4728`, the commit before #3422, and 11pt on `d1ad2e8`, #3422's commit. `_checks/font-in-new-table-row-one-click-keeps-font.json` assumes the typed text gets the row's font, and fails on master on purpose. The click is the tables area's behavior; it's here because it decides whether the copied font reaches what you type.
-   **Text typed in a row inserted below a cell gets that cell's font** (`font-in-new-table-row`, which proves #3257 above). #3257's own PR description says so ("copy the font styles of the table cells"), and `copyPreviousCellSegmentFormatTest.ts` asserts what the helper puts in a new cell, but no test inserts a row next to text or types in one. That A1 keeps its 20pt is an assumption that guards the setup.
-   **With all of a list item's text selected, Font size changes the text and its number** (`font-size-list-item`). No test drives `setFontSize` on a list item. It asks for the item's own format, which the number is drawn with, and `packages/roosterjs-content-model-dom/test/modelApi/selection/iterateSelectionsTest.ts` "Selection includes format holder from a list item" and "Selection does not include format holder from a list item since not all segments are selected" say when that joins the selection.
-   **Text color on selected table cells colors the text in each of them** (`text-color-table-cells`). No test drives a text format on a cell selection. `iterateSelectionsTest.ts` "Group with table selection" asserts that a selected cell's paragraphs are part of the selection, which `formatSegmentWithContentModel` formats.
-   Expected results in Safari, Firefox, Android, and iOS, and with Cmd on a Mac.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The ribbon starts on **Main**, which has the same buttons as the Text tab under the same labels. Scenarios click **Text** first.
-   The ribbon gives its buttons no `title`, and these buttons show only an icon, but each has its name as an `aria-label`, so steps click them with `label`. The menus list fonts and sizes as text, and the color grids give each square its color's name as its `title`, so steps click those with `text` and `title`. "Font" and "Font size" are different labels; `label` matches the whole label.
-   Hovering a menu item previews it on the selection, and rooster's mouse passes over each item it clicks. So the editor reports two content changes for one pick of a font, a size, or a color, the preview and the pick ("content changed: Format, Format" in the step's report), where Change capitalization's menu, which has no preview, reports one. Only the click keeps a change, and one Ctrl+Z undoes it.
-   `css` reports font sizes in px, as computed: 11pt is 14.6667px, 20pt 26.6667px, 26pt 34.6667px, 28pt 37.3333px, and 36pt 48px. The demo's default format is Calibri, 11pt, and black (`controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`), so typed text starts there.
-   The color names are the grid's, not CSS's: Text color's Red is `#c82613` and Blue is `#0c64c0`, and Background color's Yellow is `#ffff00` (`react/colorPicker/utils/`).
-   Background color collapses the selection, so a scenario that applies another format after it has to select the text again.
-   Insert below, and the other inserts, select the new row or column. A click inside that selection selects the clicked cell's contents instead of placing a caret, so typing replaces the cell's paragraph and its font (see Needs maintainer confirmation). `font-in-new-table-row` clicks B1 first to clear the selection. After typing two or more characters over a selection, one Ctrl+Z leaves the selection deleted (see [typing](typing.md#gotchas)), so `font-in-new-table-row-one-click` ends with Enter.
-   Typing a web address and then a space turns it into a link, because the demo turns on AutoFormat's `autoLink` (`controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`). That's how `text-color-on-link` makes its link.
-   The steps have only run on Windows 11. They select with ArrowLeft and Shift+ArrowLeft from the end of a line, or from the end of a selection after ArrowRight, which move the same way everywhere, not Ctrl+ArrowRight, which stops at the start of the next word on Windows but at the end of the current one on Linux. They press shortcuts as `ControlOrMeta`, Playwright's name for Ctrl, or Cmd on a Mac. macOS isn't checked. There, Playwright replays Home and End as the Mac commands `scrollToBeginningOfDocument:` and `scrollToEndOfDocument:`, which don't move the caret, so no step uses them.
-   rooster drives Edge on the machine it runs on, so on Windows it can't check Cmd shortcuts the way a Mac sees them.
