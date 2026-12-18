# Auto-format

As a user types, the editor turns some patterns into formatting. `*` or `1.` and a space at the start of a paragraph start a bulleted or numbered list. A web address, a `tel:` number, or a `mailto:` address becomes a link when you type a space or press Enter after it. `--` between words becomes an em dash, `1/2` becomes `½`, and the suffix of an ordinal such as `20th` turns superscript. `---` on a line of its own and Enter make a horizontal line. The first letter of a right-to-left script, such as Hebrew, turns its paragraph right to left, or a whole list when it's in the first item. Each of these is its own undo step, so Ctrl+Z right after it, or Backspace right after most of them, takes it back. `AutoFormatPlugin` does all of it through the Content Model. How a list behaves once it exists is the lists area, and replacing typed strings such as `;)` is the custom-replace area.

Status: 🟡 drafted. 9 of 14 scenarios are ✅ proven with rooster on `3dafc3a` (2026-12-17), and checks on them caught four fixed bugs on the commits before the fixes: #3241, #3213, #3129, and #2837 (see [Driving it with rooster](#driving-it-with-rooster)). #3513, which lets a list's first item set the whole list's direction, is proven in the lists area's map. The other five scenarios record what the editor does today for maintainers to confirm: `numbering-from-1-dot`, since no test types `1.` itself; `triggers-in-table-cells` and `fraction-in-code`, since no test says what the list and horizontal line triggers should do in a table cell, or what any trigger should do in code; `undo-with-backspace-and-ctrl-z`, since the tests assert how the undo works but not what you see after it; and `link-turned-off-then-enter`, since AutoFormat's tests expect no link on Enter with Link off, and the editor still makes one. Three findings, two smaller questions, and four results no test asserts need maintainer confirmation, listed at the end of [Driving it with rooster](#driving-it-with-rooster) and explained under [Gotchas](#gotchas). Still unchecked: the other bullet and numbering triggers (such as `-`, `->`, `a)`, `i.`, and `(1)`), Tab as a trigger, continued numbering, Remove List Margins, auto link on paste, Unlink, ¼ and ¾, the other horizontal line characters, auto direction after Backspace or Delete, composition with an IME, browsers other than Edge, and macOS. Expected results come from existing tests, or for #3241 from its own description; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

`AutoFormatPlugin` (`plugins/autoFormat/AutoFormatPlugin.ts`) takes `AutoFormatOptions` (`plugins/autoFormat/interface/AutoFormatOptions.ts`, which adds to `types/parameter/AutoLinkOptions.ts`). Every option is off unless the host turns it on. The demo turns on all of them except Unlink and Remove List Margins (`autoFormatOptions` in `controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`), under these labels in Editor Options:

| Option               | Label in the demo   | In the demo | What it does                                                |
| -------------------- | ------------------- | ----------- | ----------------------------------------------------------- |
| `autoBullet`         | Bullet              | on          | Bulleted lists from `*`, `-`, `>`, and others               |
| `autoNumbering`      | Numbering           | on          | Numbered lists from `1.`, `a)`, `(i)`, and others           |
| `autoLink`           | Link                | on          | Links from web addresses                                    |
| `autoUnlink`         | Unlink              | off         | Backspace right after a link removes the link               |
| `autoHyphen`         | Hyphen              | on          | `--` between words becomes an em dash                       |
| `autoFraction`       | Fraction            | on          | 1/2, 1/4, and 3/4 become ½, ¼, and ¾                        |
| `autoOrdinals`       | Ordinals            | on          | The suffix of 1st, 2nd, 3rd, and 4th turns superscript      |
| `autoTel`            | Telephone           | on          | Links from `tel:` numbers                                   |
| `autoMailto`         | Email               | on          | Links from `mailto:` addresses                              |
| `removeListMargins`  | Remove List Margins | off         | A list that auto-format starts gets no top or bottom margin |
| `autoHorizontalLine` | Horizontal Line     | on          | `---` and the like, then Enter, make a horizontal line      |
| `autoDirection`      | Auto Direction      | on          | The first strong character sets the paragraph's direction   |

What sets each one off:

