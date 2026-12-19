# Shortcuts

A user presses a key combination in the editor instead of clicking the ribbon: Ctrl+B, Ctrl+I, or Ctrl+U for bold, italic, or underline; Ctrl+Space to clear formatting; Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z, or Alt+Backspace to undo and redo; Ctrl+Period and Ctrl+Slash for bullets and numbering; Ctrl+Shift+Period and Ctrl+Shift+Comma to grow and shrink the font; and Alt+Shift+ArrowRight and Alt+Shift+ArrowLeft to nest a list item and bring it back. On a Mac, Cmd takes Ctrl's place, and a few of the keys don't exist. The Shortcut plugin turns each key into the same editor command a ribbon button runs, so what the command does belongs to its own area: [text-style](text-style.md), [clear-format](clear-format.md), [font-and-color](font-and-color.md), [lists](lists.md), and [undo-redo](undo-redo.md). This page covers the layer in between: which keys fire which command, when a key doesn't fire, and how Windows and Mac differ. Other keys the editor handles, such as Tab, Enter, and Backspace, are [typing](typing.md), and Ctrl+click on a link is the links area.

Status: 🟢 completed. 11 scenarios pass with rooster on `265593d` (2026-12-17), and checks on them caught two past bugs on the commits before their fixes: #3099 and #3262 (see [Driving it with rooster](#driving-it-with-rooster)). Nothing here looks wrong, but a few results no test asserts need maintainer confirmation, such as Ctrl+Alt+B doing nothing, and Edge's own Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Z, and Ctrl+Y acting outside the Content Model when the Shortcut plugin is off. Still unchecked: Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Space, Ctrl+Shift+Comma, Ctrl+Y, and Ctrl+Shift+Z on this page (their areas check them), the announcements for screen readers, a picker that's open, a host's own list of shortcuts, keyboard layouts other than US English, Linux and macOS, including Cmd on a Mac, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

The Shortcut plugin (`plugins/shortcut/ShortcutPlugin.ts`) holds a list of keys and the command each one runs (`plugins/shortcut/shortcuts.ts`). The demo adds it with the default list (`pluginList.shortcut` in `controlsV2/mainPane/MainPane.tsx`); a host can pass a list of its own, built from the same exported commands, such as `ShortcutBold`.

| Windows and Linux    | Mac              | Runs                                                                    | Results are in the area             |
| -------------------- | ---------------- | ----------------------------------------------------------------------- | ----------------------------------- |
| Ctrl+B               | Cmd+B            | `toggleBold`, asking for an announcement                                | [text-style](text-style.md)         |
| Ctrl+I               | Cmd+I            | `toggleItalic`, asking for an announcement                              | [text-style](text-style.md)         |
| Ctrl+U               | Cmd+U            | `toggleUnderline`, asking for an announcement                           | [text-style](text-style.md)         |
| Ctrl+Space           | Cmd+Space        | `clearFormat`                                                           | [clear-format](clear-format.md)     |
| Ctrl+Z               | Cmd+Z            | `undo`                                                                  | [undo-redo](undo-redo.md)           |
| Alt+Backspace        | none             | `undo`                                                                  | [undo-redo](undo-redo.md)           |
| Ctrl+Y               | none             | `redo`                                                                  | [undo-redo](undo-redo.md)           |
| Ctrl+Shift+Z         | Cmd+Shift+Z      | `redo`                                                                  | [undo-redo](undo-redo.md)           |
| Ctrl+Period          | Cmd+Period       | `toggleBullet`, keeping the list's margins                              | [lists](lists.md)                   |
| Ctrl+Slash           | Cmd+Slash        | `toggleNumbering`, keeping the list's margins                           | [lists](lists.md)                   |
| Ctrl+Shift+Period    | Cmd+Shift+Period | `changeFontSize`, increase                                              | [font-and-color](font-and-color.md) |
| Ctrl+Shift+Comma     | Cmd+Shift+Comma  | `changeFontSize`, decrease                                              | [font-and-color](font-and-color.md) |
| Alt+Shift+ArrowRight | none             | `setShortcutIndentationCommand`, indent, from the start of a list item  | [lists](lists.md)                   |
| Alt+Shift+ArrowLeft  | none             | `setShortcutIndentationCommand`, outdent, from the start of a list item | [lists](lists.md)                   |

