# Custom replace

A user types a short string, and the editor swaps it for another as soon as its last character goes in: in the demo, `;)` turns into 😉 and `<3` into ❤️. Backspace right after the swap, or one Ctrl+Z, brings back what was typed. `CustomReplacePlugin` does this for the strings a host gives it, each with a handler of the host's that decides whether and how to replace; the plugin has no strings of its own, and the demo gives it ten emoji. The emoji picker that `:` opens is the [emoji](emoji.md) area, Markdown markers such as `*bold*` are [Markdown typing](markdown-typing.md), and dashes, fractions, and ordinals are [auto-format](auto-format.md).

Status: 🟢 completed. 10 scenarios pass with rooster on `265593d` (2026-12-18). No past fix could be calibrated: `CustomReplacePlugin.ts` last changed in May 2024, a month after #2594 ported it from the old editor, and no issue or fix names custom replace since. One scenario shows a behavior that needs maintainer confirmation: after Backspace keeps a `;)` as typed, the next `;)` on the line turns that first one into 😉 and stays as typed itself. Still unchecked: an IME or an Android keyboard, a string typed across a format change, a host's own handler, typing in a table cell or a list, macOS, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **The rules:** `CustomReplacePlugin` (`plugins/customReplace/CustomReplacePlugin.ts`) takes a list of `CustomReplace` rules. Each has a `stringToReplace`, a `replacementString`, and a `replacementHandler`, a function of the host's that gets the text before the caret and returns whether it replaced anything.
-   **When it runs:** on an `input` event whose `inputType` is `insertText`, with a collapsed selection, when the character typed is the last character of some rule's `stringToReplace`. In the demo, that's `)`, `P`, `3`, and `*`.
-   **What it does:** it hands each rule's handler, in order, the run of text right before the caret, through `formatTextSegmentBeforeSelectionMarker` (`api/utils/formatTextSegmentBeforeSelectionMarker.ts`), until one returns true. A run is text with the same format, so a format change splits it. When a handler replaces, the plugin marks the change so that Backspace right after it undoes it (`canUndoByBackspace`, handled by `core/corePlugin/undo/UndoPlugin.ts`), and the change is its own undo step.
-   **The demo's rules:** Editor Options → Plugins → Custom Replace, on by default (`customReplace: true` in `controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`; `controlsV2/mainPane/MainPane.tsx` makes the plugin). Its ten rules are `emojiReplacements` in `controlsV2/sidePane/editorOptions/getReplacements.ts`: `;)` and `;-)` become 😉, `;P` and `;-P` become 😜, `<3` becomes ❤️, `</3` becomes 💔, `;*` and `;-*` become 😘, and `B)` and `B-)` become 😎. They share one handler, `replaceEmojis`: when the last word of the run, after its last space, is the rule's string, it replaces the first copy of that string in the run (see Gotchas).
-   **What doesn't replace:** a paste, since the plugin acts only on typing, and in the demo, a string at the end of a longer word, such as `x;)`. An IME's composition sends a different input type, so it shouldn't replace either (from the code; not checked).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type `Hi ;) there`. When the `)` goes in, `;)` turns into 😉.
3. Try the others: `;-)`, `;P`, `<3`, `</3`, `;*`, and `B)`. Each needs a space, or the start of the line, before it.
4. Press Backspace right after a replacement, or Ctrl+Z (Cmd+Z on a Mac), to get back what you typed.
5. To turn it off, click **Show side pane**, then **Editor Options**, open **Plugins**, and clear **Custom Replace**. Each change re-creates the editor.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives custom replace with scenarios: JSON files of steps a user takes, played with `play`. Each one clicks in the editor and types, with keys such as Backspace or Ctrl+Z where it needs them, and one turns the plugin off in Editor Options first.

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/custom-replace/wink-after-a-word.json --checks tools/rooster/scenarios/custom-replace/_checks/wink-after-a-word.json
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/custom-replace/`](../../../../tools/rooster/scenarios/custom-replace/)); each types in the empty editor:

-   `wink-at-line-start`: types `;) see you`.
-   `wink-after-a-word`: types `Hi ;) there`.
-   `every-demo-replacement`: types all ten of the demo's strings, with a space, a letter, and a space between each.
-   `inside-a-word-stays`: types `Try x;) and A<3 here`.
-   `backspace-brings-back-wink`: types `;)`, presses Backspace, then types a space and `there`.
-   `ctrl-z-brings-back-wink`: types `;)`, presses Ctrl+Z (`ControlOrMeta+z`), then types a space and `there`.
-   `pasted-wink-stays`: types `Try x;)`, selects the `;)` with Shift+ArrowLeft and copies it with Ctrl+C, moves past it, types `and` with a space on each side, pastes with Ctrl+V, presses Escape to close the "(Ctrl)" paste options, and types a space and `here`.
-   `custom-replace-off`: clears Custom Replace in Editor Options, then types `Hi ;) there`.
-   `kiss-then-bold`: types `Kiss ;*then *bold* now`, where the asterisk that ends `;*` is also a Markdown marker, with no space after it.
-   `second-wink-after-backspace`: types `Hi ;)`, presses Backspace, then types a space and `and ;) ok`, for a finding (see Gotchas).

They aren't in the default `diff`, which plays `tools/rooster/samples/`. For any change to `CustomReplacePlugin` or the demo's rules, compare them. `diff` stops on the five that leave an emoji outside the Basic Multilingual Plane in the editor, such as 😉, as the [emoji map](emoji.md#gotchas) says, so copy the other five, `backspace-brings-back-wink`, `ctrl-z-brings-back-wink`, `custom-replace-off`, `inside-a-word-stays`, and `pasted-wink-stays`, to a folder under `.personal/`, such as `.personal/custom-replace-diff/`, and compare that folder:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples .personal/custom-replace-diff
```