-   **A typed space**: an `input` event that inserts a space with a collapsed selection (`handleEditorInputEvent`). AutoFormat looks at the text before the caret and applies the first of these that matches, in this order, and only that one (#2956):

    1. Lists (`list/keyboardListTrigger.ts`, `list/getListTypeStyle.ts`, `list/getNumberingListStyle.ts`), only when the paragraph's first text is the trigger. Bullets: `*` disc, `-` dash, `--` square, `->` long arrow, `-->` double long arrow, `=>` unfilled arrow, `>` short arrow, and `—` hyphen. Numbers: `1`, `a`, `A`, `i`, or `I` followed by `.`, `)`, or `-`, or inside `()`, start a list in that style. Another number continues the numbering of the list above when it's that list's next number, such as `3.` after a list of two items: right after the list, it adds an item; with a paragraph between them, it starts a new list at that number. The list comes from `setListType`, `setModelListStartNumber`, and `setModelListStyle` (`packages/roosterjs-content-model-api/lib/modelApi/list/`).
    2. Links: `promoteLink` and `getLinkUrl` (`packages/roosterjs-content-model-api/lib/modelApi/link/`) link the last word when it's a web address (`matchLink`: http, https, `www.`, ftp, and others; `www.` gets `http://` in front), a `tel:` number, or a `mailto:` address. They leave a word that's already a link alone (#3129).
    3. Hyphen (`hyphen/transformHyphen.ts`): `--` between two words, or between spaces, becomes an em dash.
    4. Fractions (`numbers/transformFraction.ts`): 1/2, 1/4, and 3/4 become ½, ¼, and ¾.
    5. Ordinals (`numbers/transformOrdinals.ts`): the suffix turns superscript when it's the right one for the number.

    When a list or a link would apply, AutoFormat handles that input event alone (`willHandleEventExclusively`, #3162), so other plugins, such as an auto-correct a host adds, don't act on the same space. Since #3213, that check reads the text with `getPromoteLink` and changes nothing.

-   **Tab** without Shift (`handleKeyDownEvent`): lists, then links. A list from Tab takes the Tab, so it doesn't also indent. AutoFormat has linked on Tab and Enter since #3026.
-   **Enter**: a horizontal line (`horizontalLine/checkAndInsertHorizontalLine.ts`), then links. Three or more of one of `-`, `=`, `_`, `*`, `~`, or `#`, alone in a paragraph outside a list, become an `hr` styled for that character (`insertHorizontalLineIntoModel` in `packages/roosterjs-content-model-api/lib/modelApi/block/`), and the Enter makes the line instead of a new paragraph. The Edit plugin has its own step that links a web address on Enter (`plugins/edit/inputSteps/handleAutoLink.ts`, #2837, from before #3026), whatever AutoFormat's options say. The demo registers AutoFormat first (`getToggleablePlugins` in `controlsV2/mainPane/MainPane.tsx`), so AutoFormat links the word before the Edit plugin's step looks at it: on `3dafc3a`, rooster reports the Enter's content changes as `AutoLink`, then `Keyboard`.
-   **Backspace**, with Unlink (`link/unlink.ts`): Backspace right after a link removes the link and keeps its text.
-   **A paste** (`handleContentChangedEvent`, `link/createLink.ts`): after a paste, the last word before the caret becomes a link if it's an address the link options allow.
-   **Any typed character**, with Auto Direction (`handleAutoDirection`): the first strong character of a paragraph sets its direction with `setDirection(editor, 'auto')` (`api/block/setDirection.ts`; `getTextDirection` in `packages/roosterjs-content-model-api/lib/modelApi/block/setModelDirection.ts`). In a list, only the first item decides, and it sets the whole list (#3513). It runs for typed text, at the end of a composition, and after Backspace or Delete. A table cell's paragraphs decide for themselves.

Undo: each auto-format changes the model through `formatContentModel`, which takes an undo snapshot of the typed characters before the change and another after it (`core/coreApi/formatContentModel/formatContentModel.ts`). Lists, dashes, fractions, ordinals, and horizontal lines also set `canUndoByBackspace`, so Backspace right after them, with the caret where the auto-format left it, becomes an undo (`core/corePlugin/undo/UndoPlugin.ts`). Links and direction don't set it.

A list from auto-format also sets announce data, which the demo reads out as "Auto corrected Bullet" or "Auto corrected 1" (`AnnounceStringMap` in `controlsV2/mainPane/MainPane.tsx`; the announcements area).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor. At the start of an empty paragraph, type `*` or `1.` and a space, then your text. Anywhere in a paragraph, type `www.bing.com`, `tel:5551234567`, or `mailto:someone@example.com` and a space; `Hello--world` and a space; `1/2` and a space; or `20th` and a space. On a line of its own, type `---` and press Enter. At the start of a paragraph or of a list's first item, type a Hebrew or Arabic word.
3. Press Ctrl+Z right after one, or Backspace right after a list, dash, fraction, ordinal, or horizontal line, to take it back.
4. To change which ones run, click **Show side pane** at the right edge, then **Editor Options**, open **Plugins**, and use the checkboxes under **AutoFormat**: Bullet, Numbering, Link, Unlink, Hyphen, Fraction, Ordinals, Telephone, Email, Remove List Margins, Horizontal Line, and Auto Direction. The URL `#options` opens that pane. Each change recreates the editor (`resetEditorPlugin` in `controlsV2/mainPane/MainPane.tsx`).

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives auto-format with scenarios: JSON files of steps a user takes, played with `play`. A step types text, presses keys, or clicks: the editor, a ribbon button by its `aria-label`, a dialog button or a side pane item by its text, a table cell, or a checkbox by a CSS selector. Every step acts like a user, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/auto-format/bullet-from-asterisk.json --checks tools/rooster/scenarios/auto-format/_checks/bullet-from-asterisk.json
yarn rooster down
```

`play` reloads the demo, so each scenario starts with an empty editor and the demo's options. It says what each step did, including the content changes the editor reported: `AutoFormat` for a list or a horizontal line, `AutoLink` for a link, and `Format` for a dash, a fraction, an ordinal, or a direction.

Scenarios ([`tools/rooster/scenarios/auto-format/`](../../../../tools/rooster/scenarios/auto-format/)), each from an empty editor:

-   `bullet-from-asterisk`: `*` and a space, then a word: a bulleted list with a disc bullet.
-   `numbering-from-1-dot`: `1.` and a space, then a word: a numbered list from 1.
-   `links-on-space`: a web address, a `tel:` number, and a `mailto:` address, each with a space, then a word and Enter: three links.
-   `link-on-enter`: a web address and Enter, then a word: a link, and the word on a new line.
-   `link-keeps-its-address`: Insert, Insert link, a link that shows `www.bing.com` but goes to `https://www.example.com/`, then Enter: the link keeps its address.
-   `hyphen-between-words`: `Hello--world` and a space, then `wait -- what` and a space: two em dashes.
-   `fraction-one-half`: `1/2` and a space, then a word: ½.
-   `ordinals`: `20th` and `111th`, each with a space, then Enter: the th of 20th is superscript.
-   `horizontal-line-from-dashes`: `---` and Enter, then the same in a numbered list's item: one horizontal line, and `---` stays text in the list.
-   `direction-from-first-letter`: a Hebrew word, then Enter: the paragraph is right to left.
-   `undo-with-backspace-and-ctrl-z`: Backspace right after `*` and a space, and Ctrl+Z right after `1.` and a space: no lists, and the typed characters stay.
-   `triggers-in-table-cells`: `*` and a space in A1, and `---` with Enter in B1, of a table from the ribbon: a list and a horizontal line in the cells.
-   `fraction-in-code`: `x = 1/2` made code from the Paragraph tab, then a space and Enter: the text stays in code (see Gotchas for what happens to it).
-   `link-turned-off-then-enter`: Link turned off in Editor Options first, then a web address and a word, Enter, another web address, Enter, and a word: no link from the space, and a link from the Enter.

They aren't in the default `diff`, which plays `tools/rooster/samples/`. For any change to auto-format, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/auto-format
```

How the scenarios keep the undo house rule: rooster's undo check follows the undo step an auto-format adds ([README](../../../../tools/rooster/README.md#scenarios)), but the scenarios were written before it did, so each one ends where the editor's undo and rooster's agree either way.

-   After an auto-format that happens on every build the scenario is meant for, the last step types a word. The auto-format's snapshot after itself ends the undo step before it, so one Ctrl+Z takes back just that word.
-   When the auto-format may not happen, on a fix's base or on a build that changes a finding, the scenario ends with Enter (`links-on-space`, `ordinals`, `fraction-in-code`), or with a word typed right after Enter (`link-on-enter`, `link-keeps-its-address`, `link-turned-off-then-enter`). Enter is its own undo step either way. Where a link came before it, a plain word goes before that Enter, so Enter has nothing to link. A word typed last, after typing with no Enter between, would fail the house rule on the build without the auto-format, where the word just carries on the typing before it: `links-on-space` did on #3213's base before it ended with Enter.
-   A step that presses Ctrl+Z or Backspace is fine when a later step types: that typing becomes the last change.

Useful checks for auto-format (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `list`: each item's `listType`, `text`, and `markerText`, such as `•` or `1.`.
-   `css`: `listStyleType` on `ul` or `ol`; `direction` on a paragraph's `div`, a list, or an item; and for an ordinal, `verticalAlign` with `textContains` and `piece`, which reads just the suffix: `{ "kind": "css", "textContains": "20th", "piece": "th", "expect": { "verticalAlign": "super" } }`.
-   `dom`: `a` with its `text` and the `href` in `attributes`; `hr`, `td ul`, and `code`, with `count`.
-   `text`: `equals` for the characters after a dash, a fraction, or an undo.
-   `undo` and `noPageErrors`.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `1f7de1b`. Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/auto-format/_checks/), with the same name as the scenario and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/auto-format/links-on-space.json --checks tools/rooster/scenarios/auto-format/_checks/links-on-space.json --base e9292fc --candidate 52b7466
```

Each scenario's checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3241 (`28b2dd4` → `64b0b02`): in `ordinals`, the th of 20th stays on the line on the base, and the fix makes it superscript. From 20 up, the suffix rule reads the last digit, and the 0 of 20 counted as no number.
-   #3213 (`e9292fc` → `52b7466`): in `links-on-space`, the base makes no links at all, and the fix makes all three. The check that decides whether AutoFormat handles the space alone called `promoteLink`, which turns the word into a link in the model it reads; #3213 switched it to `getPromoteLink`, which only reads.
-   #3129 (`62dafa5` → `622a089`): in `link-keeps-its-address`, Enter changes the link's address to `http://www.bing.com` on the base, from its text, and the fix keeps `https://www.example.com/`.
-   #2837 (`78a0bf2` → `e109e8e`): in `link-on-enter`, Enter after a web address starts a new line but makes no link on the base, and the fix links it. #2832, the regression it fixes, reported this on the demo. On those commits, the Edit plugin's `handleAutoLink` makes the link, since AutoFormat didn't link on Enter until #3026; on `3dafc3a`, AutoFormat makes it first, so `link-on-enter` guards what a user sees rather than one plugin's step.

Every scenario also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change. #3513, the fix that lets a list's first item set the whole list's direction, is the lists area's to prove, and its map does; `direction-from-first-letter` covers a plain paragraph.

On `3dafc3a`, with the same harness tree, all 14 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`). `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/auto-format`, found no differences, and the house rules held on every sample. Three checks files add an assumption and fail on master on purpose: `_checks/ordinals-111th.json`, `_checks/fraction-in-code-stays-as-typed.json`, and `_checks/link-turned-off-then-enter-makes-no-link.json` (see Gotchas).

What rooster can't drive yet, or doesn't in a scenario here, and the manual route:

-   **The options.** The checkboxes under Editor Options, Plugins, AutoFormat have no `<label>` or `aria-label`, so a step reaches one by its place, with a `selector`. They sit in the order of the table above, under the cell with the AutoFormat label: `td:has(> div > label[for="autoFormat"]) > div:nth-child(4) > input[type="checkbox"]` is Link, from `div:nth-child(2)`, Bullet, to `div:nth-child(13)`, Auto Direction. Each click, and leaving the box, recreates the editor (`Plugins.tsx` in `controlsV2/sidePane/editorOptions/`), and `play` reloads the demo with its defaults, so the option steps go first, after **Show side pane**, **Editor Options**, and **Plugins**: `link-turned-off-then-enter` does that, and the house rules held after the editor was recreated. A selector by place breaks when the options move, so check the step still reaches the right box: there, the space after `www.bing.com` making no link shows that Link is off. Unlink is `div:nth-child(5)` and Remove List Margins `div:nth-child(11)`, the same way; no scenario here turns them on yet.
-   **Characters outside a US keyboard.** rooster types a letter a keyboard layout has, such as Hebrew or Arabic, as a key press that carries it, the way that layout does, so the editor's undo counts the typing. `direction-from-first-letter` still ends with Enter, which it needed before. An emoji, or Chinese, Japanese, or Korean text, goes in as text input without a key press, which the editor's undo doesn't count. An IME commits its text as a composition, which the editor's undo does count, but rooster doesn't compose, so an IME is still for trying by hand.
-   **Composition.** rooster doesn't compose with an IME, so auto direction at the end of a composition (`compositionEnd`) is unchecked.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/autoFormat/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `autoFormat/list`. None of the tests cited here are Chrome-only.

-   `*` and a space at the start of a paragraph make a bulleted list with a disc bullet and remove the `*`. `AutoFormatPluginTest.ts` "should trigger keyboardListTrigger" asserts the list item, its disc style, and the `*` gone. ✅ on `3dafc3a`.
-   Which list style the other bullets (`-`, `--`, `->`, `-->`, `=>`, `>`, `—`) and numbering styles (`1.`, `1-`, `1)`, `(1)`, and the same with `a`, `A`, `i`, and `I`) mean: `list/getListTypeStyleTest.ts` "should identify Dash" and the rest, and `list/getNumberingListStyleTest.ts`. Continuing the numbering: `list/getListTypeStyleTest.ts` "should continue a list " (right after the list) and "should not continue a list - has space between list" (despite its name, it expects a new list that starts at 3), and `list/keyboardListTriggerTest.ts` "trigger continued numbering list". Not a list: `1:1.` and `30%).` (`list/getNumberingListStyleTest.ts` "1:1. " and "30%). "), and the word "constructor" (#2690, `list/getListTypeStyleTest.ts` "\"Constructor\" should not trigger list"). Not checked with rooster yet.
-   `1.` means a decimal numbered list: `list/getListTypeStyleTest.ts` "should identify Decimal". That the trigger then makes the list and removes what you typed is asserted for `1)` (`AutoFormatPluginTest.ts` "should trigger keyboardListTrigger with auto numbering only") and for `*`. No test types `1.` itself, so `numbering-from-1-dot` checks the list and the missing `1.` as assumptions. ✅ on `3dafc3a` for the decimal numbers.
-   Tab triggers lists and links: `AutoFormatPluginTest.ts` "[TAB] should trigger keyboardListTrigger bullet " and "[TAB] should call promoteLink ". Shift+Tab doesn't, from the code (`if (!rawEvent.shiftKey)` in `handleKeyDownEvent`). Its test, "[TAB] should not trigger keyboardListTrigger - shift key", also sets `handledByEditFeature`, which stops the handler by itself, so no test checks Shift alone. Not checked with rooster yet.
-   A space after a web address, a `tel:` number, or a `mailto:` address makes a link; `www.` gets `http://`, and `tel:` and `mailto:` keep the text as the address. `AutoFormatPluginTest.ts` "should call promoteLink", "should call promoteLink with telephone | autoTel", and "should call promoteLink with mailto | autoMailto"; `packages/roosterjs-content-model-api/test/modelApi/link/promoteLinkTest.ts` "link segment with WWW", "telephone link", and "mailto link". A word that isn't an address stays plain: `promoteLinkTest.ts` "No link". ✅ on `3dafc3a`, and #3213 proven.
-   Enter after a web address makes a link. `AutoFormatPluginTest.ts` "[Enter] should call promoteLink " (it came with #3026, which made AutoFormat link on Enter; the Edit plugin's own step from #2837, `handleAutoLink`, has no test that checks its result). ✅ on `3dafc3a`, and #2837 proven. That Enter still starts a new line after the link isn't asserted for this case, so `link-on-enter` and `link-keeps-its-address` check it as an assumption.
-   A word that's already a link stays as it is. `packages/roosterjs-content-model-api/test/modelApi/link/promoteLinkTest.ts` "with link segment after link " (#3129; the name has two spaces after "with"). ✅ on `3dafc3a`, and #3129 proven.
-   With Unlink, Backspace right after a link removes it and keeps the text: `link/unlinkTest.ts` "link segment with hyperlink" and `AutoFormatPluginTest.ts` "should call unlink". After a paste, a link from the last word: `AutoFormatPluginTest.ts` "should call createLink" and `link/createLinkTest.ts` "link segment with WWW". Not checked with rooster yet.
-   With Link off, and Telephone and Email on as in the demo, a space after a web address makes no link: `AutoFormatPluginTest.ts` "should call promoteLink | autoTel" and "should call promoteLink | autoMailto", under "onPluginEvent - promoteLink". Neither does Enter, in AutoFormat: "[Enter] should call promoteLink | autoTel" and "[Enter] should call promoteLink | autoMailto" (#3026). ✅ on `3dafc3a` for the space (`link-turned-off-then-enter`, with Link turned off in Editor Options). In the editor, Enter still makes a link: a finding (see Gotchas).
-   `--` between two words, or between spaces, becomes an em dash. `AutoFormatPluginTest.ts` "should call transformHyphen" (`test--test`), and `hyphen/transformHyphenTest.ts` "with hyphen between spaces" under "formatTextSegmentBeforeSelectionMarker - transformHyphen" (`test -- test`). Not at the start or end of a word: that file's "with hyphen at the end" and "with hyphen at the start" check only that `transformHyphen` reports no change. ✅ on `3dafc3a` for both forms.
-   1/2 and a space become ½: `AutoFormatPluginTest.ts` "should call transformFraction". 1/4 and 3/4 change too, and 1/3 doesn't: `numbers/transformFractionTest.ts` "with fraction 1/4", "with fraction 3/4", and "with fraction invalid fraction 1/3" check only whether it changes. ✅ on `3dafc3a` for 1/2.
-   The suffix of 1st turns superscript, and the letters stay as typed: `AutoFormatPluginTest.ts` "should call transformOrdinals". Which ordinals change: 2nd, 3rd, 4th, 11th to 13th, 20th, 21st to 23rd, and 145th do, and 21th, 11st, and 2th don't (`numbers/transformOrdinalsTest.ts` "with 2nd", "with 20th" (#3241), "with 21st", "with 11th", "large number", "with 21th", "with 11st", and the rest, which check only whether it changes). For 20th, #3241's own description asks for the superscript, so the `ordinals` check for it has the basis `report`. ✅ on `3dafc3a` for 20th, and #3241 proven. No test covers 111th to 113th (see Gotchas).
-   `---` and Enter make a horizontal line with a 1px solid bottom border, 98% wide, and the other characters make their own styles; two characters, or mixed ones, don't; and not inside a list item. `horizontalLine/insertHorizontalLineIntoModelTest.ts` "should insert a horizontal line into the model", "should call createDivider and createContentModelDocument, -" and the other characters, and "should not insert horizontal line when inside a list item"; `AutoFormatPluginTest.ts` "Add divider ---", `Dont add divider __`, and `Dont add divider _-_`. ✅ on `3dafc3a` for `---`, outside and inside a list.
-   The first strong character sets a paragraph's direction. The plugin asks for auto direction after the first right-to-left character you type, at the end of a composition, and after deleting the first strong character (`AutoFormatPluginTest.ts` "updates direction after inserting the first RTL character", "updates direction after composition ends", and "updates direction after deleting the first strong character", which check that call), and auto direction makes right-to-left text right to left (`packages/roosterjs-content-model-api/test/publicApi/block/setDirectionTest.ts` "Properly detects rtl", with Arabic, and `packages/roosterjs-content-model-api/test/modelApi/block/setModelDirectionTest.ts` "uses RTL when the first strong character is RTL", with Hebrew). ✅ on `3dafc3a` for a typed Hebrew word. In a list, the first item sets the whole list, and later items don't change it: `AutoFormatPluginTest.ts` "preserves ltr direction in ol lists until the first item changes direction" and "preserves rtl direction in ol lists until the first item changes direction" (#3513; the names come from a template, with `ol` and `ul` versions). The lists area's map proves that one.
-   An auto-format is its own undo step, and Backspace right after one, with the caret where it left it, undoes it. The tests assert how: two undo snapshots, one marked for Backspace (`packages/roosterjs-content-model-core/test/coreApi/formatContentModel/formatContentModelTest.ts` "trigger addUndoSnapshot when has canUndoByBackspace and has valid range selection"; that the marked one comes first, before the change, is in the code, `formatContentModel.ts`); Backspace then calls undo (`packages/roosterjs-content-model-core/test/corePlugin/undo/UndoPluginTest.ts` "KeyDown event, Backspace, no ALT key, no CTRL key: undo auto complete"); and a horizontal line sets `canUndoByBackspace` (`horizontalLine/insertHorizontalLineIntoModelTest.ts` "should insert a horizontal line into the model"). What you see afterward, the characters you typed and no list, isn't asserted, so `undo-with-backspace-and-ctrl-z` checks it as an assumption. It held on `3dafc3a`, for Backspace after a bullet and Ctrl+Z after a number.
-   One Ctrl+Z undoes the last change after each scenario. That's the map's house rule; no test asserts it for auto-format. It held in every scenario.
-   Remove List Margins gives a list that auto-format starts no top or bottom margin, on the list and its item. `AutoFormatPluginTest.ts` "should trigger keyboardListTrigger with no margins". Not checked with rooster yet.

Needs maintainer confirmation. Three findings:

-   Whether 111th, 112th, and 113th should turn superscript, and 111st, 112nd, and 113rd shouldn't (see Gotchas).
-   Whether auto-format should change text inside code (see Gotchas).
-   Whether turning off Link should also stop links on Enter. AutoFormat's tests say it makes none, and the Edit plugin's step still makes one (`link-turned-off-then-enter`; see Gotchas).

Two smaller questions:

-   Whether the list and horizontal line triggers are meant to work inside table cells, as they do (`triggers-in-table-cells`; the code looks for lists within the cell, and no test covers a cell for these triggers).
-   Whether Backspace right after an auto link should undo it, as it does after a list, a dash, a fraction, an ordinal, or a horizontal line, and as it did before #2956 (see Gotchas).

Four results that no test asserts for these cases. Where a scenario checks one, its check is an assumption:

-   That Ctrl+Z or Backspace right after an auto-format leaves just the characters you typed (`undo-with-backspace-and-ctrl-z`). The tests assert the snapshots and the undo call, not what you see.
-   That Enter still starts a new line after a link it made or left alone (`link-on-enter`, `link-keeps-its-address`). The tests check the link, not the line.
-   That `1.` and a space make the list and remove the `1.` (`numbering-from-1-dot`). The tests type `1)` and `*`, and only say what `1.` means.
-   That Shift+Tab doesn't trigger a list or a link. Only the code says so, since its test also sets `handledByEditFeature`.

And expected results in Safari, Firefox, Android, iOS, and macOS, and with an IME.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The steps ran on Windows. macOS isn't checked: there, Playwright sends Home and End as scroll commands that don't move the caret, Shift+Home and Shift+End select to the start or end of the whole document, and Ctrl+Home and Ctrl+End have no Mac command (`macEditingCommands` in `playwright-core`). `fraction-in-code` presses End, so on a Mac it would scroll instead of moving the caret. The letter shortcuts are written `ControlOrMeta+a` and `ControlOrMeta+z`, which press Cmd on a Mac and Ctrl elsewhere.
-   The demo isn't a default host: it turns on every option but Unlink and Remove List Margins, and a host starts with all of them off. The Editor Options pane's **Typescript Code** shows only seven of them, without Telephone, Email, Remove List Margins, Horizontal Line, or Auto Direction (`controlsV2/sidePane/editorOptions/codes/AutoFormatCode.ts`), so don't copy options from there.
-   The trigger must be typed: the space has to come from an `input` event that inserts text (`handleEditorInputEvent`), so from the code, pasting `*` and a space doesn't start a list, though a paste can make a link.
-   One auto-format per space, the first that matches: at the start of a paragraph, `--` and a space make a square bullet, not a dash.
-   Lists only start from the paragraph's first text, so `1.` in the middle of a sentence stays as typed.
-   `--` between spaces turns into a dash one word later. Edge and Chrome type a space at the end of a line as a non-breaking space, and `transformHyphen` splits the text at regular spaces, so `wait --` and a space stay as typed until you type `what` and a space (seen with rooster on `3dafc3a`). `hyphen-between-words` types it that way.
-   Ordinals from 20 up use the last digit alone (`getNumericValue` in `numbers/transformOrdinals.ts`), so 111th, 112th, and 113th stay on the line, and 111st, 112nd, and 113rd turn superscript (seen with rooster on `3dafc3a`). English writes 111th, like 11th. #3106, "Fix superscript rule", made the rule read the last digit from 20 up, which is what makes 21st, 22nd, and 23rd work, and its description lists 11, 12, and 13 as the exceptions. Before it, the rule read the whole number, so 111th turned superscript, but, from the code, 21st didn't: `_checks/ordinals-111th.json` passes on `bf46671`, the commit before #3106. No test covers 111 to 113. Needs maintainer confirmation. `_checks/ordinals-111th.json` adds the assumption that 111th turns superscript, and fails on master on purpose.
-   Auto-format changes text inside code. `AutoFormatPlugin` doesn't check for code, so with `x = 1/2` in code (Paragraph tab, Code), the space after it makes `x = ½`, and `www.bing.com` in code becomes a link (seen with rooster on `3dafc3a`). Needs maintainer confirmation. `_checks/fraction-in-code-stays-as-typed.json` adds the assumption that code keeps what you typed, and fails on master on purpose. To put text in code from the ribbon, select it first: with just a caret, Code didn't put the text typed next in code (seen with rooster on `3dafc3a`), so `fraction-in-code` types first, then selects with Ctrl+A. That's the Code button, in the block-styles area: `toggleCodeTest.ts` "Collapsed selection" puts code on the caret, and no test covers the text typed next.
-   The triggers work inside table cells, as in a paragraph: `*` and a space make a list in the cell, and `---` with Enter a horizontal line (`triggers-in-table-cells`). The code expects cells: `getListTypeStyle` and `checkAndInsertHorizontalLine` stop their search for a list at the table cell. No test covers a cell for these triggers (auto direction has one: `AutoFormatPluginTest.ts` "updates a td paragraph independently of the outer list"), so the scenario's checks are assumptions, and whether that's the intent needs maintainer confirmation.
-   Backspace right after an auto link deletes the space and keeps the link: the link feature doesn't set `canUndoByBackspace`, and the demo's Unlink is off. After Enter, the Edit plugin's own link step would set it, but in the demo AutoFormat has already made the link, so it doesn't. Ctrl+Z takes the link back. #2956, which made a space trigger only one auto-format at a time, gave each one its own entry, and the link's entry doesn't set `canUndoByBackspace`. Before it, after `www.bing.com` and a space, Backspace gave back the plain text: seen with rooster on `d4a2c32`, the commit before #2956, and on `d7901fc`, #2956 itself, it deletes the space. Needs maintainer confirmation.
-   Turning off Link doesn't stop links on Enter. AutoFormat's own Enter tests expect no link with Link off ("[Enter] should call promoteLink | autoTel" and "[Enter] should call promoteLink | autoMailto" in `AutoFormatPluginTest.ts`, from #3026). But the Edit plugin's step links a web address on Enter whatever AutoFormat's options say (`handleAutoLink` passes `autoLink: true`), and no test runs the two plugins together. `link-turned-off-then-enter` shows it on `3dafc3a`: with Link turned off in Editor Options, a space after `www.bing.com` makes no link, and Enter after `www.example.com` makes one. That Enter reports only `Keyboard`, without `AutoLink`, so the Edit plugin made the link. Needs maintainer confirmation. `_checks/link-turned-off-then-enter-makes-no-link.json` adds the assumption that Enter makes no link either, and fails on master on purpose.
-   rooster's undo check follows the undo step an auto-format adds, but typing that carries on from one step into the next may have no undo step between them in the editor ([README](../../../../tools/rooster/README.md#scenarios)). [Driving it with rooster](#driving-it-with-rooster) says how the scenarios end so the house rule holds either way.
-   The plugin's tests for links and for the exclusive check mock `formatTextSegmentBeforeSelectionMarker`, so they don't run against a real editor. #3213's bug, where typing `www.bing.com` and a space made no link, only showed up in one. `links-on-space` catches it.
-   rooster can't load `?preset=` URLs or right-click yet. Start from an empty editor and type; [Driving it with rooster](#driving-it-with-rooster) says how to reach the options.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours.
