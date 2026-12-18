# Text style

A user selects text and makes it bold, italic, underlined, struck through, superscript, or subscript, or changes its case, from the ribbon's **Text** tab, or presses Ctrl+B, Ctrl+I, or Ctrl+U. Each button formats the selection through the Content Model, and one Ctrl+Z undoes it. Font, size, and color are a separate area, `font-and-color`, and so is Clear format, `clear-format`. Turning a format on with nothing selected and then typing is the `pending-format` area, and the Format Painter button at the start of the Text tab is `format-painter`; this page covers neither.

Status: 🟢 completed. 13 scenarios pass with rooster on `3dafc3a` (2026-12-17), which is `master` at `11d5a33` with #3602's harness, and a check on one of them caught a fixed bug on the commit before its fix, #3297 (see [Driving it with rooster](#driving-it-with-rooster)). Two of them show behaviors that need maintainer confirmation, #3596 and #3597. Still unchecked: Italic and Underline from the ribbon (only their shortcuts are), turning italic, strikethrough, superscript, or subscript off, Sentence case and lowercase, Bold in a heading, formatting across paragraphs or inside a table, entities, the ribbon's pressed buttons, Linux and macOS, including Cmd on a Mac, and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

The Text tab (`controlsV2/tabs/ribbonButtons.ts`) holds, after Format Painter: Bold, Italic, Underline, Font, Font size, Increase font size, Decrease font size, Text color, Background color, Superscript, Subscript, Strikethrough, and Change capitalization. This page covers:

