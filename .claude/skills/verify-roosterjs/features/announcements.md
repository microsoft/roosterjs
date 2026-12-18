# Announcements

The editor tells a screen reader user about changes they can't see: it writes a short message into a hidden live region on the page, which a screen reader reads out. In the demo, it announces Ctrl+B, Ctrl+I, and Ctrl+U turning a style on or off, a list that auto-format makes, the new item when Enter continues a list, a new line from Enter, the cells a mouse or the keyboard selects in a table, and a move into a table's last cell, where Tab adds a row. RoosterJS has no words of its own for these: the host passes them in, and the demo's are in `controlsV2/mainPane/MainPane.tsx`. This page covers what each one announces, where the live region is, and what happens when the same text comes twice. The changes themselves belong to other areas: [text-style](text-style.md), [lists](lists.md), [auto-format](auto-format.md), [typing](typing.md), [tables](tables.md), and [selection](selection.md), and the shortcuts map (#3638), which isn't on master yet and couldn't read these announcements.

Status: 🟢 completed. 14 scenarios pass with rooster on `265593d` (2026-12-18), and checks on them caught three past bugs on the commits before their fixes: #2745, #3228, and #3383 (see [Driving it with rooster](#driving-it-with-rooster)). Nothing here looks wrong, but a few results no test asserts need maintainer confirmation, such as Tab into the last cell announcing the same warning as ArrowDown, and nothing announcing a cell selection with the Announce plugin off. Still unchecked: what a screen reader actually says, list items that Increase indent, Decrease indent, or Set list level move, Shift+Arrow growing a cell selection, merged cells, numbered lists in letters or Roman numerals, a host without `announcerStringGetter`, `ariaLiveMode`, the editor in a shadow root (the experimental `ShadowDom`), Linux and macOS, including Cmd on a Mac, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **The live region.** When the editor starts, `LifecyclePlugin` makes one `div` with `aria-live="assertive"`, 1px by 1px and clipped so it can't be seen (`core/utils/createAriaLiveElement.ts`), and adds it with `domHelper.appendToRoot`: to the end of the page's `<body>`, outside the editor, or to the editor's shadow root when it has one (`core/editor/core/DOMHelperImpl.ts`; `core/corePlugin/lifecycle/LifecyclePlugin.ts`). `announce` (`core/coreApi/announce/announce.ts`) writes each message into it as its text, and it keeps the last one until the next. Since #3383, it sits at the page's top-left corner (`top: 0; left: 0`); before, it sat after the page's other content, where it could stretch the page and add a scroll bar. The editor removes it when it's disposed, so each new editor, such as after an Editor Options change, has its own.
-   **The words.** A message is `AnnounceData` (`types/parameter/AnnounceData.ts`): a `defaultStrings` key, one of `KnownAnnounceStrings`, which the editor looks up with the host's `announcerStringGetter` (`EditorOptions`), or plain `text`, which the editor uses when the key has no string. `{0}` and the like are replaced from `formatStrings`. The demo's strings (`AnnounceStringMap` in `controlsV2/mainPane/MainPane.tsx`):

    | Key                                           | The demo says                                 |
    | --------------------------------------------- | --------------------------------------------- |
    | `announceBoldOn`, `announceBoldOff`           | Bold On, Bold Off                             |
    | `announceItalicOn`, `announceItalicOff`       | Italic On, Italic Off                         |
    | `announceUnderlineOn`, `announceUnderlineOff` | Underline On, Underline Off                   |
    | `announceListItemBullet`                      | Auto corrected Bullet                         |
    | `announceListItemNumbering`                   | Auto corrected {0}, where {0} is the number   |
    | `newLineInserted`                             | New line                                      |
    | `selected`, `unselected`                      | {0}, selected and {0}, unselected             |
    | `announceOnFocusLastCell`                     | Warning, pressing tab here adds an extra row. |