Then play the other five, where a replacement stays in the editor, with `run --sample <scenario> --checks _checks/<scenario>.json --sha <sha>` on both builds, and compare their results and `editor.html`.

Useful checks: `text` with `equals`, since an emoji is text; `css` with `piece`, for a format next to a replacement; and `undo` and `noPageErrors`.

A replacement is its own undo step, like a Markdown conversion, and rooster's undo check follows it: after typing `Hi ;)` in one step, one Ctrl+Z gives back `Hi ;)`, and rooster expects that (seen with rooster on `265593d`). The scenarios were written before it did, so each types another word after its last replacement, and the undo check takes back that word. Backspace right after a replacement is an undo the check doesn't know about, and after a Ctrl+Z step rooster can't tell what one more Ctrl+Z does, so `backspace-brings-back-wink` and `ctrl-z-brings-back-wink` type a word after them too.

No fix in this area could be calibrated. `CustomReplacePlugin.ts` last changed in May 2024 (#2650), a month after #2594 ported it from the old editor, the demo's rules haven't changed since #2594, and no issue or fix names custom replace. The helper it shares with Markdown typing last changed in November 2024, with #2889.

On `265593d`, `master` on 2026-12-18, with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `d6235f0` (what `git rev-parse <commit>:tools/rooster` gives), all 10 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`) and kept the house rules: no page errors, and one Ctrl+Z undid the last change. `diff` of `265593d` against itself found no differences in the five scenarios it can compare. `_checks/second-wink-after-backspace-replaces-the-new-one.json` keeps a finding's assumption and fails on master on purpose (see Gotchas).

Each check says where its expectation comes from: `map` when a test below asserts that case, and `assumption` for the rest (each checks file's `about` says which). Everything that isn't `map` is under Needs maintainer confirmation.

For anything rooster can't drive yet, use the demo by hand. An IME or an Android keyboard can send what you type as a composition, whose input type isn't `insertText`, so the plugin may not see it; type on that keyboard, and record which one. The Event Viewer side pane lists each `input` event with its input type.

A custom replace bug's PR gives its starting content in this map's form: a scenario in `tools/rooster/scenarios/custom-replace/` with what a person types and presses, its checks in `_checks/`, linked by a permalink at the PR's head. Its "Try it yourself" writes the same typing out for the public demo and the PR's preview, such as: click in the editor, type `Hi ;)`, press Backspace, then type a space and `and ;) ok`.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/customReplace/` unless noted; run them with `yarn test:fast --testPathPattern=customReplace`. None of them are Chrome-only. They give the plugin a handler of their own, which replaces only when the run of text before the caret is exactly the string, so they assert the plugin, not the demo's rules:

-   When the run of text before the caret is a rule's string, typing its last character replaces it with the rule's replacement, and marks the change so that Backspace can undo it. `CustomReplacePluginTest.ts` "callback replaces matching text and sets canUndoByBackspace". ✅ on `265593d`, with the demo's rule for `;)` at the start of a line (`wink-at-line-start`).
-   Backspace right after the replacement brings back what was typed. The change records where Backspace can undo it (`packages/roosterjs-content-model-core/test/coreApi/formatContentModel/formatContentModelTest.ts` "trigger addUndoSnapshot when has canUndoByBackspace and has valid range selection"), and Backspace there undoes it (`packages/roosterjs-content-model-core/test/corePlugin/undo/UndoPluginTest.ts` "KeyDown event, Backspace, no ALT key, no CTRL key: undo auto complete"). ✅ on `265593d` (`backspace-brings-back-wink`).
-   No handler runs for a character that ends no rule's string, for an input type other than `insertText`, for a selection that isn't collapsed, or for an input with no character. `CustomReplacePluginTest.ts` "does not replace when the typed key is not a trigger key", "does not replace when inputType is not insertText", "does not replace when range is not collapsed", and "does not replace when key data is empty". Not checked with rooster on their own.
-   When no handler replaces, the plugin leaves the text as it is. `CustomReplacePluginTest.ts` "callback returns false when no replacement matches".
-   One Ctrl+Z undoes the last change. That's the map's house rule; no test asserts it for custom replace. It held in every scenario.

