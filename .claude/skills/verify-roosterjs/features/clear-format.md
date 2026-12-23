# Clear format

A user selects text and clicks **Clear format** on the ribbon's **Paragraph** tab, or presses Ctrl+Space, to take its formatting off: bold, italic, fonts, sizes, and colors go back to the editor's default format. Clearing whole paragraphs also clears their alignment, spacing, headings, and lists, and takes them out of quotes. Clear format edits through the Content Model, and one Ctrl+Z undoes it. It's not a toggle: a second click has nothing left to clear. Clear format on table cells is in the `tables` area's page, and how a list item's number shows after a paste is the `paste` area's.

Status: 🟢 completed. 8 scenarios pass with rooster on `3dafc3a` (2026-12-17), which is `master` at `11d5a33` with #3602's harness, and a check on one of them caught a fixed bug on the commit before its fix, #2797 (see [Driving it with rooster](#driving-it-with-rooster)). One of them shows a behavior that needs maintainer confirmation, #3595. Still unchecked: headings, a selection that starts or ends partway through a paragraph and covers more than one, a selection inside a quote that leaves part of it, horizontal lines, inline code, entities, the Main tab's button, Editor Options' Default Format set to Not Set (#3595 says "warm" turns bold then too; its menus are `<select>` elements, and rooster has no step that picks an option in one), Linux and macOS, including Cmd+Space on a Mac, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **Clear format** on the ribbon's **Paragraph** tab, and on **Main** (`controlsV2/tabs/ribbonButtons.ts`, `react/ribbon/buttons/clearFormatButton.ts`), calls `clearFormat` (`api/format/clearFormat.ts`).
-   **Ctrl+Space** calls the same `clearFormat` (`plugins/shortcut/shortcuts.ts`). On a Mac it's Cmd+Space, which is also Spotlight's shortcut by default, so it does nothing there unless Spotlight's is changed (the comment on `ShortcutClearFormat`).

