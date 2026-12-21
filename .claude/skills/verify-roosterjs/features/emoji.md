# Emoji

A user types `:` and the start of a word, and an emoji picker pops up under the caret with matching emoji. Left and Right move its highlight, and Enter or a click picks; the pick replaces the `:` and the word with the emoji. The last item, More (…), opens a full picker with a search box and family tabs. Escape, or a click outside the popup, closes it. The emoji plugin (`createEmojiPlugin` in `react/emoji/`) is a handler on the picker area's `PickerPlugin` since #3420, and the demo turns it on in Editor Options. Separately, the demo's custom replacements turn `;)`, `<3`, and a few more into emoji as you type; that's the custom-replace area.

Status: 🟢 completed. 12 scenarios pass their checks with rooster on `3dafc3a` (2026-12-17), a merge of `master` at `11d5a33` whose demo build is byte-for-byte the same as master's. Since the emoji code came back as `roosterjs-react` (#2689, June 2024), its only fix is #2918, a Fluent UI upgrade after the old icon font files were taken down, which shows in the full picker's family tabs, outside the editor where checks can't read. #3420 is a port: its issue, #1053, asked to move the plugin onto `PickerPlugin`. It changed what a person sees, though, and checks on one scenario caught that change on the commit before it (see [Driving it with rooster](#driving-it-with-rooster)). `roosterjs-react` has no tests, so most expected results here need maintainer confirmation. Still unchecked: typing in the full picker's search box, its family tabs and status bar, Up and Down in the full picker, Tab, hovering, a click in the editor to close it, right-to-left text, dark mode, and browsers other than Edge. Paths use the code roots from the [map index](README.md#areas).

## Sub-features

The plugin (`react/emoji/plugin/createEmojiPlugin.ts`) builds `PickerPlugin(':', handler)`, so the picker area's rules for opening, following the query, keys, and closing apply. Its list runs in both directions (`both`):

-   **Opening**: `:` at the start of a paragraph, or after whitespace or one of `isPunctuation`'s marks, opens a popup under the caret (`react/emoji/components/showEmojiCallout.tsx`, a Fluent UI `Callout`). The quick picker is one row: five emoji and More (…), with a tooltip naming the highlighted one (`react/emoji/components/EmojiPane.tsx`). On opening, the plugin runs the search for `:` alone, which matches every emoji that has keywords, so the row is the first five of the People family, starting with Grinning face with smiling eyes (see Gotchas).
-   **Searching**: as you type, the plugin passes the text from `:` to the caret to the pane, which searches it (`react/emoji/utils/searchEmojis.ts`). An emoji whose shortcut matches comes first, such as Smiling face with smiling eyes for `:)`; then emoji whose keywords (`react/emoji/type/EmojiStrings.ts`) have a word that starts with the query, whole words first. The quick picker shows the first five results and More.
-   **Keys**: Left and Right move the highlight by one (swapped in right-to-left text) and stop at the ends. Up and Down move by a row of seven, so in the one-row quick picker they do nothing. Enter and Tab pick the highlighted emoji, and Escape closes the picker. PageUp, PageDown, Home, and End reach the handler, which ignores them.
-   **Mouse**: each emoji is a button named by its description, such as "Red heart"; hovering one highlights it, and a click picks it. More's name is "More".
-   **More**: Enter or a click on More opens the full picker in the same popup, without changing the editor: a search box, the seven family tabs (People, Nature, Activities, Food, Travel, Symbols, and Objects), the emoji grid, and a status bar (`EmojiNavBar.tsx` and `EmojiStatusBar.tsx` in `react/emoji/components/`).
-   **Inserting**: a pick replaces the text from `:` to the caret with the emoji's text, puts the caret after it, lets Backspace right after undo it (`canUndoByBackspace`), and closes the picker (`insertEmoji` in `createEmojiPlugin.ts`, through `replaceQueryString` in `plugins/picker/PickerHelperImpl.ts`).
-   **Closing**: Escape, a click in the editor (`PickerPlugin`'s mouse-up), or a click anywhere outside the popup (the `Callout`'s `onDismiss`).

In the demo:

-   Editor Options → Plugins → Emoji turns the plugin on and off; it's on by default (`controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`, and `pluginList.emoji` in `controlsV2/mainPane/MainPane.tsx`). Changing it recreates the editor.
-   Editor Options → Plugins → Custom Replace (on by default) runs the demo's replacements (`emojiReplacements` in `controlsV2/sidePane/editorOptions/getReplacements.ts`; the custom-replace area): `;)` and `;-)` become 😉, `;P` and `;-P` become 😜, `<3` becomes ❤️, `</3` becomes 💔, `;*` and `;-*` become 😘, and `B)` and `B-)` become 😎. None of them starts with `:`, so none opens the picker, and `:)` isn't one of them, so the picker's shortcut search handles it.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type `:` at the start of a line or after a space. A row of five emoji and … pops up under the caret, with the first one's name in a tooltip.
3. Keep typing a word, such as `heart`, and the row shows matching emoji: Red heart, then Yellow, Green, Blue, and Purple heart.
4. Press Left or Right to move the highlight, then Enter to pick; or click an emoji. The emoji replaces `:heart`, and the caret goes after it.
5. Click …, or move to it and press Enter, for every emoji, in family tabs, with a search box.
6. To close the picker without picking, press Escape, or click outside it.
7. Backspace right after a pick brings back `:heart`, and so does Ctrl+Z.
8. To turn the picker off, click **Show side pane**, then **Editor Options**, open **Plugins**, and clear **Emoji**.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives the emoji picker with scenarios: JSON files of steps a user takes, played with `play`. The steps click in the editor, type, press keys, and click emoji in the popup by their names; one clicks the Text tab and Bold, and one clears Emoji in Editor Options. Every step acts like a user, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/emoji/pick-with-enter.json --checks tools/rooster/scenarios/emoji/_checks/pick-with-enter.json
yarn rooster key Space : h e a r t         # types " :heart" after the pick, so the picker opens again
yarn rooster click --label "Green heart"   # an emoji in the popup, by its name
yarn rooster screenshot            # the whole page, popups too when one is open
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/emoji/`](../../../../tools/rooster/scenarios/emoji/)); each clicks in the editor and types `Hi :` and maybe a word first:

-   `pick-with-enter`: types `Hi :heart`, then picks the first result, Red heart, with Enter.
-   `arrow-right-then-enter`: presses Right, then Enter, which picks Yellow heart.
-   `click-an-emoji`: clicks Green heart.
-   `escape-then-enter`: closes the picker with Escape, then presses Enter.
-   `click-ribbon-then-enter`: clicks the Text tab and Bold while the picker is open, then presses Enter.
-   `backspace-after-pick`: picks, presses Backspace, then Enter.
-   `more-then-click-an-emoji`: types `Hi :`, clicks More, then clicks Smiling face with sunglasses in the full picker.
-   `colon-paren-shortcut`: types `Hi :)`, then presses Enter.
-   `colon-then-enter`: types `Hi :`, then presses Enter.
-   `type-past-a-space-then-enter`: types `Hi :sm there`, then presses Enter.
-   `colon-after-an-emoji-then-enter`: types `Hi ❤:heart`, with the heart typed as text, then presses Enter.
-   `emoji-option-off-then-enter`: clears Emoji in Editor Options first, then types `Hi :` and presses Enter.

Like the tables scenarios, they aren't in the default `diff`, which plays `tools/rooster/samples/`. For any change to the emoji picker, compare them. For now, `diff` stops on the five that leave an emoji outside the Basic Multilingual Plane in the editor (see Gotchas), so copy the other seven to a folder under `.personal/`, such as `.personal/emoji-diff/`, and compare that folder:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples .personal/emoji-diff
```

