# Markdown typing

A user types Markdown-style markers around a word, and the editor formats the word as soon as the closing marker goes in: `*bold*` turns bold, `_italic_` turns italic, `~gone~` is struck through, and `` `npm` `` becomes code. The markers disappear, and the words typed next don't take the new format. Backspace right after the conversion, or one Ctrl+Z, brings the markers back. The Markdown plugin does this, and only for the markers its options turn on: the demo turns on all four, and the plugin's own default is none. Bullets from an asterisk and a space, and numbering from `1.` and a space, belong to another area, auto-format, and turning Markdown text into content, in the Markdown Editor pane or on paste, is [Markdown convert](markdown-convert.md).

Status: 🟡 drafted. 12 scenarios are ✅ proven with rooster on `3dafc3a` (2026-12-17), and checks on one of them caught a fixed bug on the commit before the fix: #2765 (see [Driving it with rooster](#driving-it-with-rooster)). The plugin's folder last changed in August 2024, with #2765, and the helper it uses in November 2024, with #2889. Still unchecked: a format change between the markers (such as Bold on selected text), Backspace right after an opening marker, turning off Italic, Strikethrough, or Code, a code format other than the demo's empty one, typing with an IME or an Android keyboard, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

The Markdown plugin (`plugins/markdown/MarkdownPlugin.ts`) watches typing and calls `setFormat` (`plugins/markdown/utils/setFormat.ts`), which formats the text before the caret with `formatTextSegmentBeforeSelectionMarker` (`api/utils/formatTextSegmentBeforeSelectionMarker.ts`).