`clearFormat` runs `clearModelFormat` (`packages/roosterjs-content-model-api/lib/modelApi/common/clearModelFormat.ts`) and then normalizes the model, up to three times while clearing a list still changes the structure (#2797). What it clears depends on the selection:

-   **Selected text:** each selected piece of text gets the editor's default format in place of its own; in the demo that's Calibri, 11pt, and black (`defaultFormat` in `controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`). A link stays a link but loses its own text color, and inline code stops being code.
-   **A caret inside a word:** the whole word, the same way.
-   **A caret in a list item:** the item stops being a list item, as well as the word around the caret, if any.
-   **A whole paragraph, or text in more than one:** each paragraph's own format too, such as its alignment, indentation, and spacing, and its heading; each list item stops being a list item; and each paragraph comes out of any quote or other container around it, which splits around it. A selected horizontal line is deleted.
-   **Table cells:** their format, except their borders, width, height, and vertical alignment (#3277; see the `tables` area's page).
-   **List numbers:** in an editor, a list item's own format, which its number is drawn with, stays as it was (`includeListFormatHolder: 'never'`), because the editor's model always has a default format, even an empty one, as `{}` with Editor Options' Default Format set to Not Set (#3595). Only a model with no default format, such as one a test builds, has the item's format cleared too (`clearModelFormatTest.ts` "Model with selection under list").

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor, type a line, select some of it, and format it from the **Text** tab: Bold, Text color, and so on.
3. Select what you want to clear, or put the caret inside a word.
4. Click the **Paragraph** tab, then **Clear format**. It shows only an icon; hover it for its name. Or press Ctrl+Space.
5. Ctrl+Z undoes it.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives Clear format with scenarios: JSON files of steps a user takes, played with `play`. A step clicks a ribbon button by its `aria-label` (`label`) or a color by its `title`, presses keys, or types, and a scenario can paste a clipboard first. Every step acts like a user, through the ribbon and the keyboard, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/clear-format/clear-format-word.json --checks tools/rooster/scenarios/clear-format/_checks/clear-format-word.json
yarn rooster undo
yarn rooster key ControlOrMeta+Space   # Ctrl+Space, or Cmd+Space on a Mac
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/clear-format/`](../../../../tools/rooster/scenarios/clear-format/)); each types "Bring a warm hat" in an empty editor unless it says otherwise, and clears with the Paragraph tab's Clear format unless it says Ctrl+Space:

-   `clear-format-word`: makes "warm" bold, italic, and red from the Text tab, then clears it.
-   `ctrl-space-clears-word`: makes "warm" 20pt and underlined, then presses Ctrl+Space.
-   `clear-format-whole-line`: centers the line and makes it bold, then selects the whole line and clears it.
-   `clear-format-caret-in-word`: makes "warm" bold, puts the caret inside it, then clears.
-   `clear-format-caret-in-list-item`: starts a numbered list, puts the caret inside the item's first word, then clears.
-   `clear-format-list-in-quote`: starts a numbered list, types "One", puts it in a quote with Quote, selects all with Ctrl+A, then clears once.
-   `clear-format-link`: types "http://www.bing.com" and a space, which the demo turns into a link, colors the line red, then selects it and clears it.
-   `clear-format-word-in-bold-numbered-item`: pastes `_bold-number-regular-text.html`, a numbered item that's bold on its `<li>` with regular text inside, selects "warm", then presses Ctrl+Space (#3595). The clipboard is written by hand, in the shape #3595 describes, and the scenario presses Escape first, to close the "(Ctrl)" paste options before the shortcut.

They aren't in the default `diff`, like the table scenarios. For any change to Clear format, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/clear-format
```

Useful checks for Clear format (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `css` with `"effective": true` and `piece`, for what one part of the text shows after clearing: `fontWeight`, `fontStyle`, `textDecorationLine`, `color`, `fontSize`, and `fontFamily`, against the demo's default format.
-   `css` on the paragraph without `effective`, for its own format, such as `textAlign`.
-   `dom` on `li`, `blockquote`, or `a`, to see what Clear format took away and what it kept.
-   `text`, `undo`, and `noPageErrors`.

Fix proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11, and harness tree `f931429` (what `git rev-parse <commit>:tools/rooster` gives). The scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/clear-format/_checks/), with the same name and the `expectedBaseFailures` the fix names:

```
yarn rooster verify --sample tools/rooster/scenarios/clear-format/clear-format-list-in-quote.json --checks tools/rooster/scenarios/clear-format/_checks/clear-format-list-in-quote.json --base 63747b9 --candidate f2ffdab
```

-   #2797 (`63747b9` → `f2ffdab`), which fixed #2699: in `clear-format-list-in-quote`, the base's one Clear format takes the list away but leaves the quote, and the fix takes both away. These September 2024 builds predate the DevTools hook (#3455), so this proof checks the DOM only.

On `3dafc3a`, with the same harness tree, browser, and OS, all 8 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`) and kept the house rules: no page errors, and one Ctrl+Z undid the last change. `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/clear-format`, found no differences. One more checks file adds the result #3595 expects, and fails on master on purpose: `_checks/clear-format-word-in-bold-numbered-item-regular.json` (see Needs maintainer confirmation).

Each check says where its expectation comes from: `map` when a test below asserts that exact case, `report` when a bug report or a fix's own PR description expects it (each checks file's `about` says which), and `assumption` for the rest. Everything that isn't `map` is under Needs maintainer confirmation, even a `report` from a fix's own PR description, which the [map index](README.md#proof-and-skip-rules) would accept as an expected result.

What the RoosterJS team expects, as asserted by existing tests. Each test asserts the case as written here. Test files are in `packages/roosterjs-content-model-api/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `modelApi/common/clearModelFormat`. None of the tests cited here are Chrome-only.

-   Clear format on selected text in a paragraph clears its format and leaves the text around it alone. `modelApi/common/clearModelFormatTest.ts` "Model with text selection". When the model has a default format, the cleared text gets that format: "Model with selection under list, has defaultSegmentFormat", for a list item's text. ✅ on `3dafc3a`, from the button and from Ctrl+Space: bold, italic, red, 20pt, and underline all go, and the word looks like the rest of the line, in Calibri, 11pt, and black.
-   Ctrl+Space calls Clear format, and Cmd+Space does on a Mac. `packages/roosterjs-content-model-plugins/test/shortcut/ShortcutPluginTest.ts` "clear format", under Windows and Mac. ✅ on `3dafc3a` on Windows.
-   Clear format on a whole paragraph clears the paragraph's whole format, as well as its text's. `clearModelFormatTest.ts` "Model with text selection in whole paragraph", where the paragraph's line height goes. ✅ on `3dafc3a`: a centered line's alignment goes too, back to `text-align: start` (`clear-format-whole-line`).
-   With just a caret inside a word, Clear format clears the whole word. `clearModelFormatTest.ts` "Model with collapsed selection inside word". ✅ on `3dafc3a`.
-   With just a caret in a list item and no word around it, Clear format takes the item out of its list. `clearModelFormatTest.ts` "Model with collapsed selection under list". Not checked with rooster: `clear-format-caret-in-list-item` puts the caret inside a word, under Needs maintainer confirmation.
-   One Clear format on a list inside a quote clears both, leaving a plain paragraph with the text. `publicApi/format/clearFormatTest.ts` "Clear format with list under quote" (#2797, the case the bug report #2699 describes). ✅ on `3dafc3a`.
-   Clear format on a link keeps the link and removes its own text color. `clearModelFormatTest.ts` "Model with link". ✅ on `3dafc3a`: the link shows the browser's link blue, `rgb(0, 0, 238)`, again.
-   Clear format on paragraphs inside a quote takes them out of it and keeps the rest of the quote around them, and Clear format deletes a selected horizontal line. `clearModelFormatTest.ts` "Model with selection under quote" and "Model with divider selection". Not checked with rooster yet.

One Ctrl+Z undoes Clear format. That's the map's house rule, not a test's, and it held in every scenario.

Needs maintainer confirmation:

-   **Clear format on a regular word in a list item whose number is bold makes the word bold** (#3595). In `clear-format-word-in-bold-numbered-item`, "warm" goes from regular to bold (`font-weight` 700) while the words around it stay regular, which #3595 expects of them; `clearModelFormatTest.ts` asserts that only in a plain paragraph. The model has a default format, so `clearModelFormat` leaves the item's own format, with its bold, alone, then gives "warm" the default format, which has no bold of its own, so the word takes the item's bold. #3595 says the same happens with Editor Options' Default Format set to Not Set. Its other half, Paste text and merge format, is the paste area's. `_checks/clear-format-word-in-bold-numbered-item-regular.json` adds the regular "warm" #3595 expects, and fails on master on purpose.
-   **With just a caret inside a word of a list item, Clear format takes the item out of its list and keeps its text** (`clear-format-caret-in-list-item`). Tests cover a caret alone in a list item and a caret inside a word of a plain paragraph, but not both.
-   Clear format on a whole heading turns it into a plain paragraph: `clearBlockFormat` deletes the paragraph's heading along with its format. No test covers headings.
-   Expected results in Safari, Firefox, Android, and iOS, and with Cmd on a Mac.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   Clear format is on the **Paragraph** tab and on Main, not on the Text tab. Scenarios format from the Text tab, then click Paragraph before Clear format.
-   Cleared text isn't format-free in the demo: it gets the default format, Calibri, 11pt, and black. With Editor Options' Default Format set to Not Set, the default format is empty, so there's nothing to give it.
-   Clear format with just a caret in a list item removes the numbering, though nothing looks selected.
-   A selection inside one paragraph that stops short of either end clears only the text, and the paragraph keeps its alignment. One that covers the whole paragraph, or reaches into another, clears each paragraph's own format too.
-   Clear format leaves a list item's own format alone, so a number that's bold, large, or colored on its own stays that way, and cleared text inside the item can take on the item's bold or italic (#3595).
-   After a paste, the "(Ctrl)" paste options button shows, and Ctrl opens its options, even in a shortcut such as Ctrl+Space (see [`SKILL.md`](../SKILL.md#drive)). Press Escape before a shortcut, as `clear-format-word-in-bold-numbered-item` does.
-   Typing a web address and then a space turns it into a link, because the demo turns on AutoFormat's `autoLink`. That's how `clear-format-link` makes its link.
-   The steps have only run on Windows 11. They select with ArrowLeft and Shift+ArrowLeft from the end of a line, or from the end of a selection after ArrowRight, which move the same way everywhere, not Ctrl+ArrowRight, which stops at the start of the next word on Windows but at the end of the current one on Linux. They press shortcuts as `ControlOrMeta`, Playwright's name for Ctrl, or Cmd on a Mac. To put the caret at the end of a list item, `clear-format-word-in-bold-numbered-item` clicks it: the click lands in its middle, past the end of a short line. macOS isn't checked. There, Playwright replays Home and End as the Mac commands `scrollToBeginningOfDocument:` and `scrollToEndOfDocument:`, which don't move the caret, so no step uses them.
-   rooster drives Edge on the machine it runs on, so on Windows it can't check Cmd+Space the way a Mac sees it.