Then `run` each of the five on both builds, each into a new or empty `--out` folder, and compare the two runs' `editor.html` and `content-model.json`:

```
yarn rooster run --sample tools/rooster/scenarios/emoji/<scenario>.json --checks tools/rooster/scenarios/emoji/_checks/<scenario>.json --sha <merge-base> --out .personal/emoji-base/<scenario>
yarn rooster run --sample tools/rooster/scenarios/emoji/<scenario>.json --checks tools/rooster/scenarios/emoji/_checks/<scenario>.json --sha <head> --out .personal/emoji-head/<scenario>
```

The popup is outside the editor, and checks only read inside it (see Gotchas), so the checks read what a pick or a key leaves in the editor: `text` for the editor's text, `model` with a `where` such as `{ "blockType": "Paragraph" }` and a `count` for whether Enter started a new line, `undo`, and `noPageErrors`. There's no kept case for emoji.

#3420's change, proven with `verify --sample <scenario> --checks <file>` on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `006cb4c`. The checks are in [`_checks/`](../../../../tools/rooster/scenarios/emoji/_checks/), with the same name as the scenario:

```
yarn rooster verify --sample tools/rooster/scenarios/emoji/pick-with-enter.json --checks tools/rooster/scenarios/emoji/_checks/pick-with-enter.json --base bce78de --candidate 7b6eb3e
```

