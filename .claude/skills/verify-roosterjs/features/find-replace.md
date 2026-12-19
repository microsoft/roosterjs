# Find and replace

A user finds text in the editor and replaces it. They type what to find, and every match is highlighted as they type; Match Case and Whole Word narrow the matches; Next and Previous mark one match at a time and scroll to it; and Replace changes the marked match, or Replace All changes every match, each as one undo step. RoosterJS provides the plugin, `FindReplacePlugin`, and the three functions a host's find bar calls, `find`, `moveHighlight`, and `replace`, but no find bar: the demo's is a pane in the side pane's API Playground.

Status: 🟢 completed. 12 scenarios pass with rooster on `265593d` (2026-12-18). There's no past fix to calibrate on: find and replace came in #3190 (November 2025), and its one later change, #3240, doesn't change what a person sees (see [Driving it with rooster](#driving-it-with-rooster)). Two findings need maintainer confirmation: Whole Word doesn't count a semicolon as the end of a word, and Find misses text whose space the editor wrote as `&nbsp;`, such as the space after a bold word. Still unchecked: Previous after Next, and Previous from the first match to the last; the scroll to a marked match; matches in lists, table cells, and entities; replacing with nothing; finding again after a paste, an undo, or a format change; a browser without the CSS Custom Highlight API; macOS; and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

`FindReplacePlugin` (`plugins/findReplace/FindReplacePlugin.ts`) keeps the matches in a `FindReplaceContext`, which the host makes with `createFindReplaceContext` (`plugins/findReplace/createFindReplaceContext.ts`) and passes to the plugin and to each function:

-   **Find**: `find(editor, context, text, matchCase, wholeWord)` (`plugins/findReplace/find.ts`) finds every match in the editor's editable text and highlights it; text that isn't editable, such as an entity's, is skipped (`DOMHelperImpl.getRangesByText` in `core/editor/core/DOMHelperImpl.ts`, which calls `getRangesByText` in `dom/domUtils/getRangesByText.ts`). A match can run across formatting inside a block, but not from one block into the next, such as from one paragraph, list item, or table cell into another; a line break, a horizontal line, or an image ends one too (`SplittingTags`). Without Match Case, case doesn't matter. With Whole Word, a match needs a space, one of `. , ? ! : " ( ) [ ] \ /` (`isPunctuation` in `dom/domUtils/stringUtil.ts`), or the edge of its block, a line break, a horizontal line, or an image on each side. A new find marks no match.
-   **Highlights**: every match gets `background-color: yellow`, and the marked one `background-color: orange`, unless the host passes `findHighlightStyle` and `replaceHighlightStyle`. They're CSS Custom Highlight API ranges, `::highlight(roostersFindHighlight)` and `::highlight(roostersReplaceHighlight)` (named in `plugins/findReplace/utils/constants.ts` and registered by `plugins/findReplace/utils/HighlightHelperImpl.ts`), not elements, so they don't change the editor's HTML. In a browser without `CSS.highlights`, nothing is highlighted, but find and replace still work.
-   **Next and Previous**: `moveHighlight(editor, context, forward)` (`plugins/findReplace/moveHighlight.ts`) marks the next or the previous match and wraps around at either end; with no match marked, Next marks the first and Previous the last. It scrolls the marked match into view, 20px from the edge unless the host passes another `scrollMargin` (`plugins/findReplace/utils/setMarkedIndex.ts`).
-   **Replace and Replace All**: `replace(editor, context, replaceText, replaceAll)` (`plugins/findReplace/replace.ts`). With a match marked, Replace changes it and marks the match after it, or the first match after it replaces the last one; with none marked, it only marks the first. Replace All changes every match. The new text goes where the match starts and takes that text's format, and the rest of the match is removed (`plugins/findReplace/utils/replaceTextInRange.ts`). A replace takes an undo snapshot before and after, so one Ctrl+Z undoes it, and reports a `contentChanged` whose source is `Replace` and whose `data` is the new text.
-   **Keeping the matches current**: while a find is on, typing finds the matches in the paragraph you type in again, a content change that comes without a Content Model finds them all again, and a rewrite from the model finds them in the blocks it added (`FindReplacePlugin.onPluginEvent`, `plugins/findReplace/utils/updateHighlight.ts`). Each new find clears the mark; a replace's own content change, from `Replace`, doesn't start one. Each change to the matches or the mark fires `findResultChanged`, with the matches, the marked one's index, and, after a replace, where the last replacement ended (`alternativeRange`).

The demo's pane (`controlsV2/sidePane/apiPlayground/findReplace/FindReplacePane.tsx`) is its only UI. The plugin is always on: `MainPane` makes one context and one plugin when the demo starts, and gives that plugin to every editor it creates (`controlsV2/mainPane/MainPane.tsx`), and Editor Options doesn't list it. In the pane:

-   **Find:** finds as you type: each keystroke calls `find`, which clears the mark.
-   **Match Case** and **Whole Word** are checkboxes that find again when you click them.
-   **Results Found:** shows how many matches there are, or "_n_ / _total_" while one is marked, from `findResultChanged`.
-   **Previous** and **Next** call `moveHighlight`. When the mark wraps around, and on a first Previous, the pane adds "You have passed the end of the document."
-   **Replace** is a checkbox that shows **Replace with:** and the **Replace** and **Replace All** buttons, which call `replace`. The buttons are disabled while there are no matches. When a replace leaves no match marked, the pane puts the caret after the last replacement.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html#api/findReplace>, which opens the demo with the Find and Replace pane showing, or <http://localhost:3000/#api/findReplace> after `yarn start`.
2. Type some text in the editor, such as `One test, one Test, one testing.`
3. From the demo without that address, click **Show side pane**, on the right edge, then **API Playground**, and under "Select an API to try", pick **Find and Replace**. Or click the list, press Escape, and press F, as the scenarios do.
4. Type in **Find:**. Each match turns yellow as you type, and **Results Found:** counts them.
5. Check **Match Case** or **Whole Word** to narrow the matches.
6. Click **Next** or **Previous** to mark a match. It turns orange, and the count says which one it is, such as "1 / 3".
7. Check **Replace**, type the new text in **Replace with:**, and click **Replace** for the marked match or **Replace All** for every match. With no match marked, the first Replace only marks the first match.
8. To undo a Replace or a Replace All, click in the editor and press Ctrl+Z (Cmd+Z on a Mac) once.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives find and replace with scenarios: JSON files of steps a user takes, played with `play`. Each scenario types its text in the editor, opens the pane with clicks and keys, types in its boxes, and clicks its checkboxes and buttons. Every step acts like a user, through the mouse and the keyboard, never through editor APIs.

The pane is in the API Playground, but it doesn't replay a sample: a person types in it and clicks it, and it calls the same `find`, `moveHighlight`, and `replace` a host's find bar would. So these scenarios drive the demo's user path for find and replace.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/find-replace/next-then-replace.json
yarn rooster screenshot            # the whole page: the highlights, the orange mark, and the pane
yarn rooster play tools/rooster/scenarios/find-replace/next-then-replace.json --checks tools/rooster/scenarios/find-replace/_checks/next-then-replace.json
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/find-replace/`](../../../../tools/rooster/scenarios/find-replace/)); each types its text in the editor, opens the pane, and types in Find:

-   `replace-all`: finds `test` in "One test, one Test, one testing." and replaces all with `check`.
-   `match-case-and-whole-word`: finds `test` in "One test. One Test. One testing." with Match Case and Whole Word, and replaces all with `exam`.
-   `match-case-only`: finds `cat` in "A cat, a Cat, a category." with Match Case, and replaces all with `dog`.
-   `whole-word-only`: finds `cat` in "A cat, a Cat, a category, a cat; done." with Whole Word, and replaces all with `dog`. It backs a finding.
-   `replace-marks-then-replaces`: finds `cat` in "cat, cat, cat." and clicks Replace twice.
-   `next-then-replace`: the same, but clicks Next twice, then Replace once.
-   `previous-then-replace`: the same, but clicks Previous once, then Replace once.
-   `next-wraps-around`: finds `cat` in "cat, cat.", clicks Next three times, then Replace.
-   `replace-across-formatting`: finds `test` in "One test here.", whose `es` is bold, and replaces all with `exam`.
-   `no-match-across-paragraphs`: finds `test` in "test te" and, on the next line, "st", and replaces all with `exam`.
-   `type-during-find`: finds `cat` in "cat", then types " and cat" in the editor and clicks Replace All.
-   `space-after-bold-word`: finds `two three` in "one two three; two three.", whose first `two` is bold, and replaces all with `2 3`. It backs a finding.

They aren't in the default `diff`, which plays `tools/rooster/samples/`. For any change to find and replace, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/find-replace
```

Checks can't see the highlights, and the ones here don't read the pane or its count (see Gotchas), so they read what Replace leaves in the editor:

-   `text` for the editor's text after the replacements.
-   `css` with `piece` for the format the new text takes, and `dom` for what's left of the formatting, such as no `b`.
-   `model` with a `where`, such as `{ "blockType": "Paragraph" }`, and a `count`.
-   `undo` and `noPageErrors`.

There's no kept case for find and replace, and no fix to prove. The feature came in #3190 on 2025-11-06, and the one change to its code since, #3240, stopped falling back to the global `window` when the editor's document has none, which can't happen in the demo.

On `265593d`, with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `dfe3698`, all 12 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`), and every one kept the house rules: no page errors, and one Ctrl+Z undid the last change. Two of them hold a finding in a second checks file, whose basis is an assumption and which fails on master on purpose: `whole-word-only-semicolon.json` and `space-after-bold-word-nbsp.json` (see Gotchas). `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/find-replace`, found no differences.

A find and replace bug's PR gives its starting content as a scenario (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)): it adds the scenario to `tools/rooster/scenarios/find-replace/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the steps out as what a person types and clicks on the public demo and on the PR's preview, such as: `cat, cat, cat.` in the editor, then Show side pane, API Playground, and Find and Replace, `cat` in Find, Next, Replace, `dog` in Replace with, and the Replace button.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/findReplace/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `test/findReplace`. None of these tests are Chrome-only. Most of them give the functions a mock editor, so they assert what reaches the editor, not what a person sees:

-   Without Match Case or Whole Word, Find matches in any case and inside longer words. `packages/roosterjs-content-model-dom/test/domUtils/getRangesByTextTest.ts` "Find text without matchCase and wholeWord". ✅ on `265593d`: test, Test, and the test in testing.
-   With Match Case and Whole Word, Find matches only the same case and whole words, and a word can end at a space, a period, or the end of its block. `getRangesByTextTest.ts` "Find text with matchCase and wholeWord". ✅ on `265593d`, before a period.
-   Find matches text that runs across formatting, but not from one block into the next. `getRangesByTextTest.ts` "Find text across multiple text nodes under different parents" and "Find text across multiple blocks". ✅ on `265593d`.
-   Find skips text that isn't editable. `getRangesByTextTest.ts` "Find text in editable only"; `packages/roosterjs-content-model-core/test/editor/core/DOMHelperImplTest.ts` "DOMHelperImpl.getRangesByText" › "call getRangesByText". Not checked with rooster yet.
-   With no match marked, Next marks the first, each Next after it marks the next one, and Next from the last wraps to the first; with no match marked, Previous marks the last. `moveHighlightTest.ts` "move forward from -1", "move forward", "move forward with wrap around", and "move backward from -1". ✅ on `265593d`, by which match Replace then changes. Previous after Next, and Previous from the first match to the last: "move backward" and "move backward with wrap around". Not checked with rooster yet.
-   With no match marked, Replace only marks the first match. `replaceTest.ts` "initial replace". ✅ on `265593d`: two clicks replaced only the first match.
-   Replace changes the marked match and marks the one after it. `replaceTest.ts` "replace once" and "replace next", which both replace a match that has another after it. ✅ on `265593d` for the change; the orange mark on the next match shows in the screenshots. After the last match is replaced, the first is marked (`replace.ts`), as `previous-then-replace`'s screenshot shows; no test has that case.
-   Replace All changes every match. `replaceTest.ts` "replace all", which starts with the first match marked. Right after a find none is, and Replace All's first pass marks the first, as "initial replace" shows for Replace. ✅ on `265593d`, right after a find.
-   A replacement of another length leaves the other matches in the same text where they were. `utils/replaceTextInRangeTest.ts` "adjusts other ranges after replacement, replace with a different length of text". ✅ on `265593d`: check replaced test three times in one line.
-   A replacement for a match that runs across formatting goes where the match starts, in that text's format, and the rest of the match is removed. `utils/replaceTextInRangeTest.ts` "adjusts other ranges after replacement, replace with a different length of text, under multiple nodes". ✅ on `265593d`: exam came out plain, and the bold `es` was gone.
-   While a find is on, typing finds the matches in that paragraph again. `FindReplacePluginTest.ts` "input event with current find"; `utils/updateHighlightTest.ts` "searching, has existing ranges, has removed elements, has added elements". ✅ on `265593d`: Replace All changed the `cat` typed after the find too.
-   A replace takes an undo snapshot before and after it, and reports a content change from `Replace`. `replaceTest.ts` "replace once". ✅ on `265593d`: rooster saw the content change from `Replace`, and one Ctrl+Z undid each Replace and Replace All.
-   By default, every match is highlighted yellow and the marked one orange. `FindReplacePluginTest.ts` "init and dispose" › "initialize and dispose". Seen in rooster's screenshots on `265593d`; no check can read a highlight.

Needs maintainer confirmation:

-   Match Case alone and Whole Word alone. No test checks which matches Match Case finds without Whole Word, or Whole Word without Match Case: `getRangesByTextTest.ts` turns both off or both on, and the tests that set just one mock the matching. On `265593d`, Match Case alone still matches inside longer words (category became dogegory), and Whole Word alone matches in any case; `match-case-only` and `whole-word-only` check those as assumptions.
-   Whether Whole Word should count a semicolon, a hyphen, an apostrophe, or a curly quote as the end of a word (see Gotchas).
-   Whether Find should match a space that the editor wrote as `&nbsp;` (see Gotchas).
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   Ctrl+F is the browser's own find, which searches the whole page and doesn't replace. The editor has no find shortcut; the demo's pane is the way in.
-   The pane is an option in API Playground's list, a `<select>`. A `select` step picks it now, but the scenarios here were written before it: they click the list, press Escape, which closes its popup if one opened, and press F, which picks Find and Replace, the only option that starts with F. A person can do the same, or pick it with the mouse.
-   The highlights aren't elements, so no check can see which matches are highlighted. The pane isn't in the editor, so a check reads the Find box and the count only with `"page": true`, which the checks here were written before. Check what Replace leaves in the editor instead, and take a screenshot, which shows the whole page, for the highlights and the count.
-   The pane's boxes and buttons have no labels, so steps click them with Playwright selectors, such as `div:text-is('Find:') > input` and `button:text-is('Replace All')`. The checkboxes do have labels: `{ "label": "Match Case" }` works, and `{ "label": "Replace" }` is the Replace checkbox, not the button.
-   Typing in the pane is slow: rooster reads the editor after each keystroke typed outside it, under two keystrokes a second. Keep what you find short.
-   The Find box finds again on every keystroke, which clears the mark, so type what to find before you click Next or Previous.
-   With no match marked, the first Replace only marks the first match (`replaceTest.ts` "initial replace"). A scenario that wants a replacement from one click clicks Next first.
-   Any new find clears the mark: typing in Find or in the editor, an undo or a redo, or another content change that comes without a Content Model. rooster's undo check is one: it presses Ctrl+Z, and a session then presses redo, so a `screenshot` after `play --checks` shows the matches without the orange mark. The screenshot `play` saves, taken before the undo check, has it; or play without `--checks` before you take one.
-   After a click in the pane, keys go to the pane's control, not the editor. A step that types in the editor clicks in it first, as `type-during-find` does; rooster's undo check focuses the editor itself.
-   Replace and Replace All are disabled while there are no matches, and rooster blocks a step that clicks a disabled control, so a scenario needs a match left for its last click. That's why `space-after-bold-word` has a second, plain `two three`.
-   After a Replace, the pane shows only the total, such as "Results Found: 2", though the next match is marked orange: its click handler resets its own marked index (`currentIndex`) after the plugin's `findResultChanged` set it (`FindReplacePane.tsx`). That's the demo's pane, not the plugin.
-   Whole Word takes only spaces and `. , ? ! : " ( ) [ ] \ /` as the edges of a word (`isPunctuation` in `dom/domUtils/stringUtil.ts`, which the picker uses too). So on `265593d`, Whole Word skips the `cat` in `cat;`, and by the same code it skips one before a hyphen or an apostrophe, or inside curly quotes. Needs maintainer confirmation; `_checks/whole-word-only-semicolon.json` assumes the `cat` before the semicolon should match, and fails on master on purpose.
-   The editor writes some spaces as `&nbsp;`, such as the one after a word whose bold ends: on `265593d`, `space-after-bold-word` leaves `one <b>two</b>&nbsp;three; 2 3.`. Find compares the text as the DOM has it, so the space you type in Find doesn't match `&nbsp;`, and Find `two three` matches only the plain one. Needs maintainer confirmation; `_checks/space-after-bold-word-nbsp.json` assumes both should match, and fails on master on purpose.
-   The steps ran on Windows, and macOS isn't checked. On a Mac, Playwright 1.65.1 sends Escape to Edge and Chrome as `cancelOperation`, sends Cmd+B and typed characters with no editing command, and sends Enter with none, since it drops every `insert…` command (`chromium/crInput.ts`). Whether the list picks Find and Replace on F there isn't checked either.