-   **Four markers:** `*` for bold, `_` for italic, `~` for strikethrough, and a backtick for code. Each one is an option in `MarkdownOptions`: `bold`, `italic`, `strikethrough`, and `codeFormat`, the format to give code. The plugin's default turns all four off. The demo turns all four on, with `codeFormat: {}`, so code is a plain `code` element (`controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`), and Editor Options has a checkbox for each (`controlsV2/sidePane/editorOptions/Plugins.tsx`).
-   **When a marker counts:** only a character typed with a collapsed selection does, as an `input` event whose `inputType` is `insertText`. The first marker of a kind opens a pair, and the next one closes it. Then `setFormat` looks for the opening marker in the text right before the caret, within the same run of text. The opening marker must start the text or follow a space, and at least one character must sit between the two. If so, it removes both markers and formats the text between them.
-   **What cancels an open marker:** a space right after it, Backspace right after it, or a format change that changes the content (a `contentChanged` event from `Format`, such as Bold on selected text; Bold that only sets a pending format for the next typing changes nothing, so it doesn't cancel). The plugin cancels on Enter too, but only on an Enter whose default nothing before it prevented, and in the demo the Edit plugin handles Enter first and prevents its default, so an open marker survives Enter (see Gotchas).
-   **After a conversion,** the words typed next don't take its format: `setFormat` sets a pending format without it.
-   **Undo:** the conversion is its own undo step, since `formatContentModel` takes an undo snapshot before it. `setFormat` also marks it so that Backspace right after it undoes it (`canUndoByBackspace`, handled by `core/corePlugin/undo/UndoPlugin.ts`).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type `Make it *bold* now`. When the second asterisk goes in, both asterisks disappear and "bold" turns bold; "now" isn't bold.
3. Type `_Draft_` for italic, `~Old~` for strikethrough, or `` `npm` `` for code.
4. Press Backspace right after a conversion, or Ctrl+Z (Cmd+Z on a Mac), to get the markers back.
5. To turn a marker off, click **Show side pane**, then **Editor Options**, open **Plugins**, and clear **Bold**, **Italic**, **Strikethrough**, or **Code** under **Markdown**. Each change re-creates the editor and keeps its content.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives Markdown typing with scenarios: JSON files of steps a user takes, played with `play`. Each one clicks in the editor and types, with keys such as Backspace or Ctrl+Z where it needs them.

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/markdown-typing/bold-with-asterisks.json --checks tools/rooster/scenarios/markdown-typing/_checks/bold-with-asterisks.json
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/markdown-typing/`](../../../../tools/rooster/scenarios/markdown-typing/)); each one types in the empty editor, and `bold-option-off` changes an option first:

-   `bold-with-asterisks`: types `Make it *bold* now`.
-   `italic-with-underscores`: types `_Draft_ for review`.
-   `strikethrough-with-tildes`: types `~Old~ new price`.
-   `code-with-backticks`: types `` `npm` runs the tests ``.
-   `no-format-inside-a-word`: types `Use snake_case_names and 2*3*4 here`.
-   `no-format-after-a-space`: types `So 5 * 3 * 2 is 30`.
-   `no-format-across-lines`: types `Not *across`, presses Enter, then types `two lines* here`.
-   `pair-after-enter`: types `Not *across`, presses Enter, then types `*two* lines`, for a finding (see Gotchas).
-   `backspace-undoes-bold`: types `Make it *bold*`, presses Backspace, then types a space and `now`.
-   `ctrl-z-undoes-bold`: types `Make it *bold*`, presses Ctrl+Z (`ControlOrMeta+z`), then types a space and `now`.
-   `bold-option-off`: clears Bold under Markdown in Editor Options, then types `Make it *bold* now`.
-   `two-home-paths`: types `Copy ~/notes and ~/docs too`, for a finding (see Gotchas).

For any change to the Markdown plugin, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/markdown-typing
```

Useful checks: `text` for the markers (gone or kept), `css` with `piece`, which reads one part of the text the way it shows (`fontWeight`, `fontStyle`, `textDecorationLine`), `dom` for the `b`, `i`, `s`, and `code` elements, and `undo` and `noPageErrors`.

A conversion is an undo step that rooster's undo check doesn't know about: after typing `Make it *bold*` in one step, one Ctrl+Z gives back `Make it *bold*`, where rooster, which splits typing before each space, expects `Make it`. So every scenario here types another word after its conversion, and the undo check takes back that word. Backspace right after a conversion is an undo the check doesn't know about either, and after a Ctrl+Z step rooster can't tell what one more Ctrl+Z does, so `backspace-undoes-bold` and `ctrl-z-undoes-bold` type a word after them too.

Fix proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `639dcc8` (what `git rev-parse <commit>:tools/rooster` gives). The checks in [`_checks/`](../../../../tools/rooster/scenarios/markdown-typing/_checks/) have the same name as the scenario and the `expectedBaseFailures` the fix names:

```
yarn rooster verify --sample tools/rooster/scenarios/markdown-typing/no-format-inside-a-word.json --checks tools/rooster/scenarios/markdown-typing/_checks/no-format-inside-a-word.json --base 6370e59 --candidate c5d5de9
```

-   #2765 (`6370e59` → `c5d5de9`, August 2024): in `no-format-inside-a-word`, the base opens a marker inside a word, so `snake_case_names` loses its underscores and shows "case" in italics, and `2*3*4` shows a bold 3; the fix keeps both as typed. The 2024 demo already turned on all four markers, and both builds kept the house rules.

On `3dafc3a`, whose product code is `master` at `11d5a33` (#3602's branch changes only `tools/rooster/` and `.claude/skills/verify-roosterjs/`), with the same browser and harness tree, all 12 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`) and kept the house rules: no page errors, and one Ctrl+Z undid the last change. `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/markdown-typing`, found no differences. `_checks/two-home-paths-stay-as-typed.json` and `_checks/pair-after-enter-converts.json` keep findings' assumptions and fail on master on purpose (see Gotchas).

For anything rooster can't drive yet, use the demo by hand. An IME or an Android keyboard composes words instead of sending one `insertText` per character, which the plugin may not see as markers; type on that device or keyboard, and record which one. The Event Viewer side pane lists each `input` event with its input type.

A Markdown typing bug's PR gives its starting content in this map's form: a scenario in `tools/rooster/scenarios/markdown-typing/` with what a person types and presses, its checks in `_checks/`, linked by a permalink at the PR's head. Its "Try it yourself" writes the same typing out for the public demo and the PR's preview, such as: click in the editor, type `Copy ~/notes and ~/docs too`.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/markdown/` unless noted; run them with `yarn test:fast --testPathPattern=markdown`.

-   A word between asterisks, after other text, loses the asterisks and turns bold. `utils/setFormatTest.ts` "should set bold in long sentence", where `*two*` follows other words, and "should set bold"; `markdownPluginTest.ts` "should trigger setFormat for bold". ✅ on `3dafc3a`.
-   A word between underscores, tildes, or backticks at the start of the text turns italic, struck through, or code, and loses its markers. `utils/setFormatTest.ts` "should set italic", "should set strikethrough", and "should set code"; `markdownPluginTest.ts` "should trigger setFormat for italic", "for strikethrough", and "for code". The editor writes code as a `code` element: `packages/roosterjs-content-model-dom/test/modelToDom/handlers/handleSegmentDecoratorTest.ts` "simple code". ✅ on `3dafc3a`.
-   A host's `codeFormat` goes on the code: `utils/setFormatTest.ts` "should set code with format". Not checked with rooster: the demo's code format is empty.
-   Underscores inside a word stay as typed. `utils/setFormatTest.ts` "should not set italic - one_two\_" (#2765). ✅ on `3dafc3a`.
-   A lone marker, or two with nothing between them, stays as typed. `utils/setFormatTest.ts` "should not set bold - only one \*" and `should not set bold - **`, with two spaces after the dash. Not driven with rooster on its own.
-   A space right after an opening asterisk cancels it. `markdownPluginTest.ts` "Space - should not trigger setFormat for bold". ✅ on `3dafc3a`, typing `So 5 * 3 * 2 is 30`.
-   The plugin cancels an opening asterisk on an Enter whose default nothing prevented. `markdownPluginTest.ts` "Enter - should not trigger setFormat for bold". In the demo, the Edit plugin prevents Enter's default first, so this doesn't happen there (see Gotchas).
-   Backspace right after an opening asterisk, or a format change, cancels it. `markdownPluginTest.ts` "Backspace - should not trigger setFormat for bold" and "Event change - should not trigger setFormat for bold". Not checked with rooster yet.
-   With an option off, its marker stays as typed. `markdownPluginTest.ts` "Feature disabled - should not trigger setFormat for bold", and the same for italic, strikethrough, and code. ✅ on `3dafc3a` for Bold.
-   One Ctrl+Z undoes the last change. That's the map's house rule; no test asserts it for Markdown typing. It held in every scenario.

Needs maintainer confirmation:

-   What the code does but no test asserts, all seen with rooster on `3dafc3a`: the words typed after a conversion don't take its format (`setFormat` sets a pending format without it); Backspace right after a conversion brings the markers back (`setFormat` sets `canUndoByBackspace`, but `setFormatTest.ts` starts its context with that flag already set, and `packages/roosterjs-content-model-core/test/corePlugin/undo/UndoPluginTest.ts` "KeyDown event, Backspace, no ALT key, no CTRL key: undo auto complete" asserts only what Backspace does with it); and one Ctrl+Z right after a conversion brings the markers back and keeps the typing. Asterisks inside a word, as in `2*3*4`, stay as typed by the same check as underscores, but only the underscore case is tested.
-   Whether a closing marker right after a space should close a pair, and whether Enter should cancel an open marker in the demo (see Gotchas).
-   That a pair split across two lines stays as typed (`no-format-across-lines`): `setFormat` looks only in the line before the caret, but no test asserts it.
-   Whether typed markers should differ from the Markdown that [Markdown convert](markdown-convert.md) reads (see Gotchas).
-   Expected results with an IME or an Android keyboard, and in Safari, Firefox, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   **A closing marker right after a space still closes the pair.** `setFormat` checks the space before the opening marker, and the plugin cancels a marker followed by a space, but nothing checks the space before the closing marker. So typing `Copy ~/notes and ~/docs too` removes both tildes and strikes through "/notes and " (seen with rooster on `3dafc3a`), and `Keep _id and _rev fields` makes "id and " italic. No test covers a closing marker after a space, and Markdown's own rules don't close a pair there. Needs maintainer confirmation; `_checks/two-home-paths-stay-as-typed.json` keeps the assumption that both paths stay as typed, and fails on master on purpose.
-   **An open marker survives Enter in the demo.** The plugin cancels an open marker on Enter only when nothing before it prevented Enter's default, and the demo's Edit plugin handles Enter first, splitting the paragraph and preventing the default (`plugins/edit/keyboardEnter.ts`). So after `Not *across` and Enter, the asterisk is still open: typing `*two* lines` on the new line closes it with the pair's first asterisk, finds no opening one in that line, and leaves `*two*` as typed (seen with rooster on `3dafc3a`; after `Not across` and Enter, the same typing makes `two` bold). `markdownPluginTest.ts` sends Enter with nothing preventing its default, so it covers the plugin alone. Needs maintainer confirmation; `_checks/pair-after-enter-converts.json` keeps the assumption that the pair converts, and fails on master on purpose.
-   Typed markers aren't Markdown's: typing `*word*` makes it bold, where Markdown, and the [Markdown convert](markdown-convert.md) area, read `*word*` as italic and `**word**` as bold. Typing `**word**` leaves all four asterisks (seen with rooster on `3dafc3a`): the second asterisk of each pair closes a pair with nothing in it. Strikethrough takes one tilde, where Markdown convert takes two, and Markdown convert reads neither `_word_` nor backticks.
-   The demo turns on all four markers, but a host that creates the plugin with no options gets none: `DefaultOptions` in `MarkdownPlugin.ts` sets `bold`, `italic`, and `strikethrough` to `false` and leaves `codeFormat` out.
-   Only the run of text right before the caret counts, so the opening marker and the closing one must sit in the same line and the same run of formatting.
-   The undo boundaries rooster doesn't know: a conversion is its own undo step, and Backspace right after it is an undo. Every scenario here types a word after them (see [Driving it with rooster](#driving-it-with-rooster)).
-   Editor Options checkboxes have no labels, so steps reach them with selectors: `summary:has-text('Plugins')` opens the section, and `tr:has(#markdown) div:text-is('Bold') > input` is Bold under Markdown (`:has-text` and `:text-is` are Playwright's). Each option click re-creates the editor. It keeps the content and the undo history, since the demo hands each editor the same snapshots, but it forgets typing that isn't in a snapshot yet: after typing `Keep me` and an option click, one Ctrl+Z emptied the editor (seen with rooster on `3dafc3a`). So a scenario changes options first, then clicks in the editor.
-   The steps ran on Windows, and macOS isn't checked. Shortcuts are written as `ControlOrMeta+<key>`, which is Cmd on a Mac. There, Playwright sends two of the keys these scenarios press with a Mac editing command: Backspace with `deleteBackward`, and Cmd+Z, in `ctrl-z-undoes-bold` and the undo house rule, with `undo`. Enter goes alone, since Playwright leaves out Enter's `insertNewline` in Chromium, and typed characters have no Mac command.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard.
