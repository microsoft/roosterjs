# Dark mode

A user clicks **Dark Mode** to switch the editor between light and dark. In dark mode the editor turns dark gray with white text, and every color the content sets on its text, backgrounds, and table cell borders shows a dark version, such as text colors, highlights, and table shading. The content keeps its light-mode colors: what a user types, formats, pastes, or undoes in dark mode is stored as it would be in light mode, so switching back shows the colors as they were. The switch isn't an edit, so it takes no undo step. A host turns dark mode on with the `inDarkMode` option or `setDarkModeState`, and picks the dark colors with `getDarkColor`.

Status: 🟢 completed. 10 scenarios pass with rooster on `3dafc3a` (2026-12-17), whose product code is `master` at `11d5a33`, and checks on two of them fail on the commit before a change and pass on it: #3216, which made table borders follow dark mode behind an experimental flag that #3454 later made the default, and #3478, which added a configurable text selection color, shown in its dark version in dark mode (see [Driving it with rooster](#driving-it-with-rooster)). Three things need maintainer confirmation: links keep the browser's blue in dark mode, a color picked in dark mode is stored as the swatch's light color, and pasting in dark mode; no test covers the last two (see Needs maintainer confirmation). Still unchecked: the watermark, images, entities, copy, export, and the popout window in dark mode; the demo starting in dark mode when the OS prefers dark; redo across a switch; the table-edit handles; a host without `getDarkColor`; and browsers and operating systems other than Edge on Windows. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **Dark Mode** (demo): a moon button at the right end of the row of tabs, with Undo, Redo, Zoom, Export, and Open in a separate window (`controlsV2/demoButtons/darkModeButton.ts`, `controlsV2/mainPane/MainPane.tsx`). It shows as checked while the editor is in dark mode (`isDarkMode` from `api/format/getFormatState.ts`). A click focuses the editor and flips the demo's own dark mode state, which also switches the page's Fluent UI theme (`controlsV2/theme/themes.ts`); the `Rooster` component passes the state to `setDarkModeState` (`react/rooster/component/Rooster.tsx`).
-   **The switch**: `setDarkModeState` (`core/editor/Editor.ts`) does nothing when the mode doesn't change. Otherwise it rewrites the colors in the content with `transformColor` (`dom/domUtils/style/transformColor.ts`): the text and background color of every element, and the border colors of table cells. Then it fires `contentChanged` with `SwitchToDarkMode` or `SwitchToLightMode` and `skipUndo`, and the lifecycle plugin recolors the editor itself: black text on white, or their dark versions (`core/corePlugin/lifecycle/LifecyclePlugin.ts`), unless the host sets `doNotAdjustEditorColor`.
-   **Colors in dark mode**: the editor writes each color as `var(--darkColor_<key>, <light color>)` and sets `--darkColor_<key>` to the dark value on its own element (`dom/formatHandlers/utils/color.ts`, `setColor` and `adaptColor`; `core/editor/core/DarkColorHandlerImpl.ts`). A background's key includes the text color in front of it (`defaultGenerateColorKey`, #3279), so a host's `getDarkColor` can keep the two apart. Reading the DOM back takes the light color out of the `var()` (`getColor` and `getLightModeColor`), so the Content Model holds light-mode colors. The dark values come from the host's `getDarkColor`: the demo passes the one in `packages/roosterjs-color-utils/lib/utils/getDarkColor.ts`, which flips a color's lightness so that white becomes `#333333` and black becomes white. A host's `knownColors` keeps the pairs it has seen; the demo shares one record across every editor it creates.
-   **Formatting in dark mode**: Text color and Background color (Text tab), and Set table shade color and Table Border Color (Table tab), pass the light color of the swatch you pick (`react/ribbon/buttons/textColorButton.ts` and `backgroundColorButton.ts`; `controlsV2/demoButtons/setTableCellShadeButton.ts` and `tableBorderColorButton.ts`), so the model gets the same colors in either mode; no test asserts that (see Needs maintainer confirmation). Text typed in dark mode gets the demo's default black (`defaultFormat` in `controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`).
-   **Undo across a switch**: each undo snapshot records the mode (`core/coreApi/addUndoSnapshot/addUndoSnapshot.ts`), and restoring one in the other mode transforms it (`core/coreApi/restoreUndoSnapshot/restoreSnapshotColors.ts`). The switch takes no snapshot, so Ctrl+Z after it undoes the edit before it, and dark mode stays on.
-   **Paste and copy**: paste reads the clipboard without dark mode (`core/command/createModelFromHtml/createDomToModelContextForSanitizing.ts`), so pasted colors are light-mode colors in either mode. Copy and cut render the model without dark mode, so the clipboard gets light colors (`core/command/cutCopy/getContentForCopy.ts`).
-   **Selection colors**: selected text gets the dark version of the host's `textSelectionColor` and keeps its own color (`core/corePlugin/selection/SelectionPlugin.ts`, `core/coreApi/setDOMSelection/getTextSelectionStyle.ts`, #3478); the demo passes `rgba(128, 128, 128, 0.3)`. Selected table cells and an image's selection border get the dark version of the host's colors, or without them, the same defaults in both modes, as #2647 chose: gray `#C6C6C6` for cells and `#DB626C` for the image border (`SelectionPlugin.ts`, `core/coreApi/setDOMSelection/setTableCellsStyle.ts` and `setDOMSelection.ts`).
-   **Elsewhere**: the watermark's placeholder text gets a dark color (`plugins/watermark/WatermarkPlugin.ts`, #2702); an entity inserted in dark mode is transformed too (`core/corePlugin/entity/EntityPlugin.ts`); the table-edit inserter picks its colors by mode (`plugins/tableEdit/editors/features/TableInserter.ts`). Export as HTML renders the model, so it has light colors, and Export as HTML (fast version) transforms a copy back to light (`core/command/exportContent/exportContent.ts`); that's the export area.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type. Color text with **Text color** and **Background color** on the Text tab, or insert a table and shade a cell with **Set table shade color** on the Table tab.
3. Click **Dark Mode**, the moon among the buttons at the right end of the row of tabs, between Zoom and Export. It shows only an icon; its accessible name is "Dark Mode". The whole page turns dark, the editor turns dark gray with white text, and each color shows its dark version.
4. Keep typing and formatting. The color pickers show the same light swatches as in light mode.
5. Click **Dark Mode** again to switch back.
6. Ctrl+Z after a switch undoes the last edit, not the switch.
7. If the OS prefers dark, the demo starts in dark mode, and it follows the OS when that changes (`window.matchMedia('(prefers-color-scheme: dark)')` in `MainPane.tsx`).

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives dark mode with scenarios, as the [tables map](tables.md#driving-it-with-rooster) does: JSON files of steps a user takes, played with `play`. A step clicks **Dark Mode** by its label, `{ "click": { "label": "Dark Mode" } }`, as it does the ribbon's buttons, and a color swatch by its title, such as `{ "click": { "title": "Red" } }`. Every step acts like a user, through the ribbon, the keyboard, and the mouse, never through editor APIs. rooster's headless browser prefers light, so the demo starts in light mode.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/dark-mode/colors-to-dark.json --checks tools/rooster/scenarios/dark-mode/_checks/colors-to-dark.json
yarn rooster click --label "Dark Mode"
yarn rooster screenshot --selector table --scale 2
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/dark-mode/`](../../../../tools/rooster/scenarios/dark-mode/)):

-   `switch-to-dark`: types a word, switches to dark mode, and types more.
-   `colors-to-dark`: makes a 2x2 table with a yellow cell and a link, and a line with red text and a yellow highlight, then switches to dark mode and types in B2.
-   `colors-to-dark-and-back`: the same, then switches back to light mode before typing in B2.
-   `format-in-dark-mode`: switches first, then types, makes text red, and highlights a word yellow.
-   `shade-cell-in-dark-mode`: switches first, then inserts a table and shades a cell yellow.
-   `table-borders-to-dark`: gives the first row of a table thick black borders, switches, then types in B2.
-   `undo-across-switch`: makes a word red, switches, presses Ctrl+Z, then types.
-   `paste-in-dark-mode`: pastes `_colors.html`, a hand-written white-on-black line, standing in for a copy from a dark-themed app, and a line with blue text and a yellow highlight; then switches and pastes it again.
-   `select-text-in-dark-mode`: types, switches, types more, and selects the line with Shift+Home.
-   `select-cells-in-dark-mode`: switches, types in a cell, and drags across the first row of a table.

They aren't in the default `diff`, for the same reason as tables' scenarios: they click their build's ribbon. For any change to dark mode or colors, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/dark-mode
```

Useful checks for dark mode (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `css` reads computed colors, which show the dark versions: `color`, `backgroundColor`, and a `td`'s `borderTopColor` and the other sides. With no selector, `text`, or `textContains`, it reads the editor itself, which turns `rgb(51, 51, 51)` with white text. Add `"effective": true`, or `"piece"`, for what a piece of text shows.
-   `model` reads the stored colors, which stay light. A `model` check's `matches` compares exact values, and a list there is compared as an array, not as alternatives. The model keeps a color spelled the way the DOM has it: a swatch picked in light mode reads `rgb(200, 38, 19)`, since the browser rewrites a plain style color, but one picked in dark mode reads `#c82613`, as the editor wrote it inside `var()`, and a paste's default black reads `rgb(0,0,0)` when pasted in dark mode but `rgb(0, 0, 0)` when pasted in light mode. Read the `content-model.json` a run saves before writing one.
-   `dom` with `[style*="--darkColor"]` and `"count": 0`, after switching back to light: no `var()` colors left.
-   `css` with `"pseudo": "::selection"` for the text selection highlight.
-   `undo` and `noPageErrors`.

The switch changes the editor's HTML but takes no undo step, so rooster counts it as the scenario's last change, and one Ctrl+Z after it undoes the edit before it instead. A scenario that ends with a switch breaks the undo house rule on a correct build, so every scenario here ends with an edit after its last switch: typing, a paste, or a ribbon change. Selecting doesn't count, as in tables, so `select-text-in-dark-mode` and `select-cells-in-dark-mode` select last.

Changes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `2cb9066` (what `git rev-parse <commit>:tools/rooster` gives once these files are committed). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/dark-mode/_checks/), with the same name as the scenario and the `expectedBaseFailures` the change names; each failed on the commit before the change, for that reason, and passed on the change:

-   #3216 (`d11e7cf` → `28b2dd4`): in `table-borders-to-dark`, the base keeps the first row's black borders black in dark mode, on the dark gray, and the change turns them white. #3216 added this behind the `TransformTableBorderColors` experimental flag, which the demo turned on, and #3454 made it the default. The scenario sets a thick black pen first, so those borders are the same on both builds before the switch; before #3216, new tables had gray borders. It selects only the first row: with the whole table selected, a click inside it and typing break the undo house rule, in light mode too, which is a tables matter, not a dark mode one. Both builds predate the DevTools hook, so its checks are DOM checks.

    ```
    yarn rooster verify --sample tools/rooster/scenarios/dark-mode/table-borders-to-dark.json --checks tools/rooster/scenarios/dark-mode/_checks/table-borders-to-dark.json --base d11e7cf --candidate 28b2dd4
    ```

-   #3478 (`f831c96` → `38976d7`): in `select-text-in-dark-mode`, the base sets no selection style, so the browser's blue shows, and the change gives selected text the dark version of the demo's gray. #3478 added a configurable text selection color rather than fixing a bug, but it's the change this check has to see.

Every scenario also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change.

Fixes that couldn't be calibrated:

-   #2496 (the demo's Dark Mode button threw instead of switching): rooster can't build its March 2024 commits. Their demo build stops on generated files that `yarn rooster build` doesn't make, such as "Cannot find module '../compatibleEnum/PluginEventType'".
-   #2335 (switching in the Content Model editors): the demo of January 2024 opened those editors only at `?cm=1` and `?cm=2`, and `play` always opens the demo without a query. Its commits are also older than #2496's.
-   #3101 (`getFormatState` read the editor's own color as shown, so in dark mode it reported the dark one): no scenario here reaches it. The editor's own color fills in only for text without a font, a size, or a text color, and the demo's default format gives every typed, pasted, and cleared word all three. The first five lines of the All Text Formats preset have none of the three, and [format painter](format-painter.md) catches #3101 by painting from one of them in dark mode (`paint-from-text-without-format-in-dark-mode`). From the code, typed text lacks one too once Editor Options' Default Format sets its font, size, or text color to Not Set.
-   #3401 (paste ignored the experimental table border flag): with the library's Excel copy, the change rewrites how pasted borders are written but not how they look in dark mode.

On `3dafc3a`, with the same browser and harness tree, all 10 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`), whose basis is the map, except the checks on the colors picked in `format-in-dark-mode` and `shade-cell-in-dark-mode`, and `paste-in-dark-mode`'s color checks, which are assumptions (see Needs maintainer confirmation); the expected results below say which. `_checks/colors-to-dark-link-color.json` adds an assumption and fails on purpose (see Gotchas). `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/dark-mode`, found no differences, and the house rules held on every scenario.

What rooster can't drive yet, or no scenario here does yet, by hand in the demo:

-   OS dark mode: set the OS to dark, or in the browser's DevTools, Rendering, set "Emulate CSS media feature prefers-color-scheme" to dark. The demo switches to dark mode, and its CSS gives links `#ba7cff` (`controlsV2/mainPane/MainPane.scss`).
-   The watermark: in an empty editor, "Type content here ..." should turn a darker gray in dark mode. The placeholder is a `::before` on the editor's own element, which a `css` check with `"page": true`, `"selector": "#RoosterJsContentDiv"`, and `"pseudo": "::before"` reads: in light mode on `265593d`, its `color` is `rgb(170, 170, 170)`. No scenario here checks it in dark mode yet.
-   Export and Open in a separate window open new windows.

A dark mode bug's PR gives its starting content as a scenario in `tools/rooster/scenarios/dark-mode/`, with its checks in `_checks/`, as [the tables map says](tables.md#driving-it-with-rooster) for a table bug, and its "Try it yourself" writes the steps out as what a person clicks and types, such as: Table, a click in the editor, Insert table, 2 x 2, then **Dark Mode**, the moon among the buttons at the right end of the row of tabs.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-dom/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `transformColor`. None of the tests cited here are Chrome-only.

-   Switching to dark mode rewrites each color as a `var()` with its light color as the fallback, and puts the dark value on the editor; switching back puts back plain light colors. `domUtils/style/transformColorTest.ts` "transform to dark mode" and "transform to light mode", "has style colors". ✅ on `3dafc3a` (`colors-to-dark`, `colors-to-dark-and-back`).
-   The switch transforms table cells' border colors too, but not borders on other elements. `transformColorTest.ts` "has border colors on td with tableBorders true" and "has border colors on div (should not transform)"; `packages/roosterjs-content-model-core/test/editor/EditorTest.ts` "dark mode", which switches with `tableBorders` (#3216 added it behind a flag; #3454 made it the default). ✅ on `3dafc3a` for cells.
-   The editor itself turns dark gray with white text. `packages/roosterjs-content-model-core/test/corePlugin/lifecycle/LifecyclePluginTest.ts` "Handle ContentChangedEvent, change color" (it sets black text on white with the dark mode flag); `formatHandlers/utils/colorTest.ts` "setColor with darkColorHandler", "no existing color, set valid color" (`setColor` writes them as `var()` colors in dark mode). ✅ on `3dafc3a`: `rgb(51, 51, 51)` and white.
-   The dark values are `getDarkColor`'s: black text turns white, white turns `#333333`, the Text color picker's Red (`#c82613`) turns `#ff6847`, its Blue (`#0c64c0`) turns `#6da0ff`, and the yellow highlight (`#ffff00`) turns `#383e00`. `packages/roosterjs-color-utils/test/utils/getDarkColorTest.ts` "textColors" and "backgroundColors". ✅ on `3dafc3a`.
-   In dark mode, the Content Model keeps light colors: reading a `var()` color back gives its light color. `formatHandlers/utils/colorTest.ts` "getColor with darkColorHandler", "has style color, var value"; `formatHandlers/common/borderColorFormatHandlerTest.ts` "Parse border with CSS variable in dark mode". ✅ on `3dafc3a`, for text, highlights, shades, and borders made in light mode, and for text typed and a table inserted in dark mode.
-   In dark mode, the editor writes a color it's given as a `var()` color, with that color as the fallback. `formatHandlers/segment/textColorFormatHandlerTest.ts` and `formatHandlers/common/backgroundColorFormatHandlerTest.ts` "Simple color in dark mode"; `borderColorFormatHandlerTest.ts` "Apply border with dark mode color handler in dark mode". ✅ on `3dafc3a` for text typed in dark mode and a new table's borders (`format-in-dark-mode`, `shade-cell-in-dark-mode`). Which color a picker gives it in dark mode is under Needs maintainer confirmation.
-   The switch takes no undo step, and an undo snapshot from the other mode is transformed when it's restored. `EditorTest.ts` "dark mode" (`skipUndo`); `packages/roosterjs-content-model-core/test/corePlugin/undo/UndoPluginTest.ts` "onContentChanged event, skip undo"; `packages/roosterjs-content-model-core/test/coreApi/restoreUndoSnapshot/restoreSnapshotColorsTest.ts` "No known colors, from light mode to dark mode". ✅ on `3dafc3a` (`undo-across-switch`).
-   Selected text in dark mode gets the dark version of the host's selection color and keeps its own color. `packages/roosterjs-content-model-core/test/corePlugin/selection/SelectionPluginTest.ts` "styles native range selections in dark mode" (#3478). ✅ on `3dafc3a`: `rgba(139, 139, 139, 0.3)` behind white text.
-   Without a host color, selected table cells keep the default gray in dark mode, as #2647 chose. `SelectionPluginTest.ts` "init and dispose", and "styles native range selections in dark mode", which expects a selected cell to read `rgb(198, 198, 198)` in dark mode (#3478). ✅ on `3dafc3a`: `rgb(198, 198, 198)` (see Gotchas).
-   Copy in dark mode renders the model without dark mode. `packages/roosterjs-content-model-core/test/corePlugin/copyPaste/CopyPastePluginTest.ts` "Selection not Collapsed and entity selection in Dark mode". Not checked with rooster yet.
-   The watermark gets a dark color in dark mode. `packages/roosterjs-content-model-plugins/test/watermark/WatermarkPluginTest.ts` "WatermarkPlugin dark mode". Not checked with rooster yet.
-   One Ctrl+Z undoes each scenario's last edit. That's the map's house rule; no test asserts it for dark mode. It held in every scenario.

Needs maintainer confirmation:

-   Whether a color picked in dark mode should be stored as the swatch's light color, so formatting in dark mode gives the same colors as in light mode. Text color, Background color, Set table shade color, and Table Border Color give the editor the swatch's `lightModeColor` (see Sub-features), but no test asserts that. Seen with rooster on `3dafc3a`: Red picked in dark mode is stored as `#c82613` and shows `rgb(255, 104, 71)`, and a yellow shade is stored as `#ffff00` and shows `rgb(56, 62, 0)` (`format-in-dark-mode`, `shade-cell-in-dark-mode`). Their checks on the picked colors are assumptions until this is confirmed.
-   Whether pasting in dark mode should take the clipboard's colors as light-mode colors, so a dark-themed copy shows flipped. No test asserts how paste treats colors in dark mode; a maintainer called it by design on [#2870](https://github.com/microsoft/roosterjs/issues/2870#issuecomment-2473781496). Seen with rooster on `3dafc3a` (`paste-in-dark-mode`): a white-on-black line shows dark gray on white, in a copy pasted in either mode, and both copies keep the clipboard's colors in the Content Model. The scenario's color checks are assumptions until this is confirmed.
-   Whether a link without its own color should get a dark-mode color (see Gotchas).
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The demo starts in dark mode when the OS prefers dark, and it switches whenever the OS does, so a person with a dark OS sees the editor start dark. rooster's headless browser prefers light, and rooster can't change that yet.
-   **Dark Mode** shows only a moon, so click it by its label. It's not on the ribbon under the tabs; it's among the buttons at the right end of the row of tabs.
-   The switch takes no undo step. Ctrl+Z right after it undoes the edit before it, and the editor stays dark. rooster's undo check counts the switch as a change, since it changes the HTML, so end a scenario with an edit after its last switch (see [Driving it with rooster](#driving-it-with-rooster)).
-   Compare colors by what they show (`css`) or by the model, not by the HTML: the same color gets different `var()` keys depending on how it got there, such as `--darkColor_rgb_0__0__0_` or `--darkColor__000000` for black, and a background's key includes the text color in front of it.
-   In dark mode, the model's colors are spelled the way the editor wrote them, so a `model` check can need a different string in each mode for the same color (see [Driving it with rooster](#driving-it-with-rooster)).
-   The dark colors are the host's. The demo passes `roosterjs-color-utils`'s `getDarkColor`; a host that passes none gets the editor's fallback, which returns each color unchanged (`getDarkColorFallback` in `core/editor/core/createEditorCore.ts`), so its dark mode keeps the light colors.
-   A link without its own color keeps the browser's default blue, `rgb(0, 0, 238)`, on the dark gray: the switch only changes colors an element sets itself (`transformColorTest.ts` "no color"). The demo marks its main area `dark` when **Dark Mode** is on (`controlsV2/mainPane/MainPane.tsx`), but it gives links `#ba7cff` only while the OS prefers dark (`@media (prefers-color-scheme: dark)` in `controlsV2/mainPane/MainPane.scss`). Seen with rooster on `3dafc3a`: `_checks/colors-to-dark-link-color.json` fails on purpose, with an assumption that a link shows the demo's dark link color or the dark version of the browser's blue. Needs maintainer confirmation.
-   Selected table cells keep the light gray in dark mode, `rgb(198, 198, 198)`, behind their white text, which is hard to read. That's by design since #2647, and #3478's dark mode test asserts it (`SelectionPluginTest.ts` "styles native range selections in dark mode"). A host that wants a dark gray passes `tableCellSelectionBackgroundColor`, which gets a dark version (`SelectionPluginTest.ts` "init with different options").
-   Pasted colors are always light-mode colors, so content copied from a dark-themed app, such as white text on black, shows flipped in dark mode, dark on white. A maintainer called that by design on #2870, but no test asserts it, so the map asks for confirmation (see Needs maintainer confirmation).
-   As in tables, selected cells' gray hides their own background; click another cell before reading colors. Selecting cells doesn't count as a change for rooster's undo check, so a scenario can select after its last edit.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which `paste-in-dark-mode` overwrites.
-   The scenarios ran on Windows, and macOS isn't checked. On a Mac, Playwright sends Edge some keys with a Mac editing command (`macEditingCommands` in playwright-core 1.65.1): End is sent as `scrollToEndOfDocument`, a scroll that doesn't move the caret (`undo-across-switch`); Shift+Home as `moveToBeginningOfDocumentAndModifySelection`, which selects to the start of the whole document, not the line (`select-text-in-dark-mode`, `undo-across-switch`); and Shift+Control+ArrowLeft as `moveToLeftEndOfLineAndModifySelection`, which selects to the start of the line, not a word (`format-in-dark-mode`). Control+End has no Mac command, so Playwright sends it without one (`paste-in-dark-mode`).
