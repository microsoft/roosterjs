# Picker

A user types a trigger character, such as `@`, and a picker pops up under the caret with suggestions for what they type next. The arrow keys move its highlight, Enter or Tab picks, and Escape or a click in the editor closes it; a pick replaces the trigger and what was typed after it with what the picker inserts. RoosterJS provides the plugin, `PickerPlugin`, but no picker UI: the host gives it a handler that draws the popup and decides what to list and insert. The demo has one sample handler, an `@` picker that lists five made-up items and inserts a read-only mention. The emoji picker runs on the same plugin, but it's its own area, `emoji`.

Status: 🟢 completed. 13 scenarios pass their checks with rooster on `3dafc3a` (2026-12-17), a merge of `master` at `11d5a33` whose demo build is byte-for-byte the same as master's, and checks on one of them caught a fixed bug on the commit before its fix, #2996 (see [Driving it with rooster](#driving-it-with-rooster)). The picker's own code has had no fix a person can see since it came to the Content Model (#2569, April 2024), so #2996 fixed entity code that a person reached by picking a mention. Still unchecked: Home, End, PageUp, and PageDown in the picker; pickers with a horizontal or two-way list, other than the emoji picker; right-to-left text; a picker in a table cell or after a link; a trigger typed with an IME or pasted; touch; and browsers other than Edge. Expected results come from existing tests or, where the page says so, a fix's own description; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

`PickerPlugin` (`plugins/picker/PickerPlugin.ts`) is built with a trigger character and a `PickerHandler` (`plugins/picker/PickerHandler.ts`), and calls the handler as the user types:

-   **Opening**: an `input` event that inserts the trigger character opens it, if the character before the trigger is nothing, whitespace, or one of `isPunctuation`'s marks (`. , ? ! : " ( ) [ ] \ /`, in `dom/domUtils/stringUtil.ts`). It calls the handler's `onTrigger` with the trigger and the caret's position, and the handler returns the direction its list runs in (`vertical`, `horizontal`, or `both`), or null to stay closed.
-   **Following the query**: while it's open, each `input` and `contentChanged` reads the text from the last trigger to the caret (`plugins/picker/getQueryString.ts`) and passes it to `onQueryStringChanged`, as long as that text only grew or shrank at its end; anything else closes the picker. A `contentChanged` from `SetContent` closes it too.
-   **Keys**: while it's open, the plugin takes the cursor keys, Enter, Tab, and Escape before other plugins (`willHandleEventExclusively`) and prevents their default. Up and Down (a vertical list), Left and Right (horizontal, swapped in right-to-left text), all four (both, where Up and Down move by row), PageUp and PageDown, and Home and End (with Ctrl, or Cmd on a Mac, for the very first or last) call `onSelectionChanged`. Enter and Tab call `onSelect`, and Escape closes the picker.
-   **A mouse-up in the editor** closes it.
-   **Inserting**: the handler calls `replaceQueryString` (`plugins/picker/PickerHelperImpl.ts`), which replaces the text from the trigger to the caret with a Content Model through `mergeModel`, so the caret ends after it, and can let Backspace right after undo it (`canUndoByBackspace`). Then the handler calls `closePicker`.

The demo's sample `@` picker (`controlsV2/plugins/SamplePickerPlugin.tsx`) is always on; Editor Options doesn't list it:

-   It opens on `@` with a vertical list in a Fluent UI `Callout` at the caret (`getDOMInsertPointRect` in `dom/domUtils/selection/getDOMInsertPointRect.ts`), drawn through `UIUtilities.renderComponent` from `react/`.
-   It lists five items, "_query_ item 1" to "_query_ item 5", where _query_ is what you typed after `@`, and highlights the first in blue. Down and Up move the highlight and wrap around; Home and PageUp go to the first item, and End and PageDown to the last.
-   Enter or Tab inserts the highlighted item as a read-only inline entity of type `TEST_ENTITY`: an underlined blue span reading `@` and the item, with `canUndoByBackspace`, as a content change from `SamplePicker`.
-   It closes itself once the query is longer than 100 characters or has four spaces in it, which is when you start a fifth word.
-   Its items have no click handler, so you can't pick one with the mouse, and its popup has no dismiss handler, so a click outside the editor leaves it open (see Gotchas).

Around a picked mention, entity code takes over. The editor wraps an inline entity in zero-width delimiter spans and keeps typed text out of the entity (`preventTypeInDelimiter`), both in `core/corePlugin/entity/entityDelimiterUtils.ts`. Since #3046, Enter next to it goes to the Edit plugin's Enter, which handles a paragraph with an entity through the Content Model (`plugins/edit/keyboardEnter.ts`). The delimiter code's own Enter handling, `handleEnterInlineEntity` (#2996), is no longer reached: its key handler passes only single-character keys on to it. One Left or Right moves the caret past the mention (`core/corePlugin/entity/adjustSelectionAroundEntity.ts`, #2581). Backspace right after a pick undoes it when the handler asks for that, as the sample does (`core/corePlugin/undo/UndoPlugin.ts`, with `canUndoAutoComplete` in `SnapshotsManagerImpl.ts`).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type `@` at the start of a line or after a space, then a few letters, such as `Hi @ab`. A list pops up under the caret, "ab item 1" to "ab item 5", with the first one highlighted in blue.
3. Keep typing, or press Backspace, and the items follow what you typed. When you start a fifth word, the list closes.
4. Press Down to move the highlight (Up moves it back, and both wrap around), then Enter or Tab to pick. After one Down, the `@ab` you typed becomes an underlined blue "@ab item 2" that you can't edit, and the caret goes after it.
5. To close the list without picking, press Escape or click in the editor.
6. Backspace right after a pick brings back `@ab`, and so does Ctrl+Z.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives the picker with scenarios: JSON files of steps a user takes, played with `play`. The steps click in the editor, type, and press keys; one clicks Numbered List on the ribbon, and one clicks the Text tab and Bold. Every step acts like a user, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/picker/pick-with-enter.json --checks tools/rooster/scenarios/picker/_checks/pick-with-enter.json
yarn rooster screenshot            # the whole page, popups too when one is open
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/picker/`](../../../../tools/rooster/scenarios/picker/)); each clicks in the editor and types `Hi @ab` or a variant first:

-   `pick-with-enter`: picks the first item with Enter.
-   `pick-with-tab`: picks the first item with Tab.
-   `arrow-keys-then-enter`: presses Down, Down, and Up, then Enter, which picks the second item.
-   `type-to-filter`: types `@abcd`, presses Backspace, then picks, so the item is for `@abc`.
-   `pick-then-type`: picks with Enter, then types `, thanks` after the mention.
-   `escape-then-enter`: closes the list with Escape, then presses Enter.
-   `click-in-editor-then-enter`: closes the list with a click in the editor, then presses Enter.
-   `backspace-after-pick`: picks, presses Backspace, then Enter.
-   `fifth-word-closes`: types `@one two three four five`, then presses Enter.
-   `mention-in-numbered-list-then-enter`: clicks Numbered List first, picks a mention, presses Enter, and types `Next`.
-   `arrow-left-past-mention`: picks, presses Left once, and types `X`.
-   `plus-then-at`: types `Hi +@ab`, then presses Enter.
-   `click-ribbon-then-enter`: clicks the Text tab and Bold while the list is open, then presses Enter.

Like the tables scenarios, they aren't in the default `diff`, which plays `tools/rooster/samples/`. For any change to the picker, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/picker
```

The popup is outside the editor, where checks read only with `"page": true` (see Gotchas), so the checks here read what a pick or a key leaves in the editor:

-   `model` with a `path`, such as `blocks[0].segments[1].segmentType` (`Entity`), and a `where`, such as `{ "segmentType": "Entity" }` with a `count`, for what was inserted and where the caret is. The Content Model skips the delimiters around a mention.
-   `text` with `"selector": "._Entity"` for the mention's text, and without a selector for the editor's.
-   `list` with `markerText` for a mention in a list.
-   `undo` and `noPageErrors`.

There's no kept case for the picker.

One fix is proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `006cb4c`. The checks are in [`_checks/`](../../../../tools/rooster/scenarios/picker/_checks/), with the same name as the scenario and the `expectedBaseFailures` the fix names:

```
yarn rooster verify --sample tools/rooster/scenarios/picker/mention-in-numbered-list-then-enter.json --checks tools/rooster/scenarios/picker/_checks/mention-in-numbered-list-then-enter.json --base 41a1662 --candidate 6303477
```

-   #2996 (`41a1662` → `6303477`): in `mention-in-numbered-list-then-enter`, the base does nothing on the Enter right after the mention, so `Next` lands after the mention in item 1; the fix starts item 2, and `Next` goes there. Both builds predate the DevTools hook (#3455), so these checks read the DOM only.

Both builds also kept the house rules: no page errors, and one Ctrl+Z undid the last change.

#2581, one Left past a mention, isn't proven: rooster can't build its commits (`e3cc9e8` and `b69795f`, April 2024), whose demo builds stop on 419 TypeScript errors in the legacy `roosterjs-editor-*` packages, `roosterjs-react`, and the legacy demo (`demo/scripts/controls`). `arrow-left-past-mention` passes on `3dafc3a`, and its checks have no `expectedBaseFailures`.

On `3dafc3a`, with the same browser and harness tree, all 13 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`), and every one kept the house rules. Two of them hold a question for maintainers in a second checks file, whose basis is an assumption and which fails on master on purpose: `plus-then-at-opens-picker.json` and `click-ribbon-then-enter-closes.json` (see Gotchas). `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/picker`, found no differences.

For what the scenarios don't cover yet, such as a right-to-left list or a pasted trigger, use the demo by hand, and take a full-page screenshot to show the popup.

A picker bug's PR gives its starting content as a scenario (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)): it adds the scenario to `tools/rooster/scenarios/picker/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the steps out as what a person types on the public demo and on the PR's preview, such as: a click in the editor, `Hi @ab`, Down, Enter.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/picker/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `test/picker`. None of these tests are Chrome-only. Most of them give `PickerPlugin` a mock handler, so they assert what reaches the handler, not what the editor shows:

-   Typing the trigger as the only text in a paragraph calls the handler's `onTrigger` with the trigger as the query. `PickerPluginTest.ts` "input" › "Not suggesting". ✅ on `3dafc3a` after a space (`Hi @ab`), a case no test covers (see Needs maintainer confirmation).
-   While the picker is open, typing passes the query to `onQueryStringChanged`. `PickerPluginTest.ts` "input" › "Suggesting".
-   In a vertical list, Down reaches the handler as `next` and Up as `previous`, and Left and Right only have their default prevented. `PickerPluginTest.ts` "Suggesting: vertical". ✅ on `3dafc3a` through the sample: Down, Down, Up, then Enter picks the second item.
-   Enter calls `onSelect` and prevents Enter's default. `PickerPluginTest.ts` "Suggesting: ENTER". ✅ on `3dafc3a`.
-   Escape calls the handler's `onClosePicker` and prevents Escape's default, and a mouse-up in the editor calls `onClosePicker` too. `PickerPluginTest.ts` "Suggesting: ESCAPE" and "mouseup" › "Suggesting". ✅ on `3dafc3a`: after either, nothing was picked, and Enter started a new line.
-   A pick replaces the text from the trigger to the caret with what the handler gives, and the caret ends after it. `PickerHelperImplTest.ts` "Has trigger character"; `packages/roosterjs-content-model-dom/test/modelApi/editing/mergeModelTest.ts` "para to para with text selection, with format". ✅ on `3dafc3a`.
-   Backspace right after a pick undoes it when the handler asks for that, as the sample does (`SamplePickerPlugin.tsx`, demo code). `replaceQueryString` then sets `canUndoByBackspace` (`PickerHelperImplTest.ts` "Has trigger character"), the change records where a Backspace can undo it (`packages/roosterjs-content-model-core/test/coreApi/formatContentModel/formatContentModelTest.ts` "trigger addUndoSnapshot when has canUndoByBackspace and has valid range selection"), and a Backspace there undoes it (`packages/roosterjs-content-model-core/test/corePlugin/undo/UndoPluginTest.ts` "KeyDown event, Backspace, no ALT key, no CTRL key: undo auto complete"). ✅ on `3dafc3a`: `@ab` came back.
-   Text typed right after a mention goes after it as plain text, with the caret after that text. `packages/roosterjs-content-model-core/test/corePlugin/entity/entityDelimiterUtilsTest.ts` "preventTypeInDelimiter" › "handle delimiter after entity". ✅ on `3dafc3a`.
-   With the caret on the delimiter right after a mention, one Left puts it before the mention. `packages/roosterjs-content-model-core/test/corePlugin/entity/adjustSelectionAroundEntityTest.ts` "Model has inline entity, selection is on delimiter 2, Left, no shift" (#2581). ✅ on `3dafc3a`.
-   The entity delimiter code leaves an Enter right after an inline entity in a list item to the common Enter handling. `entityDelimiterUtilsTest.ts` "handleEnterInlineEntity" › "handle after entity under list item" (#2996). That this Enter starts the next list item comes from #2996's description, so its checks' basis is `report`. ✅ on `3dafc3a`.
-   One Ctrl+Z undoes each of these changes. That's the map's house rule; no test asserts it for pickers. It held in every scenario.

Every scenario but `plus-then-at` types `@` after a space, so their checks of what the picker does also rest on it opening there, which no test covers.

Needs maintainer confirmation:

-   Tab picks like Enter: the plugin handles them alike, but only Enter is tested. Seen on `3dafc3a`; `pick-with-tab`'s checks are assumptions for that reason.
-   After Escape or a click in the editor closes the picker, the text you typed stays, and Enter starts a new line. Seen on `3dafc3a`; the tests stop at `onClosePicker`.
-   Which characters can come right before the trigger. No test covers `isPunctuation` or the space rule. On `3dafc3a`, `@` opens the picker after a space and after `(`, but not after a letter (`me@ab`) or `+`. Whether `+@` should open it, as the v8 picker does since a customer report (#2783, on the `roosterjsv8` branch, which calls itself a special fix for v8), is a question (see Gotchas).
-   Whether a click outside the editor should close the picker (see Gotchas).
-   Everything the demo's sample decides: its items, the wrap-around, closing after four words, and the mention's look. No test covers the sample.
-   Expected results in Safari, Firefox, Android, iOS, and with an IME.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The popup isn't in the editor: Fluent UI draws it outside, as a `Callout` (on `3dafc3a`, with the list open, a `dom` check finds no `.ms-Callout` in the editor, and a click step finds one on the page). A check with `"page": true` reads it: on `265593d`, after `Hi @ab`, a `text` check on `.ms-Callout` reads "ab item 1 ab item 2 ab item 3 ab item 4 ab item 5". The checks here were written before that, so they don't look at the list, its highlight, or whether it's open. A step can still click anything on the page, and `yarn rooster screenshot` without `--selector` shows the popup. Check what a key or a pick leaves in the editor too, such as which item Enter inserted, or whether Enter started a new line.
-   The sample is demo code. What it lists, its wrap-around, its four-word limit, and the mention's look are the sample's choices, and another host's picker can differ. Check `PickerPlugin`'s own behavior through it, and give checks of the sample's choices the basis `assumption`.
-   You can't pick from the sample's list with the mouse: its items are plain `div`s with no click handler.
-   A click outside the editor doesn't close the sample's picker. `PickerPlugin` closes on a mouse-up in the editor, and the sample's popup has no dismiss handler. So on `3dafc3a`, after `Hi @ab`, a click on the Text tab leaves the list up; Bold puts the focus back in the editor, and Enter then picks "@ab item 1" instead of starting a new line. The emoji picker's popup does close on a click outside it. Needs maintainer confirmation; `_checks/click-ribbon-then-enter-closes.json` assumes it should close, and fails on master on purpose.
-   `@` right after `+` doesn't open the picker: `isPunctuation`'s list has no `+`. The v8 picker opens after `+` since a customer reported that `+@name` didn't work (#2783, on the `roosterjsv8` branch, which calls itself a special fix for v8), and this picker doesn't. Needs maintainer confirmation; `_checks/plus-then-at-opens-picker.json` assumes it should open, and fails on master on purpose.
-   While the sample's list is open, Left and Right do nothing: the plugin takes them and prevents their default even in a vertical list (`PickerPluginTest.ts` "Suggesting: vertical").
-   A mention is wrapped in two zero-width spaces, the entity delimiters (`entityDelimiterBefore` and `entityDelimiterAfter` spans), so the editor's text, as `text` checks read it, has a U+200B on each side of the mention. The Content Model skips them, so `model` checks are simpler.
-   A space typed right after a mention is a regular space on some runs and a non-breaking space on others (seen on `3dafc3a`, in a `diff` of the build against itself), so a scenario that does that won't diff clean. `pick-then-type` types `, thanks` instead, which comes out the same every time.
-   Backspace right after a pick is itself an undo. One more Ctrl+Z right after it goes further back than the Backspace, so rooster's undo check would fail on a correct build. `backspace-after-pick` ends with an Enter for that reason; every other scenario ends with a key or typing whose undo rooster follows.
-   Builds from before the DevTools hook (#3455) can't run `model` checks, which come back blocked. #2996's proof uses `list` and `dom` checks for that reason. rooster can't build commits from April 2024 at all (see the #2581 note above).
-   The steps ran on Windows, and macOS isn't checked. On a Mac, Playwright 1.65.1 sends some keys to Edge and Chrome with a Mac editing command: its `macEditingCommands`, minus any `insert…` command (`chromium/crInput.ts`). For the keys these scenarios press, that's Up, Down, and Left as `moveUp`, `moveDown`, and `moveLeft`, Backspace as `deleteBackward`, and Escape as `cancelOperation`; Enter and Tab get none. What the picker does with those there isn't checked. Home, End, PageUp, and PageDown, picker keys no scenario presses yet, become scroll commands that don't move the caret.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard.