-   **Bold**, **Italic**, **Underline**, **Strikethrough**, **Superscript**, and **Subscript**: each toggles one format with `toggleBold`, `toggleItalic`, `toggleUnderline`, `toggleStrikethrough`, `toggleSuperscript`, or `toggleSubscript` (`api/segment/`; the buttons are in `react/ribbon/buttons/`). A button shows as pressed when the format state says the selection has its format (`isChecked`). The editor writes them as `<b>`, `<i>`, `<u>`, `<s>`, `<sup>`, and `<sub>` (`dom/formatHandlers/segment/`).
-   **Change capitalization**, a demo button that #3372 added (`controlsV2/demoButtons/changeCapitalizationButton.ts`): Sentence case, lowercase, UPPERCASE, and Capitalize Each Word, through `changeCapitalization` (`api/segment/changeCapitalization.ts`). It rewrites the text itself, so there's nothing to turn off.
-   **Ctrl+B, Ctrl+I, and Ctrl+U** (Cmd on a Mac) call the same toggles and ask the editor to announce the change to screen readers (`plugins/shortcut/shortcuts.ts`, #3194). They're entry points here; the shortcuts themselves are the `shortcuts` area.

Every button on this page goes through `formatSegmentWithContentModel` (`api/utils/formatSegmentWithContentModel.ts`):

-   It collects the selected text: in paragraphs, in selected table cells, and inside entities that offer their content for formatting (#3196).
-   It turns the format off when every selected piece already has it, and on otherwise, so a selection that's only partly bold turns all bold.
-   With just a caret inside a word, it formats the whole word (`packages/roosterjs-content-model-api/lib/modelApi/selection/adjustWordSelection.ts`). With a caret anywhere else, it changes nothing yet and sets a pending format for the next text typed, which is the `pending-format` area.

Special cases:

-   **Headings.** Bold counts a heading's own bold, so Bold on a heading's text turns bold off (`toggleBold` reads `decorator.format.fontWeight`). Underline has no such check, so Ctrl+U can't take off an underline that's on the heading itself (#3597, under Needs maintainer confirmation).
-   **Links.** Underline also sets the link's own underline (`segment.link.format.underline`). Since #3297, bold, italic, underline, and strikethrough go inside the `<a>`, so formatting part of a link keeps it one link (`dom/modelToDom/utils/handleSegmentCommon.ts`).
-   **Lists.** Bold, italic, and underline leave out the list item's own format, which its number is drawn with, so the number keeps its weight, slant, and underline. Font, size, and color include it (see the `font-and-color` area).
-   **Superscript and subscript** share one format, `superOrSubScriptSequence`, so turning one on replaces the other.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type a line.
3. Select some text: drag across it, double-click a word, or hold Shift and press the arrow keys (Ctrl+Shift+arrow selects a word at a time).
4. Click the **Text** tab. The ribbon starts on **Main**, which has the same buttons among many others. Bold, Italic, Underline, Superscript, Subscript, and Strikethrough show only an icon; hover one for its name.
5. Click a button, or press Ctrl+B, Ctrl+I, or Ctrl+U. **Change capitalization** opens a menu: Sentence case, lowercase, UPPERCASE, and Capitalize Each Word.
6. Ctrl+Z undoes each change.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives text styles with scenarios: JSON files of steps a user takes, played with `play`. A step clicks a ribbon button by its `aria-label` (`label`) or a menu item by its text, presses keys, or types, and a scenario can paste a clipboard first. Every step acts like a user, through the ribbon and the keyboard, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/text-style/bold-word.json --checks tools/rooster/scenarios/text-style/_checks/bold-word.json
yarn rooster key ControlOrMeta+i   # Ctrl+I, or Cmd+I on a Mac; or click --label "Italic"
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/text-style/`](../../../../tools/rooster/scenarios/text-style/)); each clicks the Text tab and the editor and types "Bring a warm hat" unless it says otherwise:

-   `bold-word`: selects "warm" with the keyboard, then clicks Bold.
-   `ctrl-b-mixed-selection`: bolds "warm", selects the whole line, then presses Ctrl+B.
-   `italic-and-underline-keys`: selects "warm", then presses Ctrl+I and Ctrl+U.
-   `strikethrough-word`: selects "warm", then clicks Strikethrough.
-   `superscript-then-subscript`: types "Water is H2O", selects the 2, then clicks Superscript and then Subscript.
-   `change-case-uppercase`: types the line in lowercase, selects "warm", then picks Change capitalization, UPPERCASE.
-   `capitalize-each-word-caret-in-word`: types the line in lowercase, puts the caret inside "warm", then picks Capitalize Each Word.
-   `bold-caret-in-word`: puts the caret inside "warm", then clicks Bold.
-   `bold-part-of-link`: types "http://www.bing.com" and a space, which the demo turns into a link, selects "bing", then clicks Bold.
-   `bold-list-item-text`: starts a numbered list from the Paragraph tab, selects the item's text, then clicks Bold.
-   `ctrl-u-word-in-underlined-heading`: pastes `_heading-underlined-text.html`, an `<h2>` with its text underlined inside it, selects "planning", then presses Ctrl+U.
-   `ctrl-u-heading-own-underline`: the same, but with `_heading-own-underline.html`, whose underline is on the `<h2>` itself. It reproduces #3597, so its own checks only cover that the heading and its text survive, which are assumptions, and the house rules; `_checks/ctrl-u-heading-own-underline-removes.json` adds the underline coming off.
-   `ctrl-b-bold-list-item`: pastes `_bold-list-item.html`, a numbered item that's bold on its `<li>`, selects all of its text, then presses Ctrl+B (#3596).

The three `.html` clipboards are written by hand, in the shapes the issues describe. The scenarios that paste press Escape first, to close the "(Ctrl)" paste options before a shortcut.

They aren't in the default `diff`, like the table scenarios. For any change to text styles, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/text-style
```

Useful checks for text styles (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `css` with `"effective": true` and `piece`, for what one part of the text shows: `fontWeight`, `fontStyle`, `textDecorationLine` (a line drawn by any element around the text, the way it shows), and `verticalAlign` (`sub` or `super` from a `<sub>` or `<sup>` around it). Without `effective`, `css` reads an element's own style, which misses a `<b>` inside it.
-   `text` with `equals`, for Change capitalization.
-   `dom` on `a`, `sup`, or `sub`, to count them.
-   `css` on `li` with `"pseudo": "::marker"`, for a list item's number.
-   `undo` and `noPageErrors`.

Fix proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11, and harness tree `f931429` (what `git rev-parse <commit>:tools/rooster` gives). The scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/text-style/_checks/), with the same name and the `expectedBaseFailures` the fix names:

```
yarn rooster verify --sample tools/rooster/scenarios/text-style/bold-part-of-link.json --checks tools/rooster/scenarios/text-style/_checks/bold-part-of-link.json --base c930b60 --candidate 28f5018
```

-   #3297 (`c930b60` → `28f5018`), which fixed #3292: in `bold-part-of-link`, the base splits the link in three, "http://www.", "bing", and ".com", with the bold around the middle one, and the fix keeps one link with the bold inside it. Both builds bold "bing" and keep the house rules. The checks' basis is `report`, since #3292 is where they come from. These March 2026 builds predate the DevTools hook (#3455), so this proof checks the DOM only.

On `3dafc3a`, with the same harness tree, browser, and OS, all 13 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`) and kept the house rules: no page errors, and one Ctrl+Z undid the last change. `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/text-style`, found no differences. Two more checks files add the results that #3596 and #3597 expect, and fail on master on purpose: `_checks/ctrl-b-bold-list-item-number.json` and `_checks/ctrl-u-heading-own-underline-removes.json` (see Needs maintainer confirmation).

Each check says where its expectation comes from: `map` when a test below asserts that exact case, `report` when a bug report or a fix's own PR description expects it (each checks file's `about` says which), and `assumption` for the rest. Everything that isn't `map` is under Needs maintainer confirmation, even a `report` from a fix's own PR description, which the [map index](README.md#proof-and-skip-rules) would accept as an expected result.

What the RoosterJS team expects, as asserted by existing tests. Each test asserts the case as written here, in a plain paragraph; the same buttons in list items, headings, and links are under Needs maintainer confirmation unless a test below names them. Test files are in `packages/roosterjs-content-model-api/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `publicApi/segment`. None of the tests cited here are Chrome-only.

-   Bold, Italic, Underline, and Strikethrough on selected text turn that format on for it, and text outside the selection keeps its own. `publicApi/segment/toggleBoldTest.ts`, `toggleItalicTest.ts`, `toggleUnderlineTest.ts`, and `toggleStrikethroughTest.ts`, "With selection" and "With separate selection" (in `toggleBoldTest.ts`, the first of two tests with that name). ✅ on `3dafc3a`, for Bold and Strikethrough from the ribbon and for Italic and Underline from their shortcuts.
-   A selection that has the format everywhere turns it off, and one that's only partly formatted turns it on everywhere. `toggleBoldTest.ts` "With selection, turn off bold" and "With mixed selection", with the same tests for italic, underline, and strikethrough. ✅ on `3dafc3a`: `ctrl-b-mixed-selection` turns a partly bold line all bold. The scenarios turn bold and underline off only in a list item and a heading, under Needs maintainer confirmation.
-   Ctrl+B, Ctrl+I, and Ctrl+U call the same toggles, with Cmd instead of Ctrl on a Mac. `packages/roosterjs-content-model-plugins/test/shortcut/ShortcutPluginTest.ts` "bold", "italic", and "underline", under Windows and Mac. ✅ on `3dafc3a` on Windows.
-   Superscript makes the selected text superscript, and Subscript on text whose last script is superscript replaces the whole sequence with subscript instead of nesting inside it. `publicApi/segment/toggleSuperscriptTest.ts` "With selection"; `toggleSubscriptTest.ts` "Mixed superscript and subscript 2", where `sub super` becomes `sub`. Text outside the selection stays on the baseline: "With separate selection" in both. ✅ on `3dafc3a` (`superscript-then-subscript`).
-   UPPERCASE uppercases the selected text. `publicApi/segment/changeCapitalizationTest.ts` "Upper case". Like every button on this page, it gets only the selected text: `publicApi/utils/formatSegmentWithContentModelTest.ts` "doc with selection, some segments are in expected state". ✅ on `3dafc3a`.
-   With just a caret inside a word, Capitalize Each Word capitalizes that word once, "Warm", not "WaRm", and no other word. `changeCapitalizationTest.ts` "Capitalize with collapsed selection in the middle of a word" (#3372), and `modelApi/selection/adjustWordSelectionTest.ts` "Adjust Multiple Words", where the caret grows to its own word and no further. ✅ on `3dafc3a`. #3372 added the demo's button in the same PR, so the commit before it has no button to click.
-   A link with a bold part renders as one `<a>`, with the `<b>` inside it. `packages/roosterjs-content-model-dom/test/endToEndTest.ts` "Link with partial bold" (#3297). ✅ on `3dafc3a`, in `bold-part-of-link`.
-   Bold on the text of a heading that's bold turns bold off. `toggleBoldTest.ts`, the second test named "With separate selection", on an `h1`. Not checked with rooster yet.

One Ctrl+Z undoes each change. That's the map's house rule, not a test's, and it held in every scenario.

Needs maintainer confirmation:

-   **Ctrl+B on all of a list item's text leaves its number bold** when the bold is on the item itself (#3596). In `ctrl-b-bold-list-item`, the text turns regular (`font-weight` 400), which #3596 expects, but the number stays bold (700): `toggleBold` leaves out the item's own format, which the number is drawn with, though font, size, and color include it. `toggleBoldTest.ts` asserts turning bold off in a plain paragraph and on a bold `h1`'s text, but not in a list item. `_checks/ctrl-b-bold-list-item-number.json` adds the regular number #3596 expects, and fails on master on purpose.
-   **Ctrl+U can't take the underline off a word when the underline is on the heading itself** (#3597), as with `<h2 style="text-decoration: underline">`, which Edge writes when you copy an underlined heading from a web page. In `ctrl-u-heading-own-underline`, "planning" stays underlined. `toggleUnderline` reads only each word's own format, and the heading draws its underline with a `<u>` around all of its text, which a word inside can't cancel. With the underline inside the heading instead, `ctrl-u-word-in-underlined-heading` takes it off and leaves the rest underlined, the result #3597 expects; `toggleUnderlineTest.ts` asserts that only in a plain paragraph. `_checks/ctrl-u-heading-own-underline-removes.json` adds that result for the heading's own underline, and fails on master on purpose. In both scenarios, that the heading stays a heading is an assumption, and so, in `ctrl-u-heading-own-underline`, is that it keeps its text.
-   **Bold on part of a link keeps the link whole, with the bold inside it** (`bold-part-of-link`, which proves #3297 above). The bug report #3292, which #3297 fixed, expects it, and #3297's test asserts how such a link renders, but no test clicks Bold on part of a link.
-   **With just a caret inside a word, Bold bolds that whole word, and nothing else** (`bold-caret-in-word`). `formatSegmentWithContentModel` grows the caret to its word for every button on this page (`adjustWordSelectionTest.ts` "Adjust Multiple Words"), but tests assert the whole word only for Capitalize Each Word and for Clear format (see the `clear-format` area); none drives a toggle with a caret inside a word.
-   **Bold on all of a regular list item's text bolds the text** (`bold-list-item-text`). `toggleBoldTest.ts` has no list item. Whether the number should bold too is #3596's question; today it doesn't. `bold-list-item-text` doesn't check the number, but `diff` compares each number's style, so a change to `toggleBold` for #3596 shows up there, as #3596 points out it would.
-   Expected results in Safari, Firefox, Android, and iOS, and with Cmd on a Mac.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The ribbon starts on **Main**, which has the same buttons as the Text tab under the same labels. Scenarios click **Text** first, so a step can't match a button on another tab.
-   The ribbon gives its buttons no `title`, and most Text tab buttons show only an icon, but each has its name as an `aria-label`, so steps click them with `label`. Change capitalization's choices are menu items, clicked by their text.
-   Whether a button shows as pressed comes from the format state, outside the editor. A `dom` check with `"page": true` reads it: the ribbon gives a pressed button the class `is-checked`, such as `button[aria-label="Bold"].is-checked` after Ctrl+B and typing on `265593d`. No scenario here checks it yet.
-   RoosterJS writes bold, italic, underline, and strikethrough as `<b>`, `<i>`, `<u>`, and `<s>` inside the paragraph, so the paragraph's own `fontWeight` reads 400 around a bold word. Check what the text shows with `css` and `"effective": true`.
-   CSS can't take an underline off part of an element that draws it ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/text-decoration)): a word inside a `<u>` with its own `text-decoration: none` still shows the line. That's why, in #3597, a second Ctrl+U, which gives "planning" its own `text-decoration: none`, still changes nothing you can see.
-   Ctrl+U in `ctrl-u-heading-own-underline` leaves the editor's HTML as it was, and one Ctrl+Z after it undoes the paste (seen with rooster on `3dafc3a`).
-   After a paste, the "(Ctrl)" paste options button shows, and Ctrl opens its options, even in a shortcut such as Ctrl+B (see [`SKILL.md`](../SKILL.md#drive)). Press Escape before a shortcut, as the scenarios do.
-   Typing a web address and then a space turns it into a link, because the demo turns on AutoFormat's `autoLink` (`controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`). That's how `bold-part-of-link` makes its link.
-   With only a caret and no word around it, a Text tab button changes nothing on screen until you type, which is the `pending-format` area. A scenario that ends that way can't show the format; type first.
-   The steps have only run on Windows 11. They select with ArrowLeft and Shift+ArrowLeft from the end of a line, which move the same way everywhere, not Ctrl+ArrowRight, which stops at the start of the next word on Windows but at the end of the current one on Linux. They press shortcuts as `ControlOrMeta`, Playwright's name for Ctrl, or Cmd on a Mac. To put the caret at the end of a heading or a list item, they click it: the click lands in its middle, past the end of a short line. macOS isn't checked. There, Playwright replays Home and End as the Mac commands `scrollToBeginningOfDocument:` and `scrollToEndOfDocument:`, which don't move the caret, so no step uses them.
-   rooster drives Edge on the machine it runs on, so on Windows it can't check Cmd shortcuts the way a Mac sees them: the shortcut plugin reads Cmd only when the editor's environment says Mac.
