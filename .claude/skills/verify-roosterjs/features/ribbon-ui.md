# Ribbon UI

A user drives most of the demo through its ribbon: a row of tabs, Main, Text, Paragraph, Insert, Table, and Image, with Undo, Redo, Zoom, Dark Mode, Export, and Open in a separate window at the right end of the same row, and below it the buttons of the tab that's open. A button shows pressed when the selection has its format, such as Bold in bold text, and grays out when it can't apply, such as Remove link outside a link. Some buttons open a menu, such as Font, Font size, and Heading. Font and Font size check the current choice (Heading doesn't; see Needs maintainer confirmation), and with text selected, they preview a font or a size while the mouse rests on it. Text color and Background color open a color picker, which previews a color the same way, and some buttons open a dialog, such as Insert link. This page maps the ribbon as UI: those states, menus, pickers, and dialogs, the overflow under More commands, and the keyboard. What each button does to the content belongs to its own area, such as [text-style](text-style.md), [font-and-color](font-and-color.md), [block-styles](block-styles.md), [paragraph-layout](paragraph-layout.md), [lists](lists.md), [links](links.md), [tables](tables.md), [images](images.md), and [undo-redo](undo-redo.md).

Status: 🟢 completed. 13 scenarios pass with rooster on `265593d` (2026-12-18), and checks on them caught two past bugs on the commits before their fixes: #2944 and #3387 (see [Driving it with rooster](#driving-it-with-rooster)). Four findings need maintainer confirmation: the Heading menu never checks the current heading; Undo and Redo in the row of tabs are never grayed out; Cancel or Escape in Set list start number's Start numbering value dialog throws a page error and leaves the focus on the page; and a pressed button, such as Bold, says it's pressed only with a class that a screen reader doesn't read. Still unchecked: Font size's check mark, live preview of a size or a color, Background color, the Table Title, Image Size, and Start numbering value dialogs' OK, a click on a dialog's overlay, Change capitalization and Format painter's own states, the buttons under More commands, the ribbon in a right-to-left page (Editor Options, Show controls from right to left), a host's localized strings, Tab from the page into the ribbon, what a screen reader says, dark mode, touch, Linux and macOS, including Cmd on a Mac, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

The demo renders three ribbons, each a `Ribbon` (`react/ribbon/component/Ribbon.tsx`): the row of tabs (`controlsV2/tabs/getTabs.ts`), the row of Undo, Redo, Zoom, Dark Mode, Export, and Open in a separate window to its right, and the open tab's buttons (`getButtons` in `controlsV2/tabs/ribbonButtons.ts`). All three share one `RibbonPlugin` (`createRibbonPlugin()` in `controlsV2/mainPane/MainPane.tsx`; `react/ribbon/plugin/createRibbonPlugin.ts`). A ribbon is Fluent UI's `CommandBar`: a `menubar` of `menuitem` buttons, most of them icon only, each named by an `aria-label`, its button's `unlocalizedText` or a host's localized string (`RibbonProps.strings`). The buttons are in `react/ribbon/buttons/` and, for the demo's own, `controlsV2/demoButtons/`.

-   **Tabs.** Each tab button calls `MainPane.changeRibbon`, which swaps the buttons in the third ribbon. The demo opens on Main, which has nearly every button. A tab has no `isChecked`, so the row doesn't show which tab is open; the buttons below do.
-   **Pressed buttons.** A button with `isChecked` shows pressed, Fluent UI's `is-checked` class, while the editor's format state says so: Bold while `isBold`, Bulleted list while `isBullet`, Numbered List while `isNumbering`, Code while `isCodeInline`, and so on. The format state is `getFormatState` (`api/format/getFormatState.ts`), which reads the selection's formats from the Content Model (`dom/modelApi/editing/retrieveModelFormatState.ts`).
-   **Disabled buttons.** A button with `isDisabled` is disabled, with `aria-disabled="true"`, while its rule holds, such as Remove link without `canUnlink`, Set list start number and Set ordered list style outside a numbered list (`!isNumbering`), Set unordered list style outside a bulleted list (`!isBullet`), the Table tab's buttons outside a table (`!isInTable`) and Merge until the selection spans cells (`!canMergeTableCell`), the Image tab's, other than Insert image, until an image is selected (`!canAddImageAltText`), Undo without `canUndo`, and Redo without `canRedo`. `getFormatState` sets `canUndo` when there's new content or a snapshot to go back to, and `canRedo` only when there's one ahead. rooster blocks a click on a disabled button, as a user can't click it.
-   **When the ribbon updates.** The plugin reads the format state right away on `editorReady`, `contentChanged`, and `zoomChanged`, 200 ms after a `keyDown` or `mouseUp` (`delayUpdateTime`), and after a click on a button that has `isChecked`, `isDisabled`, or a menu with a check mark. It redraws only when some value changed. Before #2944, a value that went away, such as `isBullet` once the list was gone, didn't count as a change, so Bulleted list stayed pressed (#2927).
-   **Menus.** A button with a `dropDownMenu` opens Fluent UI's `ContextualMenu`, whose items are `menuitemcheckbox` buttons. The menu takes the focus when it opens (`shouldFocusOnMount`), the arrow keys move between items, and Escape closes it and puts the focus back on its button. `getSelectedItemKey` checks the current item: Font checks the selection's first font name, matched without case against its list (`fontButton.ts`), Font size checks the size in points (`fontSizeButton.ts`), and Heading checks nothing (see Needs maintainer confirmation).
-   **Live preview.** Font, Font size, Text color, and Background color set `allowLivePreview`, and so do some of the demo's own menus, such as Spacing, Table Border Width, and Image Border Width. While the selection isn't collapsed, resting the mouse on an item applies it in shadow edit (`startLivePreview`), closing the menu ends the shadow edit and takes it back (`stopLivePreview`, through `onMenuDismissed`), and a click ends the shadow edit and applies the item for real (`onButtonClick`). With just a caret, resting on an item does nothing.
-   **Color pickers.** Text color's 30 colors and Background color's 18 each render as a square, a `<button>` titled with the color's name, such as Red (`react/colorPicker/component/renderColorPicker.tsx`, `react/colorPicker/utils/textColors.ts`, `backgroundColors.ts`). The arrow keys move between the squares and Enter picks one; a click picks one too. Either way, the picker closes and the focus goes back to the editor. Each square passes its color's light-mode value; the [dark-mode](dark-mode.md) area says how colors change in dark mode.
-   **More commands.** When a ribbon is wider than its window, Fluent UI moves the buttons that don't fit into an overflow menu, labeled More commands (`react/ribbon/buttons/moreCommands.ts`). In rooster's 1280px window, Main overflows from Heading onward, and Table from Align table cell onward (see [tables](tables.md)); the other tabs fit.
-   **Input dialogs.** `showInputDialog` (`react/inputDialog/utils/showInputDialog.tsx`) shows Fluent UI's `Dialog` with a box for each item, its label above it and, since #3387, as its `aria-label` (`react/inputDialog/component/InputDialogItem.tsx`). An item with `autoFocus` starts with the focus, and Enter in any box is OK. OK resolves with the boxes' values; Cancel, Escape, or a click on the overlay resolves with `null` (`InputDialog.tsx`). The button decides what happens next. The ribbon's dialogs in the demo:

    -   **Insert link** (Insert tab and Main; `react/ribbon/buttons/insertLinkButton.ts`): Web address (URL), which has the focus, and Display as, which starts from the selected text, or the word the caret is inside (`adjustLinkSelection`). While the two boxes match, typing an address fills Display as too. Afterward, the button puts the focus back in the editor with `editor.focus()`, whether the dialog was OK'd or not, and inserts a link only if the address isn't empty and something changed. What the link does is the [links](links.md) area.
    -   **Table Title** (Table tab, and Main under More commands): an "Insert Table" dialog with Title (`controlsV2/demoButtons/tableTitleButton.ts`).
    -   **Image Size** (Image tab, and Main under More commands): Width and Height (`controlsV2/demoButtons/imageSizeButton.ts`).
    -   **Set list start number** (Paragraph tab, and Main under More commands), then Start numbering value: one box with no label (`controlsV2/demoButtons/listStartNumberButton.ts`).

    The right-click menus' dialogs, Set numbering value and Add alternate text, are the [context-menus](context-menus.md) area.

-   **The keyboard.** Each ribbon is one Tab stop: the arrow keys move along it, and Enter clicks. Enter on a tab opens it. Enter on a button runs it, and the buttons here that format the content put the focus back in the editor.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. The tabs are the pink row under the title bar: Main, Text, Paragraph, Insert, Table, and Image. Undo, Redo, Zoom, Dark Mode, Export, and Open in a separate window are icons at the right end of the same row. The buttons below belong to the open tab, Main at first. Most show only an icon; hover one for its name.
3. Click in the editor, type a word, select it, and press Ctrl+B (Cmd+B on a Mac). Bold gets a gray background.
4. Open **Font**, on Main and Text. The current font, Calibri at first, has a check mark. With text selected, rest the mouse on another font: the text takes it while the menu stays open. Resting on another font previews that one, and Escape, or closing the menu any other way, takes it back. Click a font to keep it.
5. Open **Text color**. Rest the mouse on a square for its color's name. Press ArrowDown to reach the first square and move with the arrow keys; Enter picks the color.
6. Select some text and click **Insert link** (Insert tab, or Main). Type an address and press Enter, or click OK. Escape or Cancel closes the dialog without a link.
7. On the Paragraph tab, type a line, click **Numbered List**, then **Set list start number**, and pick Start numbering value for its dialog.
8. To use the keyboard, click a tab, or press Tab from the title bar's links until a tab has the focus. Move with the arrow keys and press Enter. Tab moves to the next group: Undo's, at the right end of the same row, then the open tab's buttons.
9. In a narrower window, the buttons that don't fit move under **More commands** (⋯), at the right end of the buttons.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives the ribbon with scenarios: JSON files of steps a user takes, played with `play`. A step clicks a button by its `aria-label` (`label`), a menu item or a dialog's button by its text, or a color square by its `title`, rests the mouse on a menu item (`hover`), presses keys, types, or double-clicks a word. Every step acts like a user, through the ribbon, the keyboard, and the mouse, never through editor APIs. Checks read the ribbon, its menus, and its dialogs with `"page": true`, since they're outside the editor, and where the focus went with `focus` checks.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/ribbon-ui/font-menu-checks-the-current-font.json
yarn rooster screenshot --page --selector ".ms-ContextualMenu"   # the Font menu, with Courier New checked
yarn rooster observe --checks tools/rooster/scenarios/ribbon-ui/_checks/font-menu-checks-the-current-font.json
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/ribbon-ui/`](../../../../tools/rooster/scenarios/ribbon-ui/)); each clicks in the editor and types "Hello" unless it says otherwise:

-   `bold-pressed-after-ctrl-b`: selects "Hello" with Shift+ArrowLeft and presses Ctrl+B.
-   `bullets-unpressed-after-turning-the-list-off`: types "Item", clicks Bulleted list, then clicks it again, which turns the list off (#2944).
-   `start-number-disabled-outside-a-list`: clicks the Paragraph tab first and types "One" in a plain paragraph.
-   `font-menu-checks-the-current-font`: double-clicks "Hello", picks Courier New from Font, then opens Font again.
-   `heading-menu-after-heading-1`: clicks the Paragraph tab first, types "Title", picks Heading 1 from Heading, then opens Heading again.
-   `live-preview-then-escape`: double-clicks "Hello", opens Font, rests the mouse on Courier New, presses Escape, then clicks Bold.
-   `color-picker-from-the-keyboard`: selects "Hello" with Shift+ArrowLeft, opens Text color, moves the mouse to the page's corner, and presses ArrowDown, ArrowDown, ArrowRight, and Enter, which picks Green.
-   `escape-closes-the-color-picker`: selects "Hello" with Shift+ArrowLeft, opens Text color, and presses Escape.
-   `insert-link-with-enter`: selects "Hello" with Shift+ArrowLeft, clicks Insert link, types `https://www.example.com`, and presses Enter.
-   `insert-link-cancel`: presses Enter after "Hello", clicks Insert link on the empty line, types the same address, and clicks Cancel.
-   `insert-link-box-labels`: selects "Hello" with Shift+ArrowLeft and clicks Insert link, which leaves the dialog open (#3387).
-   `keyboard-to-the-ribbon`: types nothing. It clicks the Main tab, presses ArrowRight twice and Enter to open Paragraph, then Tab twice, ArrowRight, and Enter, which numbers the empty line.
-   `redo-after-typing`: types "Hello" only.

`_start-number-cancel` types "One" on the Paragraph tab, clicks Numbered List and Set list start number, picks Start numbering value, and clicks Cancel. It's a finding's repro: Cancel throws a page error on master, which breaks the house rules, so its leading `_` keeps it out of `diff`.

They aren't in the default `diff`, like the other maps' scenarios: a scenario clicks its build's ribbon, and older builds lack some controls. For any change to the ribbon, its menus, or its dialogs, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/ribbon-ui
```

Useful checks for the ribbon (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `dom` with `"page": true`: `button[aria-label='Bold'].is-checked` for a pressed button, `button[aria-label='Redo']` with `"attributes": { "aria-disabled": "true" }` for a disabled one, `.ms-ContextualMenu [role='menuitemcheckbox'][aria-checked='true']` for a menu's check mark, `.ms-ContextualMenu` or `.ms-Dialog-main` with a count of 0 for a menu or dialog that closed, and `.ms-Dialog-main input[aria-label='Web address (URL)']` for a dialog's box.
-   `text` with `"page": true`: a menu's checked item, or a dialog box's value, such as `.ms-Dialog-main input` with `"nth": 1` for Display as.
-   `focus`: `{ "inEditor": true }` after a pick or a dialog, or `"matches": "button[aria-label='Text color']"` after Escape.
-   `css` with `"effective": true` on the text, for what live preview left behind, and `undo` and `noPageErrors`.

rooster can't do these yet, so they need a person, on the public demo:

-   **Tab from the page.** rooster sends a key step's keys to the editor when nothing on the page has the focus, so a scenario can't Tab from the title bar's links into the tabs; `keyboard-to-the-ribbon` clicks a tab first. By hand: reload the page, press Tab until Main has a focus outline (past the title bar's links), then use the arrow keys.
-   **A screen reader.** Turn on Narrator on Windows or VoiceOver on a Mac, and make a word bold. Then press Tab from the title bar's links until a tab has the focus, Tab twice more to the tab's first button, Format painter, and ArrowRight to Bold: listen for whether it says Bold is on (see Needs maintainer confirmation). rooster reads the button's attributes, not what a screen reader says.
-   **The Mac.** Press Cmd+B instead of Ctrl+B. macOS isn't checked.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11, and harness tree `cf10140` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/ribbon-ui/_checks/), with the same name and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/ribbon-ui/bullets-unpressed-after-turning-the-list-off.json --checks tools/rooster/scenarios/ribbon-ui/_checks/bullets-unpressed-after-turning-the-list-off.json --base bbe7d52 --candidate ce1afbe
```

-   #2944 (`bbe7d52` → `ce1afbe`): in `bullets-unpressed-after-turning-the-list-off`, the base leaves Bulleted list pressed after the second click takes the list away, and the fix shows it unpressed. #2927 deleted the list's text and its bullet; on these February 2025 builds, Backspace on the emptied item left its bullet, so the scenario turns the list off from the ribbon, which takes `isBullet` out of the format state the same way. On master, deleting the text and the bullet unpresses the button too (seen with rooster on `265593d`).
-   #3387 (`e610bdb` → `cef47ec`): in `insert-link-box-labels`, the base's Insert link boxes have no `aria-label`, so nothing ties them to their labels, and the fix names them Web address (URL) and Display as. #3388, the next commit, only changed how that line's type is written.

Both pairs predate the DevTools hook (#3455), so these proofs check the page and the editor's DOM only. Every run kept the house rules on both builds: no page errors, and one Ctrl+Z undid the last change. The other fixes to the ribbon's buttons (`react/ribbon/` and `controlsV2/demoButtons/`) since the demo moved to the Content Model change what a button does, which its own area checks: #3310 and #3436 took the list margins off Bulleted list and Numbered List ([lists](lists.md)), and #3372 fixed Change capitalization ([text-style](text-style.md)). #2918 brought back the ribbon's icons: on its parent, `93b0cb2`, every button shows an empty box instead of its icon (seen in a headless screenshot). Its icons' markup and font name are the same on both builds, though, and no check kind can tell whether a font loaded, so it isn't calibrated.

On `265593d`, with the same harness tree, browser, and OS, all 13 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`) and kept the house rules. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/ribbon-ui`, found no differences. The four findings' checks files failed in each of five plays.

A ribbon bug's PR gives its starting content in this map's form, a scenario (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)). It adds the scenario that shows the bug to `tools/rooster/scenarios/ribbon-ui/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the scenario's steps out as what a person clicks and types on the public demo and on the PR's preview, from an empty editor as `play` starts: for example, the Paragraph tab, a click in the editor, One, Numbered List, Set list start number, Start numbering value, and Cancel. Write the steps for a person's window, not rooster's 1280px one: in a wider window, more of Main's buttons sit on the tab instead of under More commands.

Each check says where its expectation comes from: `map` when a test below asserts that exact case, `report` when a bug report or a fix's own PR description expects it (each checks file's `about` says which), and `assumption` for the rest. Everything that isn't `map` is under Needs maintainer confirmation.

What the RoosterJS team expects, as asserted by existing tests. `roosterjs-react` has no tests, so no test covers the ribbon's own drawing, menus, pickers, or dialogs; the tests here cover the format state the ribbon reads and what its buttons call. Test files are in `packages/roosterjs-content-model-api/test/` unless a full path is given; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `getFormatState`. None of the tests cited here are Chrome-only.

-   The format state says `isBold` in bold text and `isNumbering` in a numbered list. `packages/roosterjs-content-model-dom/test/modelApi/editing/retrieveModelFormatStateTest.ts` "Single selection" and "Single selection with list". With no new content and no snapshot to move to, it says neither `canUndo` nor `canRedo`: `publicApi/format/getFormatStateTest.ts` "Single node". No test reads the buttons that show these values; see Needs maintainer confirmation.
-   Ctrl+B and Bold make the selection bold. `publicApi/segment/toggleBoldTest.ts` "With selection". ✅ on `265593d`.
-   Font sets the selection's font. `publicApi/segment/setFontNameTest.ts`, the first "With selection", on text with no font of its own. ✅ on `265593d`, Courier New.
-   Heading 1 makes the caret's paragraph an `h1`. `publicApi/block/setHeadingLevelTest.ts` "setHeadingLevel to 1", "Collapsed selection". ✅ on `265593d`.
-   Text color colors the selection. `publicApi/segment/setTextColorTest.ts`, the first "With selection". ✅ on `265593d`, Green from the keyboard.
-   Insert link with text selected starts the dialog from that text, `publicApi/link/adjustLinkSelectionTest.ts` "Doc with selection, but no link", and OK links it: `publicApi/link/insertLinkTest.ts` "Valid url on existing text, no display text", the same path as a display text that matches the selected text. ✅ on `265593d`.
-   Numbered List on an empty line, the only one selected, numbers it. `modelApi/list/setListTypeTest.ts` "still turn on list for empty paragraphs if it is the only selected paragraph", with `publicApi/list/toggleNumberingTest.ts` "toggleNumbering". ✅ on `265593d`.

One Ctrl+Z undoes each change. That's the map's house rule, not a test's, and it held in every scenario.

Needs maintainer confirmation:

-   **The Heading menu never checks the current heading** (`heading-menu-after-heading-1`; its checks file `_checks/heading-menu-after-heading-1-checked.json` fails on purpose). Font checks its font (`font-menu-checks-the-current-font`), and Font size's code matches its keys the same way. Heading's `getSelectedItemKey` returns `heading1` to `heading6` or `noHeading`, but the menu's items are keyed `buttonNameHeading1` to `buttonNameHeading6` and `buttonNameNoHeading` (`react/ribbon/buttons/setHeadingLevelButton.ts`), so no item matches. The [block-styles](block-styles.md) map marks this for confirmation too.
-   **Undo and Redo in the row of tabs are never grayed out** (`redo-after-typing`; `_checks/redo-after-typing-disabled.json` fails on purpose). `redoButton.ts` asks to be disabled without `canRedo`, and `undoButton.ts` without `canUndo`, but that row's ribbon never gets a format state. `registerFormatChangedCallback` keeps one callback (`react/ribbon/plugin/createRibbonPlugin.ts`), and the demo's three ribbons share one plugin, so the last to register, the open tab's buttons, gets the format state, and the other two don't. The row of tabs has nothing that needs it. A click on Undo with nothing to undo does nothing. The [undo-redo](undo-redo.md) map marks this for confirmation too; `_checks/redo-after-typing-disabled.json` reads it from the button's `aria-disabled`.
-   **Cancel or Escape in Start numbering value throws a page error and leaves the focus on the page** (`_start-number-cancel`; `_checks/_start-number-cancel.json` fails on purpose). `showInputDialog` resolves with `null` for Cancel, and `listStartNumberButton.ts` reads `values.startNumber` from it without checking, so the page reports "Cannot read properties of null (reading 'startNumber')". The list keeps its number, and the focus is on nothing, not back in the editor. The other dialogs' buttons, Insert link, Table Title, and Image Size here, and the right-click menu's Set numbering value and Add alternate text, each check for a cancel and call `editor.focus()`. Its one box has no label either, so it has no `aria-label`.
-   **A pressed button doesn't tell a screen reader it's pressed** (`bold-pressed-after-ctrl-b`; `_checks/bold-pressed-after-ctrl-b-for-screen-readers.json` fails on purpose). Bold in bold text has Fluent UI's `is-checked` class, which draws the gray, but no `aria-pressed` or `aria-checked`, so a screen reader reads it the same as when it's off. The dropdown menus' items do have `aria-checked`, such as the Font menu's checked font. Ctrl+B announces its change ([announcements](announcements.md)), but the button doesn't say its state.
-   Everything the ribbon itself does, since `roosterjs-react` has no tests: the pressed and disabled looks; when the ribbon updates; the check marks; live preview, and that Escape takes it back; the picker's keys; Escape putting the focus back on the button; the dialogs' focus, Enter, Escape, and Cancel, and the focus going back to the editor; and the keyboard in the ribbon. Each is ✅ on `265593d` with an `assumption` check, in the scenario this page names for it.
-   #2944 and #3387's own expectations, which are `report` checks: Bulleted list unpressed once the list is gone (#2927), and named boxes (#3387).
-   Expected results in Safari, Firefox, Android, and iOS, and with Cmd on a Mac.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The ribbon gives its buttons no `title`, only an `aria-label`, so steps click them with `label`. A few names repeat, such as "Insert", which names the Insert tab and the Table tab's Insert menu; pick with `"nth"` or `"selector"` when a step is blocked as ambiguous.
-   The row of tabs doesn't show which tab is open. The buttons below are the only sign, so `keyboard-to-the-ribbon` checks two: no Format painter, which Main and Text have, and a pressed Numbered List, which only Main and Paragraph have, together mean Paragraph.
-   The ribbon updates 200 ms after a key or a mouse-up, and right away after a content change or a click on one of its buttons. So the state can lag a click in the editor or an arrow key by a moment. Every scenario here reads the ribbon after a content change or a click on the ribbon.
-   The ribbon only redraws when the format state changes. Before #2944, a value that went away didn't count, which kept a button pressed (#2927). When a button looks stuck, check whether a value went away rather than changed.
-   The three ribbons share one `RibbonPlugin`, and only the last one registered gets the format state (see Needs maintainer confirmation). A host that renders one ribbon per plugin doesn't see this.
-   Live preview needs a selection: with just a caret, resting on a font or a color does nothing. It changes the editor's HTML in shadow edit and changes it back when the menu closes, without an undo snapshot, so rooster counts both as changes. `live-preview-then-escape` ends with Bold, so the house rule's Ctrl+Z has a real change to take back.
-   A menu opens under the mouse, and Fluent UI follows the mouse, so a step that moved the mouse onto an item can steer the next keys. `color-picker-from-the-keyboard` moves the mouse to the page's corner, `{ "hover": { "selector": "html", "at": [1, 1] } }`, before its arrow keys.
-   The undo house rule's Ctrl+Z first puts the focus in the editor, so a scenario can end with a menu or a dialog open, such as `font-menu-checks-the-current-font` and `insert-link-box-labels`.
-   Insert link with just a caret inside a word, not at its start or end, takes that word as Display as (`adjustLinkSelectionTest.ts` "Doc without link, expand for word"). Right after a word, it takes nothing (`packages/roosterjs-content-model-api/test/modelApi/selection/adjustWordSelectionTest.ts` "No format -", "Adjust Single Word - After"), so Display as starts empty and follows the address as you type, as it does on the empty line `insert-link-cancel` uses.
-   In rooster's 1280px window, Main's buttons from Heading onward are under More commands, so the scenarios that use Heading or Set list start number click the Paragraph tab first, where they fit.
-   rooster sends a key step's keys to the editor when nothing on the page has the focus, so a scenario that starts with Tab types a tab in the editor instead of moving through the page. Click a ribbon button or a tab first.
-   The steps have only run on Windows 11. They select with Shift+ArrowLeft and double-clicks, which act the same everywhere, not Shift+Home, which on a Mac selects to the start of the whole document. Ctrl+B is written `ControlOrMeta+b`, which presses Cmd on a Mac. The arrow keys, Enter, Escape, and Tab in the ribbon, its menus, and its dialogs are Fluent UI's key handlers, not editing commands, but none of it is checked on macOS.