-   #3420 (`bce78de` → `7b6eb3e`): in `pick-with-enter`, the base starts a new line on Enter and leaves `:heart`, because the old plugin's Enter came after the Edit plugin's; the port picks Red heart, since `PickerPlugin` takes Enter first. #3420 is a port, not a fix, so this proves the checks can see the difference, not that a bug was fixed.

Both builds also kept the house rules: no page errors, and one Ctrl+Z undid the last change.

On `3dafc3a`, with the same browser and harness tree, all 12 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`), and every one kept the house rules. Three of them hold a question for maintainers in a second checks file, whose basis is an assumption and which fails on master on purpose: `colon-then-enter-common-emoji.json`, `type-past-a-space-then-enter-new-line.json`, and `colon-after-an-emoji-then-enter-picks.json` (see Gotchas). The second one passes on `bce78de`, before #3420. `diff` of `3dafc3a` against itself found no differences in the seven scenarios it can compare. It stops on the other five (see Gotchas), but it saves each side's HTML, text, Content Model, and styles first, and for those five, both sides' files were identical.

For what the scenarios don't cover yet, such as typing in the full picker's search box or its family tabs, use the demo by hand, and take a full-page screenshot to show the popup.

An emoji bug's PR gives its starting content as a scenario (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)): it adds the scenario to `tools/rooster/scenarios/emoji/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the steps out as what a person types and clicks on the public demo and on the PR's preview, such as: a click in the editor, `Hi :heart`, Right, Enter.

What the RoosterJS team expects, as asserted by existing tests. `roosterjs-react` has no tests, so these are `PickerPlugin`'s, with a mock handler, and the editor's undo; test files are in `packages/roosterjs-content-model-plugins/test/picker/` unless noted:

-   In a list that runs both ways, Left reaches the handler as `previous` and Right as `next`, and Up and Down as `previousRow` and `nextRow`. `PickerPluginTest.ts` "Suggesting: both, LTR". ✅ on `3dafc3a`: Right, then Enter, picked the second result.
-   Enter calls the handler's `onSelect` and prevents Enter's default, and Escape calls its `onClosePicker`. `PickerPluginTest.ts` "Suggesting: ENTER" and "Suggesting: ESCAPE". ✅ on `3dafc3a`.
-   A pick replaces the text from the trigger to the caret, and the caret ends after it. `PickerHelperImplTest.ts` "Has trigger character"; `packages/roosterjs-content-model-dom/test/modelApi/editing/mergeModelTest.ts` "para to para with text selection, with format". The emoji handler picks that way (`insertEmoji` in `createEmojiPlugin.ts`, through `replaceQueryString`). ✅ on `3dafc3a`: `:heart` and `:` were gone, and the caret was right after the emoji.
-   Backspace right after a pick undoes it when the handler asks for that, and the emoji handler does (`insertEmoji`). `replaceQueryString` then sets `canUndoByBackspace` (`PickerHelperImplTest.ts` "Has trigger character"), the change records where a Backspace can undo it (`packages/roosterjs-content-model-core/test/coreApi/formatContentModel/formatContentModelTest.ts` "trigger addUndoSnapshot when has canUndoByBackspace and has valid range selection"), and a Backspace there undoes it (`packages/roosterjs-content-model-core/test/corePlugin/undo/UndoPluginTest.ts` "KeyDown event, Backspace, no ALT key, no CTRL key: undo auto complete"). ✅ on `3dafc3a`: `:heart` came back.
-   One Ctrl+Z undoes each of these changes. That's the map's house rule; no test asserts it for emoji. It held in every scenario.

The scenarios that pick with Enter also rest on `PickerPlugin` taking Enter ahead of the Edit plugin, which no test asserts, so their `enter-picks-instead-of-a-new-line` checks are assumptions, and their `map` checks assume it too.

Needs maintainer confirmation:

-   That Enter picks instead of starting a new line. While the picker is open, `PickerPlugin` claims Enter (`willHandleEventExclusively`) ahead of the Edit plugin, which comes first in the demo's plugin list, but its test of that tries only ArrowUp and a letter. Before #3420, Enter started a new line. Seen on `3dafc3a`.
-   Which emoji the quick picker starts with: the five common emoji, as before #3420, or the People family's first five, as on master (see Gotchas).
-   Whether a space should close the picker, as it did before #3420 (see Gotchas).
-   Whether a `:` typed right after an emoji should open the picker, as it did before #3420 (see Gotchas).
-   Which emoji a search puts first: the shortcut match, then whole-word keyword matches, then the rest (`searchEmojis.ts`). Seen on `3dafc3a` for `:heart` and `:)`.
-   That a click picks, More opens the full picker, a click outside the popup closes it, and Escape leaves the text you typed, so Enter then starts a new line. Seen on `3dafc3a`.
-   That Up and Down do nothing in the quick picker, and Right stops at More.
-   Whether "Red heart" should insert U+2764 alone, which Edge on Windows draws as a black heart (see Gotchas).
-   Expected results in Safari, Firefox, Android, iOS, and with an IME.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   `roosterjs-react` has no tests, so nothing but the picker's and undo's tests says what correct is for emoji.
-   The popup isn't in the editor: Fluent UI draws it outside, as a `Callout`. rooster's checks only read inside the editor, so they can't see the row, the highlight, the tooltip, or whether the picker is open. A step can click an emoji by its name, which is its `aria-label` (`{ "click": { "label": "Green heart" } }`), and `yarn rooster screenshot` without `--selector` shows the popup.
-   The quick picker doesn't start with the five common emoji. `CommonEmojis` in `react/emoji/utils/emojiList.ts` lists Smiling face with smiling eyes, Winking face, Red heart, Disappointed face, and Smiling face with open mouth, and before #3420 they were the first row after `:`. Since #3420, the plugin's `onTrigger` runs the search for `:` right away, and an empty search after the colon matches every emoji with keywords, so the row is Grinning face with smiling eyes, Face with tears of joy, Smiling face with open mouth, Smiling face with open mouth and smiling eyes, and Smiling face with open mouth and cold sweat. Needs maintainer confirmation; `_checks/colon-then-enter-common-emoji.json` assumes the common emoji come first, and fails on master on purpose.
-   A space doesn't close the picker. Before #3420, the plugin searched only the word before the caret, so a space closed it. Since #3420, `PickerPlugin` keeps the text from `:` to the caret, spaces included, and the emoji handler doesn't stop at a space, so after `Hi :sm there` the quick picker holds only More, and Enter opens the full picker on that search instead of starting a new line. It also puts the focus in the full picker's search box, so what you type next goes there, not into the editor. Needs maintainer confirmation; `_checks/type-past-a-space-then-enter-new-line.json` assumes a space closes it, fails on master, and passes on `bce78de`.
-   A `:` typed right after an emoji doesn't open the picker. Before #3420, the plugin allowed that on purpose (`EMOJI_BEFORE_COLON_REGEX`, "to allow contextual search immediately following an emoji"): on `bce78de`, `Hi ❤:heart`, with the heart typed as text, shows the hearts (after a heart picked with a click, it didn't). Since #3420, `PickerPlugin` opens only when the character before `:` is nothing, whitespace, or one of `isPunctuation`'s marks, so nothing opens, and Enter starts a new line. Needs maintainer confirmation; `_checks/colon-after-an-emoji-then-enter-picks.json` assumes it should open, and fails on master on purpose.
-   On `bce78de`, just before #3420, Enter in the demo's emoji picker started a new line and closed the picker, because the Edit plugin, earlier in the demo's plugin list, handled Enter first. So a scenario that picks with Enter fails there.
-   "Red heart" inserts U+2764 with no variation selector, which Edge on Windows draws as a black, text-style heart, in the picker and in the editor. The demo's `<3` replacement inserts U+2764 U+FE0F, which draws as a red emoji. A `text` check tells them apart.
-   `;)` and the demo's other replacements belong to the custom-replace area: they don't open the picker, and Editor Options → Plugins → Custom Replace turns them off. `:)` opens the picker, whose shortcut search puts Smiling face with smiling eyes first.
-   Editor Options steps come first in a scenario, since each option click recreates the editor. The plugin checkboxes have ids, such as `#emoji` and `#customReplace`, under a Plugins section that starts closed; open it with `{ "click": { "text": "Plugins", "nth": 0 } }`. `play` reloads the demo, which brings back the default options.
-   Backspace right after a pick is itself an undo. One more Ctrl+Z right after it goes further back than the Backspace, so rooster's undo check would fail on a correct build. `backspace-after-pick` ends with an Enter for that reason.
-   Enter on More opens the full picker without changing the editor (after `Hi :sm there`, More is all the quick picker holds), and when its search box has text, the focus moves into it. So a scenario that ends there has nothing for the undo check to undo but the typing before it, and the check works only because rooster's `undo` focuses the editor before it presses Ctrl+Z; a person would have to click in the editor, which closes the picker.
-   `yarn rooster diff` stops on a scenario that leaves an emoji outside the Basic Multilingual Plane in the editor, which is most emoji, such as 💛 or 😊; ❤ (U+2764) is inside it. Its text comparison (`diffTextRuns` in `tools/rooster/lib/diff.js`) counts a word's UTF-16 units but stores its characters by code point, so it reads past the word and throws `TypeError: Cannot read properties of undefined (reading 'run')`. Then it doesn't exit: it waits with both browsers open, so stop it with Ctrl+C, or from a script, by its process id. Five scenarios here do that: `arrow-right-then-enter`, `click-an-emoji`, `more-then-click-an-emoji`, `colon-paren-shortcut`, and `colon-then-enter`. Until rooster handles it, compare the other seven with `diff` and those five with `run`, as [Driving it with rooster](#driving-it-with-rooster) shows; `diff` also saves each side's evidence before it stops, so their files can be compared directly. `run` and `verify` aren't affected.
-   The steps ran on Windows, and macOS isn't checked. On a Mac, Playwright 1.65.1 sends some keys to Edge and Chrome with a Mac editing command: its `macEditingCommands`, minus any `insert…` command (`chromium/crInput.ts`). For the keys these scenarios press, that's Right as `moveRight`, Backspace as `deleteBackward`, and Escape as `cancelOperation`; Enter gets none. What the picker does with those there isn't checked.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard.