-   **The same text twice.** When a message is what the live region already says, `announce` adds a period, so the text changes and a screen reader reads it again (#2745). A third time, without the period, is a change again. Before #2745, the editor replaced the region with a new one holding the same text, which screen readers don't read, so a repeat went unheard (#2733).
-   **`ariaLiveMode`.** A message can ask for `polite` or `off` instead of `assertive` (#2749); each message sets the region's mode, `assertive` unless it asks for another. Nothing in RoosterJS or the demo asks for one; it's for a host's own announcements.

What announces:

-   **Ctrl+B, Ctrl+I, and Ctrl+U** (Cmd on a Mac). The Shortcut plugin calls `toggleBold`, `toggleItalic`, and `toggleUnderline` with `announceFormatChange` (`plugins/shortcut/shortcuts.ts`, #3194), and they announce On or Off for what they did (`api/segment/toggleBold.ts` and the others). The ribbon's buttons don't pass the option, so they don't announce.
-   **List auto-correct.** When auto-format makes a list, such as from `1)` or `*` and a space (`plugins/autoFormat/list/keyboardListTrigger.ts`), it announces the new item: `announceListItemNumbering` with its number, in the list's style, or `announceListItemBullet` (`packages/roosterjs-content-model-api/lib/modelApi/list/getListAnnounceData.ts`).
-   **Enter in a list.** Enter that adds an item announces the new item the same way (`plugins/edit/inputSteps/handleEnterOnList.ts`), so the demo says Auto corrected 2 for a second numbered item, though nothing was corrected.
-   **Enter in a paragraph.** Enter that splits a paragraph announces `newLineInserted` (`plugins/edit/inputSteps/handleEnterOnParagraph.ts`, #3427).
-   **Indenting a list item.** Increase indent and Decrease indent announce the item's new number or bullet while it's still in a list (`setModelIndentation` in `packages/roosterjs-content-model-api/lib/modelApi/block/`), and so does Set list level for one item (`setModelListLevel` in `packages/roosterjs-content-model-api/lib/modelApi/list/`). Not checked with rooster.
-   **A key into a table's last cell.** When an arrow key or Tab moves a caret into the last cell, the selection plugin announces `announceOnFocusLastCell` (`core/corePlugin/selection/SelectionPlugin.ts`).
-   **Selecting cells.** The Announce plugin (`plugins/announce/AnnouncePlugin.ts`) announces each change to a cell selection: `selected` when it grows, `unselected` when it shrinks, each with the text of the cells that are selected afterward, as a space, the text, and a comma for each cell, row by row (`plugins/announce/tableSelectionUtils.ts`). The same selection again announces nothing, and so does a selection that leaves the table. Before #3228, a selection that ran backwards, up or left from where it started, announced no cells.

The demo adds the Announce plugin while **Announce** is checked under Editor Options, Plugins (`pluginList.announce`, on by default). Everything else above comes from the editor's core or from other plugins, not from it.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Turn on a screen reader: Narrator on Windows (Ctrl+Windows+Enter) or VoiceOver on a Mac (Cmd+F5).
3. Click in the editor, type a word, select it, and press Ctrl+B (Cmd+B on a Mac): it says Bold On. Press it again: Bold Off.
4. On a new line, type `1)` and a space: Auto corrected 1. Type an item and press Enter: Auto corrected 2.
5. Press Enter in plain text: New line. Press it again: New line, with a period you may not hear.
6. On the **Table** tab, insert a table, type in a cell, and drag across cells: it reads the cells' text and "selected". Press an arrow key down into the bottom-right cell: Warning, pressing tab here adds an extra row.
7. Without a screen reader, open DevTools and find the editor's `<div aria-live="assertive">`, 1px by 1px, at the end of `<body>`: its text is the last message.
8. To turn off the table selection announcements, click **Show side pane** at the right edge, then **Editor Options**, open **Plugins**, and clear **Announce**. The editor restarts with its content.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives announcements with scenarios: JSON files of steps a user takes, played with `play`. A step presses keys, types, clicks a ribbon button by its `aria-label` (`label`) or a table-size square by its name, drags from one table cell to another (`cell`), or clicks an Editor Options checkbox by its label. One pastes a small table first. Every step acts like a user, through the keyboard, the ribbon, and the mouse, never through editor APIs. Checks read the live region with `"page": true`, since it's outside the editor; that came in the toolbox PR, #PR2.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/announcements/enter-twice-adds-a-period.json --checks tools/rooster/scenarios/announcements/_checks/enter-twice-adds-a-period.json
yarn rooster key Enter             # then observe with a text check on body > div[aria-live]
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/announcements/`](../../../../tools/rooster/scenarios/announcements/)); each clicks in the editor first, unless it says otherwise. The table scenarios insert a 2x2 table from the Table tab and type A1, Tab, and B1, unless they say otherwise:

-   `ctrl-b-announces-bold-on`: types "Hello", selects it with Shift+ArrowLeft, and presses Ctrl+B (#3383).
-   `ctrl-i-twice-announces-italic-off`: the same, but presses Ctrl+I twice.
-   `ctrl-u-announces-underline-on`: the same, but presses Ctrl+U.
-   `ribbon-bold-announces-nothing`: the same, but clicks the ribbon's Bold.
-   `auto-numbering-announces-1`: types `1)` and a space.
-   `enter-in-numbered-list-announces-2`: types `1) One` and presses Enter.
-   `enter-twice-adds-a-period`: types "Hello" and presses Enter twice.
-   `auto-bullet-then-enter-adds-a-period`: types `* Item` and presses Enter (#2745).
-   `select-cells-announces-them`: drags from A1 to B1.
-   `select-cells-backwards`: pastes `_3x3.html`, a 3x3 table of A1 to C3, and drags from C3 back to A1 (#3228).
-   `shrink-cell-selection-announces-unselected`: drags from A1 to B1, then presses Shift+ArrowLeft.
-   `arrow-down-into-last-cell-warns`: presses ArrowDown in B1.
-   `tab-into-last-cell-warns`: goes on with Tab, A2, Tab, and B2.
-   `announce-plugin-off`: clears Announce under Editor Options, Plugins, first, then drags from A1 to B1.

They aren't in the default `diff`, like the other maps' scenarios: a scenario clicks its build's ribbon, and older builds lack some controls. For any change to what announces, or to its words, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/announcements
```

Useful checks for announcements (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `text` with `"page": true` and `"selector": "body > div[aria-live]"`, for the last message. It reads the text with its spaces collapsed, so the space in front of a cell list doesn't show.
-   `dom` with `"page": true` and `body > div[aria-live='assertive']`, for one region in the body, and `dom` on `[aria-live]` without `page`, for none in the editor.
-   `layout` with `"page": true` on the region, for where it sits: `topGap` and `leftGap` of 0.
-   `css` on a cell for the selection's gray, `rgb(198, 198, 198)`, so a check knows the drag selected it.
-   `undo` and `noPageErrors`.

rooster reads the live region's text, not what a screen reader says, so a person checks that, on the public demo: turn on Narrator or VoiceOver and do steps 3 to 6 of How to get to it. Whether a reader reads a repeat that ends in a period, or "comma comma" in a cell list, depends on the reader and its settings.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11, and harness tree `cf10140` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/announcements/_checks/), with the same name and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/announcements/select-cells-backwards.json --checks tools/rooster/scenarios/announcements/_checks/select-cells-backwards.json --base 77cb55a --candidate 3cd8ef4
```

-   #2745 (`addd332` → `1bf1e77`): in `auto-bullet-then-enter-adds-a-period`, the region on the base says Auto corrected Bullet after Enter, the same text as before, which the base's code puts in a new region, and the fix says Auto corrected Bullet., with the period.
-   #3228 (`77cb55a` → `3cd8ef4`): in `select-cells-backwards`, the base announces no cells, just ", selected.", with a period, since each step of the drag announced the same empty list, and the fix announces all nine. The scenario pastes its table rather than typing it: before #3265, the editor kept text typed across cells with Tab as one undo step, so on these December 2025 builds, one Ctrl+Z after typing the table would empty every cell.
-   #3383 (`61fcc77` → `e610bdb`): in `ctrl-b-announces-bold-on`, the base's region sits 8px in from the page's top and left edges, where its place in the body's flow puts it, and the fix's at the corner. #3383 describes the scroll bar that place made in a host whose content fills its window; in the demo, that place is near the top, so the check reads where the region sits, which is what the fix changed.

All three pairs predate the DevTools hook (#3455), so these proofs check the page and the editor's DOM only. Every run kept the house rules on both builds: the paste was handled, for `select-cells-backwards`, no page errors, and one Ctrl+Z undid the last change. The other changes to the live region and the Announce plugin added announcements (#2592, #3194, #3195, #3427) or options (#2749), or are the April 2024 port, which rooster can't build. #2964 added a null check after a host hit a list item with no levels on Enter; its steps aren't known.

On `265593d`, with the same harness tree, browser, and OS, all 14 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`) and kept the house rules. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/announcements`, found no differences.

An announcement bug's PR gives its starting content in this map's form, a scenario (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)). It adds the scenario that shows the bug to `tools/rooster/scenarios/announcements/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the scenario's steps out as what a person clicks and types on the public demo and on the PR's preview, from an empty editor as `play` starts, and says where to read the message: the editor's `<div aria-live>` at the end of `<body>` in DevTools, or a screen reader.

Each check says where its expectation comes from: `map` when a test below asserts that exact case, `report` when a bug report or a fix's own PR description expects it (each checks file's `about` says which), and `assumption` for the rest. Everything that isn't `map` is under Needs maintainer confirmation.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/` unless a full path is given; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `announce`. None of the tests cited here are Chrome-only.

-   The editor makes one assertive live region when it starts and adds it to the page's body, not the editor. `packages/roosterjs-content-model-core/test/corePlugin/lifecycle/LifecyclePluginTest.ts` "init"; `packages/roosterjs-content-model-core/test/editor/core/DOMHelperImplTest.ts` "appends to document.body when no shadow root"; `packages/roosterjs-content-model-core/test/coreApi/announce/announceTest.ts` "announce a given string". ✅ on `265593d`: one `div[aria-live="assertive"]` in the body, none in the editor.
-   The region is pinned to the page's top-left corner. `announceTest.ts` "announce a given string", whose expected style has `top: '0'` and `left: '0'` (#3383). ✅ on `265593d`, with `layout`: 0px from the window's top and left edges.
-   A message's key is looked up with the host's strings, and `{0}` is filled in. `announceTest.ts` "announce a default string" and "announce a default string with format". ✅ on `265593d`, in every scenario that announces.
-   A message that's already in the region gets a period. `announceTest.ts` "already has div with same text 2" (#2745). ✅ on `265593d`: New line. and Auto corrected Bullet.
-   Ctrl+B, Ctrl+I, and Ctrl+U ask for an announcement, and the toggle announces On or Off. `shortcut/shortcutsTest.ts` "should call toggleBold with announceFormatChange when onClick is executed", and the same for italic and underline; `packages/roosterjs-content-model-api/test/publicApi/segment/toggleBoldTest.ts` "turn on bold with announce", `toggleItalicTest.ts` "turn off italic with announce", and `toggleUnderlineTest.ts` "turn on underline with announce". ✅ on `265593d`.
-   Without the option, as from the ribbon, nothing is announced. `toggleBoldTest.ts` "no announce when option is not provided". ✅ on `265593d`.
-   `1)` and a space announce numbering with 1, and `*` and a space a bullet. `autoFormat/list/keyboardListTriggerTest.ts` "trigger numbering list" and "should trigger bullet list". ✅ on `265593d`.
-   Enter that adds a list item announces the new item, which is the second item's 2 in a numbered list, or a bullet. `edit/inputSteps/handleEnterOnListTest.ts`, whose `runTest` checks the announcement `getListAnnounceData` gives for the new item; `packages/roosterjs-content-model-api/test/modelApi/list/getListAnnounceDataTest.ts` "path has multiple list items" and "path with bullet list". ✅ on `265593d`.
-   Enter that splits a paragraph announces a new line. `edit/inputSteps/handleEnterOnParagraphTest.ts` "Not deleted, split current paragraph" (#3427). ✅ on `265593d`.
-   ArrowDown from B1 into B2, the last cell of a 2x2 table, announces the last-cell warning. `packages/roosterjs-content-model-core/test/corePlugin/selection/SelectionPluginTest.ts` "From Range, Press Down". ✅ on `265593d`.
-   A cell selection announces `selected` with each cell's text when it starts or grows, and `unselected` with the cells still selected when it shrinks; the same selection announces nothing. `announce/AnnouncePluginTest.ts` "should announce when table selection changes from no selection", "should announce when expanding table selection", "should announce when contracting table selection", and "should not announce when table selection is identical". ✅ on `265593d`, apart from the identical selection.
-   A selection dragged backwards announces every cell, row by row from the top-left. `announce/tableSelectionUtilsTest.ts` "should work with actual parsed table when lastCo is before firstCo", the same 3x3 table dragged from C3 to A1 (#3228). ✅ on `265593d`.

One Ctrl+Z undoes each change. That's the map's house rule, not a test's, and it held in every scenario. An announcement isn't a change: an undo doesn't take one back, and the region keeps the last message.

Needs maintainer confirmation:

-   **Tab into the last cell announces the same warning as ArrowDown** (`tab-into-last-cell-warns`). `SelectionPlugin.ts` announces it for any key that moves a caret into the last cell, Tab included, but the test presses ArrowDown.
-   **With the Announce plugin off, a cell selection announces nothing** (`announce-plugin-off`). No test runs the editor without the plugin.
-   Expected results in Safari, Firefox, Android, and iOS, with Cmd on a Mac, and with a screen reader.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The live region is outside the editor, at the end of the page's `<body>`, so a check needs `"page": true`. Its selector, `body > div[aria-live]`, matches one element in the demo.
-   The region keeps the last message: an undo, a click, or typing doesn't clear it. Read it right after the step you care about, or end the scenario there.
-   The words are the host's. A host without `announcerStringGetter` gets no text for these keys, and `announce` writes nothing (`announce.ts`), so it announces nothing at all. The demo's "Auto corrected" for Enter in a list comes from sharing one string between auto-format and Enter.
-   `unselected` names the cells that are still selected, not the ones that left the selection, as its test asserts. From A1 and B1 to A1, it says A1,, unselected.
-   A cell list ends in a comma, and the demo's string adds ", selected" after it, so it reads A1, B1,, selected. A `text` check collapses the space in front, which is in the region's real text.
-   The period alternates: a repeat gets one, and a third time is a change again without it.
-   The ribbon's Bold, Italic, and Underline don't announce; only the shortcuts do.
-   Before #3265 (January 2026), typing in a table's cells with Tab between them was one undo step, so a scenario that checks a build older than that pastes its table instead (`select-cells-backwards`).
-   Editor Options steps come first in a scenario, since each option click re-creates the editor and its live region. The Announce checkbox is `#announce`, labeled Announce, under a Plugins section that starts closed.
-   The steps have only run on Windows 11. They select with Shift+ArrowLeft, which acts the same everywhere, and press Ctrl+B, Ctrl+I, and Ctrl+U as `ControlOrMeta`, which presses Cmd on a Mac. On macOS, Playwright sends Enter and Tab with no editing command of their own; the editor acts on both when the key goes down (`plugins/edit/keyboardEnter.ts`, `core/corePlugin/selection/SelectionPlugin.ts`), but macOS isn't checked.