How a key fires its command:

-   **"Ctrl" is Cmd on a Mac.** The plugin asks the editor once, when it starts, whether it's on a Mac (`isMac`), and the editor decides from the browser's `navigator.appVersion` containing "Mac" (`core/editor/core/createEditorCore.ts`). On a Mac, the Control key fires none of these.
-   **The other modifiers must match exactly** (`matchShortcut` in `ShortcutPlugin.ts`). A Ctrl shortcut doesn't fire while Alt is held, and an Alt shortcut doesn't fire while Ctrl (Cmd on a Mac) is held. Shift has to be held exactly when the shortcut has it, so Ctrl+Shift+B isn't Ctrl+B. And a key pressed with both Ctrl and Cmd held fires nothing, on any platform (`cacheGetCommand` in `ShortcutPlugin.ts`, #2834), so on Windows, Ctrl with the Windows key fires nothing either.
-   **Keys match by key code, not by character** (`which`). Ctrl+Shift+Period is the same physical key whatever Shift+Period types on the keyboard layout, as the comment in `plugins/shortcut/ShortcutCommand.ts` explains.
-   **Some keys exist only off a Mac:** Alt+Backspace, Ctrl+Y, and Alt+Shift+ArrowRight and ArrowLeft (`environment: 'nonMac'`). Cmd+Space is macOS's Spotlight shortcut by default, so it reaches the editor only if a person turns Spotlight's off (the comment on `ShortcutClearFormat`; #2833 and #2834). `ShortcutRedoMacOS`, which is deprecated, is a Mac-only copy of Cmd+Shift+Z.
-   **A matched key is the plugin's alone.** It claims the key event (`willHandleEventExclusively`), so no other plugin sees it, runs the command, and prevents the browser's own handling of the key, even when the command changes nothing.
-   **Ctrl+B, Ctrl+I, and Ctrl+U are announced** to screen readers, "Bold On" or "Bold Off" and the like in the demo's strings (`announcerStringGetter` in `controlsV2/mainPane/MainPane.tsx`), through a hidden `aria-live` element the editor adds to the page's body (`core/coreApi/announce/announce.ts`, #3194). The ribbon's Bold, Italic, and Underline don't announce: they call the same toggles with the editor alone (`react/ribbon/buttons/boldButton.ts`, `italicButton.ts`, and `underlineButton.ts`).
-   **Ctrl+Period and Ctrl+Slash keep the list's margins.** They call `toggleBullet` and `toggleNumbering` without `removeMargins`, so the list keeps the browser's margin above and below it, 14px in the demo; the ribbon's Bulleted list and Numbered List take it away (see [lists](lists.md)). Like the buttons, they turn the selected lines into list items, including the empty lines of selected table cells (#3262), and turn a line's leading spaces, four at a time, into a 40px indent (#3099).
-   **Alt+Shift+ArrowRight and ArrowLeft work only from the start of a list item** (`plugins/shortcut/utils/setShortcutIndentationCommand.ts`): when the first selected list item's first line starts with the caret, they run `setModelIndentation`, the same as Increase indent and Decrease indent, which nests or un-nests the item, or on a list's first item moves the whole list (see [lists](lists.md)). Anywhere else they do nothing, but still prevent the key's default.
-   **With just a caret outside a word**, the formatting keys format nothing yet and set a pending format for the next text typed, which is the [pending-format](pending-format.md) area.

When a shortcut doesn't fire:

-   **The Shortcut plugin is off.** Editor Options → Plugins → Shortcut turns it off in the demo, and a host may not add it. Edge's own editing commands still act then on Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Z, and Ctrl+Y, outside the Content Model, and the editor reports no content change for them. Alt+Backspace reaches the Edit plugin as a Backspace and deletes the selection. Ctrl+Period, Ctrl+Slash, Ctrl+Shift+Period and Comma, and Alt+Shift+ArrowRight do nothing. (`shortcut-plugin-off` checks Ctrl+Period and Ctrl+B; the rest was seen with rooster on `265593d`.)
-   **The focus isn't in the editor.** The editor listens for keys on its own content (`core/corePlugin/domEvent/DOMEventPlugin.ts`).
-   **An IME is composing,** except on Android: `DOMEventPlugin` doesn't pass key events to plugins during a composition. That's the ime area.
-   **A plugin earlier in the editor's list claims the key.** The editor asks most of its core plugins first, then the host's plugins in order (`core/editor/core/createEditorCore.ts`). In the demo, the sample @ picker comes before the Shortcut plugin and takes the arrow keys, Enter, Tab, and Escape while it's open (`plugins/picker/PickerPlugin.ts`), so Alt+Shift+Arrow goes to the picker then. That's from the code; rooster hasn't checked it.
-   **The modifiers don't match**, as above: an extra Alt, as in Ctrl+Alt+B or AltGr, which Windows reports with Ctrl and Alt held; Shift where the shortcut has none; Control instead of Cmd on a Mac; or a key that doesn't exist on the Mac.
-   **Alt+Shift+ArrowRight or ArrowLeft away from the start of a list item.**

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type a line.
3. Select some text, or leave the caret where it is, and press a key from the table above: Ctrl+B, Ctrl+Shift+Period, Ctrl+Period, and so on. On a Mac, use Cmd instead of Ctrl.
4. For a list, press Ctrl+Period or Ctrl+Slash on a line, type an item, press Enter, and type another. Put the caret at the start of the second item, by clicking there or with the arrow keys, and press Alt+Shift+ArrowRight to nest it, then Alt+Shift+ArrowLeft to bring it back. These two don't exist on a Mac.
5. Press Ctrl+Z, or Alt+Backspace, to undo, and Ctrl+Y or Ctrl+Shift+Z to redo (what they put back is [undo-redo](undo-redo.md)).
6. To turn the shortcuts off, click **Show side pane** at the right edge, then **Editor Options**, open **Plugins**, and clear **Shortcut**. The editor restarts with its content.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives shortcuts with scenarios: JSON files of steps a user takes, played with `play`. A step presses keys, types, clicks a ribbon button by its `aria-label` (`label`), a menu item by its text, a table cell by its position (`cell`), or an Editor Options checkbox by a CSS selector, or drags from one cell to another. Every step acts like a user, through the keyboard, the ribbon, and the mouse, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/shortcuts/ctrl-period-bulleted-list.json --checks tools/rooster/scenarios/shortcuts/_checks/ctrl-period-bulleted-list.json
yarn rooster key ControlOrMeta+Slash   # Ctrl+Slash, or Cmd+Slash on a Mac
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/shortcuts/`](../../../../tools/rooster/scenarios/shortcuts/)); each clicks the Text tab and the editor and types "Bring a warm hat" unless it says otherwise:

-   `ctrl-period-bulleted-list`: presses Ctrl+Period.
-   `ctrl-slash-numbered-list`: presses Ctrl+Slash.
-   `ctrl-period-after-four-spaces`: types four spaces before the line, then presses Ctrl+Period (#3099).
-   `ctrl-slash-in-empty-table-cells`: inserts a 2x2 table from the Table tab, drags across the empty A1 and B1, presses Ctrl+Slash, clicks B2 and then A1, and types "One" (#3262).
-   `alt-shift-right-nests-item`: types "One", presses Ctrl+Slash and Enter, types "Two", moves the caret to its start with ArrowLeft, and presses Alt+Shift+ArrowRight.
-   `alt-shift-left-outdents-item`: the same, then presses Alt+Shift+ArrowLeft.
-   `alt-shift-right-at-end-of-item`: the same as `alt-shift-right-nests-item`, but presses Alt+Shift+ArrowRight with the caret at the end of "Two".
-   `ctrl-shift-period-grows-font`: selects "warm", sets it to 28 from Font size, then presses Ctrl+Shift+Period.
-   `alt-backspace-undoes`: selects "hat", presses Ctrl+B and Alt+Backspace, then ArrowRight and Enter.
-   `ctrl-alt-b-does-nothing`: selects "hat" and presses Ctrl+Alt+B.
-   `shortcut-plugin-off`: clears Shortcut under Editor Options, Plugins, first, then types the line, presses Ctrl+Period, selects "hat", and presses Ctrl+B.

They aren't in the default `diff`, like the table scenarios. For any change to the Shortcut plugin, or to a command it runs, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/shortcuts
```

Useful checks for shortcuts (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `list`, for each item's `level`, `listType`, and `markerText`, such as `•` or `1.`.
-   `css` on `ul` or `ol`, for `marginTop`, `marginBottom`, and `marginLeft`.
-   `css` with `"effective": true` and `piece`, for what one part of the text shows, such as `fontWeight` or `fontSize`.
-   `dom` on `li` with a `count`, and `text` and `table`.
-   `undo` and `noPageErrors`.

rooster drives Edge on Windows, so these need a person, on the public demo:

-   **The Mac keys.** On a Mac, select a word and press Cmd+B, Cmd+I, and Cmd+U: it turns bold, italic, and underlined, as with Ctrl on Windows. Press Cmd+Z to undo and Cmd+Shift+Z to redo; Cmd+Y doesn't redo. Control+B doesn't bold, since on a Mac only Cmd fires a shortcut. Option+Shift+ArrowRight at the start of a list item doesn't nest it, and Option+Delete doesn't undo: it deletes, which is the [typing](typing.md) area. For Cmd+Space, first turn off Spotlight's shortcut (System Settings → Keyboard → Keyboard Shortcuts → Spotlight); then Cmd+Space clears the selected text's format.
-   **The announcements.** Turn on Narrator on Windows or VoiceOver on a Mac, select a word, and press Ctrl+B (Cmd+B on a Mac): it says "Bold On", and pressing it again says "Bold Off". Clicking the ribbon's Bold makes no announcement of its own. Without a screen reader, open DevTools and find the editor's 1px `<div aria-live="assertive">` in `<body>`: its text changes to each announcement.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11, and harness tree `82465d1` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/shortcuts/_checks/), with the same name and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/shortcuts/ctrl-period-after-four-spaces.json --checks tools/rooster/scenarios/shortcuts/_checks/ctrl-period-after-four-spaces.json --base 2da7000 --candidate 16ba94c
```

-   #3099 (`2da7000` → `16ba94c`): in `ctrl-period-after-four-spaces`, the base makes a bullet with no indent (`margin-left: 0px` on the list), and the fix turns the four spaces into a 40px indent. Both builds make the bullet. Checks read text with its spaces collapsed, so they can't see whether the four spaces are still in the item; the indent tells the builds apart.
-   #3262 (`0422ebf` → `0ce22e3`): in `ctrl-slash-in-empty-table-cells`, the base leaves the two empty cells as they were, with no list, and the fix numbers them 1. and 2. Both builds then type "One" in A1 and keep the house rules.

These July 2025 and January 2026 builds predate the DevTools hook (#3455), so these proofs check the DOM only. The plugin's own changes are from April 2024 and earlier, which rooster can't build, such as #2607, which added Ctrl+Shift+Z on Windows, or they're about keys a person presses on a Mac (#2834, which turned on Cmd+Space, for people who turn Spotlight's shortcut off), or announcements outside the editor (#3194), which checks couldn't read before `"page": true`. So the calibrations are fixes to the commands the keys run, reached through the keys.

On `265593d`, with the same harness tree, browser, and OS, all 11 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`) and kept the house rules: no page errors, and one Ctrl+Z undid the last change. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/shortcuts`, found no differences.

Each check says where its expectation comes from: `map` when a test below asserts that exact case, `report` when a bug report or a fix's own PR description expects it (each checks file's `about` says which), and `assumption` for the rest. Everything that isn't `map` is under Needs maintainer confirmation.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/shortcut/` unless a full path is given; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `shortcut`. None of the tests cited here are Chrome-only.

-   Each key calls its command, on Windows and on a Mac. `ShortcutPluginTest.ts`, one test per key under "Windows" and "Mac", such as "bold", "bullet list", and "increase font". On a Mac, Alt+Backspace and Cmd+Y fire nothing ("undo 2" and "redo 1" under "Mac"), and Cmd+Shift+Z redoes ("redo 2"). ✅ on `265593d` on Windows for Ctrl+Period, Ctrl+Slash, Ctrl+Shift+Period, Ctrl+Z, Alt+Backspace, and Alt+Shift+ArrowRight and ArrowLeft. Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Space, and Ctrl+Shift+Comma are ✅ on their areas' pages, on `3dafc3a`, and [undo-redo](undo-redo.md) checks Ctrl+Y and Ctrl+Shift+Z.
-   A key that isn't a shortcut runs nothing. `ShortcutPluginTest.ts` "not a shortcut", under "Windows" and "Mac".
-   Ctrl+B, Ctrl+I, and Ctrl+U ask for an announcement. `shortcutsTest.ts` "should call toggleBold with announceFormatChange when onClick is executed", and the same for italic and underline; `packages/roosterjs-content-model-api/test/publicApi/segment/toggleBoldTest.ts` "with announceFormatChange option" and "no announce when option is not provided". Not checked with rooster: the announcement is outside the editor.
-   Ctrl+Period turns a line into a bullet and Ctrl+Slash into an item numbered 1, and both keep the list's margins. `packages/roosterjs-content-model-api/test/publicApi/list/toggleBulletTest.ts` "toggleBullet" and, next to it, `toggleNumberingTest.ts` "toggleNumbering" (`removeMargins` false); `packages/roosterjs-content-model-api/test/modelApi/list/setListTypeTest.ts` "Group with single paragraph selection", which leaves a numbered item's margins unset where "Group with single paragraph selection remove margins" sets them to 0px, and "turn on list on indented paragraph", which leaves a bulleted one's unset. ✅ on `265593d`: the browser's own margin for a list, 14px, above and below.
-   A new list item whose text starts with four spaces loses them, and its list gets a 40px indent. `packages/roosterjs-content-model-api/test/modelApi/common/adjustIndentationTest.ts` "should adjust indentation for list item with regular spaces" and "...with non-breaking spaces" (#3099); Edge types the four as non-breaking and regular spaces in turn. ✅ on `265593d`.
-   With two empty table cells selected, numbering turns each cell's empty line into a numbered item. `setListTypeTest.ts` "turn on list for multiple empty paragraphs inside table cells" (#3262). ✅ on `265593d`.
-   From the start of a list item that isn't its list's first, Alt+Shift+ArrowRight nests it one level deeper; from the end of its text, it does nothing. `utils/setShortcutIndentationCommandTest.ts` "indent" and "should not indent"; `packages/roosterjs-content-model-api/test/modelApi/block/setModelIndentationTest.ts` "Indent, no style to follow". ✅ on `265593d`.
-   Ctrl+Shift+Period grows 28pt to 36pt. `packages/roosterjs-content-model-api/test/publicApi/segment/changeFontSizeTest.ts` "increase pt 3". ✅ on `265593d`.
-   Alt+Backspace undoes, like Ctrl+Z, on Windows and Linux. `ShortcutPluginTest.ts` "undo 1" and "undo 2"; `packages/roosterjs-content-model-core/test/command/undo/undoTest.ts` "Has snapshot to undo". ✅ on `265593d`, for bold on a word, in `alt-backspace-undoes`. What an undo or a redo puts back is [undo-redo](undo-redo.md).

One Ctrl+Z undoes each change. That's the map's house rule, not a test's, and it held in every scenario.

Needs maintainer confirmation:

-   **Ctrl+Alt+B does nothing** (`ctrl-alt-b-does-nothing`; Cmd+Option+B on a Mac). `matchShortcut` leaves out a Ctrl shortcut while Alt is held, which also keeps AltGr characters, which Windows reports with Ctrl and Alt held, from firing one. No test presses an extra modifier.
-   **With the Shortcut plugin off, Ctrl+B still bolds the selection,** through Edge's own editing command for Ctrl+B, outside the Content Model: the editor reports no content change, and the next Ctrl+Z is Edge's own undo too (`shortcut-plugin-off`). Ctrl+Period does nothing. Seen with rooster on `265593d`, outside the scenarios: Edge's own Ctrl+I, Ctrl+U, and Ctrl+Y act the same way, Alt+Backspace deletes the selection as a Backspace, and Ctrl+Slash, Ctrl+Shift+Period and Comma, and Alt+Shift+ArrowRight do nothing. Whether a host that leaves the plugin out should get the browser's own Ctrl+B, Ctrl+I, and Ctrl+U is a question for the maintainers; no test covers an editor without the plugin.
-   **Alt+Shift+ArrowLeft at the start of a nested item takes the level back off** (`alt-shift-left-outdents-item`). `setShortcutIndentationCommandTest.ts` tests only indent, and `setModelIndentationTest.ts` "Group with selected multiple level list item" outdents a lone two-level item with its text selected, not a nested second item from a caret.
-   **The second of two numbered empty cells shows 2.** (`ctrl-slash-in-empty-table-cells`): the cells share one list, as #3262's own description asks ("When apply multiple lists in a table, keep them in the same list chain"). The test asserts that neither cell restarts the numbering, not what it shows. That the table stays 2x2 there (`table-kept`) is an assumption that guards the setup.
-   Expected results in Safari, Firefox, Android, and iOS, and with Cmd on a Mac.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   rooster drives Edge on the machine it runs on, and the editor decides it's on a Mac from the browser, so on Windows rooster can't check the Mac keys: it presses Ctrl, and the Mac-only and non-Mac rules follow Windows. Scenarios press shortcuts as `ControlOrMeta`, Playwright's name for Ctrl, or Cmd on a Mac, so they'd press the right key there. macOS isn't checked.
-   The steps have only run on Windows 11. They move the caret with ArrowLeft and ArrowRight and select with Shift+ArrowLeft, which move the same way everywhere, not Ctrl+ArrowRight, which stops at the start of the next word on Windows but at the end of the current one on Linux. On macOS, Playwright replays Home and End as the Mac commands `scrollToBeginningOfDocument:` and `scrollToEndOfDocument:`, which don't move the caret, so no step uses them. Playwright also sends Enter there with no editing command of its own, but the demo's Edit plugin splits the line itself when Enter goes down (`plugins/edit/keyboardEnter.ts`), so the scenarios' Enter doesn't need one. Alt+Shift+ArrowRight and ArrowLeft and Alt+Backspace aren't Mac shortcuts, so four scenarios are for Windows and Linux: the three Alt+Shift+Arrow ones and `alt-backspace-undoes`.
-   rooster's undo check doesn't know Alt+Backspace undoes, so it can't tell what one more Ctrl+Z should take back right after it. `alt-backspace-undoes` ends with ArrowRight and Enter, and the house rule's Ctrl+Z undoes the Enter.
-   With the Shortcut plugin off, Edge's own Ctrl+B looks the same as the plugin's on screen, a `<b>` around the word, but it skips the Content Model and its undo snapshots. Compare the step's report: the plugin's Ctrl+B reports "content changed: Format", and Edge's reports none.
-   Ctrl+Period and Ctrl+Slash keep the list's margins, where the ribbon's buttons take them away, so a list made with the keys sits 14px further from the lines around it. Compare lists by their items, not their position.
-   Alt+Shift+ArrowRight on a list's first item moves the whole list right instead of nesting it, like Increase indent (see [lists](lists.md)). The scenarios press it on the second item.
-   After a paste, the "(Ctrl)" paste options button shows, and Ctrl opens its options, even in a shortcut such as Ctrl+B (see [`SKILL.md`](../SKILL.md#drive)). Press Escape before a shortcut.
-   Editor Options steps come first in a scenario, since each option click re-creates the editor. The Shortcut checkbox is `#shortcut`, under a Plugins section that starts closed.