Needs maintainer confirmation:

-   **After Backspace keeps a `;)` as typed, the next `;)` on the line replaces the first one** (see Gotchas).
-   What the demo's rules and their handler do, which no test covers, all seen with rooster on `265593d`: each of the ten strings turns into its emoji (`every-demo-replacement`); a string after a word and a space turns too (`wink-after-a-word`); one at the end of a longer word stays as typed (`inside-a-word-stays`); and with Custom Replace cleared, nothing turns (`custom-replace-off`).
-   That one Ctrl+Z right after a replacement brings back what was typed and keeps the typing (`ctrl-z-brings-back-wink`): a replacement is its own undo step, but no test presses Ctrl+Z after one.
-   That a pasted `;)` stays as it is (`pasted-wink-stays`): the plugin acts only on typing, but no test pastes a rule's string.
-   That a replacement whose string ends in a Markdown marker, such as `;*`, leaves no marker open, so Markdown typing after it works (`kiss-then-bold`): no test runs the two plugins together.
-   Expected results with an IME or an Android keyboard, and in Safari, Firefox, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The plugin has no rules of its own: a host that creates it with an empty list gets nothing, and what matches is up to each rule's handler. The demo's ten rules and their handler are demo code.
-   **After Backspace keeps a `;)` as typed, the next `;)` on the line replaces the first one.** The demo's handler checks the last word before the caret, but then replaces the first copy of the string in the run of text (`text.replace` in `replaceEmojis`). So typing `Hi ;)`, Backspace, then a space and `and ;) ok` gives `Hi 😉 and ;) ok`, with the new `;)` as typed (seen with rooster on `265593d`). The same goes for a `;)` at the end of a word: `Try x;) and ;) here` gives `Try x😉 and ;) here` (also seen), though `x;)` alone stays as typed. No test covers a second copy. Needs maintainer confirmation; `_checks/second-wink-after-backspace-replaces-the-new-one.json` keeps the assumption that the new one turns into 😉 and the kept one stays, and fails on master on purpose.
-   `B)` is one of the demo's strings, so `Pick A) or B) today` comes out `Pick A) or 😎 today` (seen with rooster on `265593d`).
-   Only the run of text right before the caret counts, so a format change between the characters of a string, such as a bold `;` and a plain `)`, splits it, and it isn't found (from the code; not checked with rooster).
-   The plugin runs the handlers for every character that ends a rule's string, so in the demo every `)`, `P`, `3`, and `*` typed runs them; most find nothing.
-   `*` ends `;*`, and it's also the Markdown plugin's bold marker. In the demo, the Markdown plugin comes before Custom Replace (`getToggleablePlugins` in `controlsV2/mainPane/MainPane.tsx`), so it sees that asterisk first and opens a marker. Then the replacement cancels it: a replacement is a `Format` content change, and one of those cancels every open marker ([Markdown typing](markdown-typing.md)). So in `kiss-then-bold`, `;*` turns into 😘, and `*bold*` after it turns bold, with no space after `;*` (seen with rooster on `265593d`). With the order reversed, the asterisk would stay open, and `*bold*` would stay as typed (from the code).
-   A replacement is its own undo step, which rooster's undo check follows. Backspace right after one is an undo it doesn't follow, so `backspace-brings-back-wink` types another word after it, as `ctrl-z-brings-back-wink` does after its Ctrl+Z (see [Driving it with rooster](#driving-it-with-rooster)).
-   `yarn rooster diff` stops on the five scenarios that leave an emoji outside the Basic Multilingual Plane in the editor, so compare the other five with `diff` and those five with `run` (see [Driving it with rooster](#driving-it-with-rooster)).
-   `custom-replace-off` opens the Plugins section with `summary:has-text('Plugins')` (`:has-text` is Playwright's), then clicks Custom Replace by its label: plugin checkboxes have one (`renderPluginItem` in `controlsV2/sidePane/editorOptions/Plugins.tsx`), unlike the options under a plugin, such as Markdown's Bold. Each option click re-creates the editor, so the scenario changes the option first, then clicks in the editor.
-   The steps ran on Windows 11 in Edge, and macOS isn't checked. Shortcuts are written as `ControlOrMeta+<key>`, which is Cmd on a Mac. There, Playwright sends Edge some of the keys these scenarios press with a Mac editing command: Backspace as `deleteBackward`, ArrowRight as `moveRight`, Shift+ArrowLeft as `moveLeftAndModifySelection`, Escape as `cancelOperation`, and Cmd+Z, Cmd+C, and Cmd+V as `undo`, `copy`, and `paste`. Typed characters have no command.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which `pasted-wink-stays` overwrites.
