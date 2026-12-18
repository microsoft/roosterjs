# Format painter

A user selects formatted text, or puts the caret in it, and clicks **Format painter**, the first button on the ribbon's **Text** tab. Over the editor, the mouse pointer turns into a brush. The next drag in the editor paints the text it selects with the source's font, size, text color, highlight, bold, italic, underline, strikethrough, and superscript or subscript, and a click inside a word paints that word. Then the brush goes away: each click on Format painter paints once, and one Ctrl+Z undoes the paint. Format painter is the demo's sample (`FormatPainterPlugin`), not a plugin in a package. It's built on two public APIs, `getFormatState` to read the format and `applySegmentFormat` to paint it, so another host's painter can differ. The buttons that set these formats are the [text style](text-style.md) and [font and color](font-and-color.md) areas.

Status: 🟢 completed. 12 scenarios pass with rooster on `265593d` (2026-12-18), and checks on them caught three past bugs on the commits before their fixes: #3521, #2998, and #3101 (see [Driving it with rooster](#driving-it-with-rooster)). One scenario shows a behavior that needs maintainer confirmation: Escape doesn't turn Format painter off. Still unchecked: the Main tab's button, a source whose formats differ, painting into table cells, links, code, or a heading, letter spacing, a drag that ends outside the editor, Editor Options' Default Format set to Not Set, a person's own click, touch, macOS, and browsers other than Edge, including Firefox, where #3063 was. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **Format painter** is the first button on the **Text** tab and on **Main** (`controlsV2/tabs/ribbonButtons.ts`, `controlsV2/demoButtons/formatPainterButton.ts`). It shows only a brush; its accessible name is "Format painter". A click calls `startFormatPainter` on the demo's `FormatPainterPlugin` (`controlsV2/plugins/FormatPainterPlugin.ts`, which `controlsV2/mainPane/MainPane.tsx` adds to the editor), then focuses the editor. #3096 added that focus for #3063: without it, in Firefox, the drag after the click extended the source's selection instead of starting a new one.
-   **Reading the source:** `startFormatPainter` reads the format of the selection, or of the caret, with `getFormatState` (`api/format/getFormatState.ts`, which runs `retrieveModelFormatState` in `dom/modelApi/editing/retrieveModelFormatState.ts`). It keeps ten parts: the font, size, text color, highlight (background color), bold (as `bold` or `normal`), italic, underline, strikethrough, superscript or subscript, and letter spacing. Then it gives the editor the brush cursor with `setEditorStyle`.
    -   Text that has no font, size, or color of its own reads as what it shows, the editor's own computed style (`getContainerFormat` in `core/editor/core/DOMHelperImpl.ts`), since #2998; before, it read as the host's default format. In dark mode, those colors read as their light-mode colors, since #3101.
    -   Where the selected text differs, such as a font on only part of it, the format state leaves that part out, and bold on only part of it reads as not bold (`mergeValue` with `remove`).
-   **Painting:** on the next mouse-up in the editor, the plugin calls `applySegmentFormat` (`api/segment/applySegmentFormat.ts`) with that format, then takes the brush away and forgets the format. `applySegmentFormat` sets nine fields on each selected piece of text, everything the plugin read but letter spacing, and a field the source doesn't have takes the target's own value off. It goes through `formatSegmentWithContentModel` (`api/utils/formatSegmentWithContentModel.ts`), like the Text tab's buttons:
    -   A selection paints the selected text: in paragraphs, in selected table cells, and inside entities that offer their content for formatting.
    -   When all of a list item's text is selected, the item's own format, which its number or bullet is drawn with, gets the paint too. The editor shows a list item's own bold since #3484, and its italic and underline since #3521.
    -   A caret inside a word paints the whole word (`adjustWordSelection` in `packages/roosterjs-content-model-api/lib/modelApi/selection/adjustWordSelection.ts`).
    -   A caret anywhere else, such as at the end of a line, changes no text: the format waits at the caret, and the next text typed there takes it (the `pending-format` area).
-   **When it paints:** the editor fires `mouseUp` when the mouse button comes up anywhere on the page after a press that started in the editor (`core/corePlugin/domEvent/DOMEventPlugin.ts` listens on the whole document from the press on), so the paint lands on the selection a drag makes, or where a click puts the caret. A drag that ends outside the editor paints too (from the code; not checked). A press on the ribbon doesn't paint, and neither do keys. Nothing turns Format painter off but a paint: a second click on it reads the format again, from wherever the selection is then, and Escape does nothing (see Gotchas).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor, type a couple of lines, and format a word from the **Text** tab: for example, select it, click **Bold**, then **Text color** and Red.
3. With the word still selected, or the caret inside it, click **Format painter**, the first button on the Text tab (or on Main). It shows only a brush; hover it for its name. Over the editor, the mouse pointer turns into a brush.
4. Drag across the text you want to paint, or click inside a word. When you let go, the text takes the format, and the pointer goes back to normal. A click at the end of a line changes nothing you can see; type there, and the new text takes the format.
5. To paint more, click Format painter again. Ctrl+Z (Cmd+Z on a Mac) undoes a paint.
6. For text with no format of its own, click **Show side pane**, **Presets**, and **All Text Formats**. Its first five lines have none, so they show the editor's own font, Segoe UI at 14px, from the demo page; typed text gets the demo's Calibri at 11pt instead.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives Format painter with scenarios: JSON files of steps a user takes, played with `play`. A step clicks a ribbon button by its `aria-label` (`label`), a color by its `title`, visible text such as a side pane tab or a font's name (`text`), or anything on the page by a CSS `selector`; presses keys; types; or drags. Every step acts like a user, through the ribbon, the side pane, the keyboard, and the mouse, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/format-painter/paint-line-bold-red.json --checks tools/rooster/scenarios/format-painter/_checks/paint-line-bold-red.json
yarn rooster undo
yarn rooster down
```

Every scenario paints with a `drag`, which goes from the middle of one element to the middle of another. The middle of a short line in the editor is past the end of its text, so a drag from one line to the next selects all of the next line's text, as a drag from the end of one line to the end of the next does. While Format painter is on, a click in the editor is a drag from an element to itself: rooster's `click` presses and releases the mouse with nothing in between, and the painter would paint the selection from before the click (see Gotchas).

Scenarios ([`tools/rooster/scenarios/format-painter/`](../../../../tools/rooster/scenarios/format-painter/)). The first three type "Packing list", "Pack a scarf", and "Bring a warm hat" on three lines, select "warm" and format it from the Text tab, click Format painter, and drag from the end of the first line to the end of the second, which paints "Pack a scarf":

-   `paint-line-bold-red`: "warm" is bold and red.
-   `paint-font-size-color-highlight`: "warm" is Courier New, 20pt, red, and highlighted yellow.
-   `paint-text-styles`: "warm" is bold, italic, underlined, struck through, and superscript.

The rest:

-   `paint-plain-over-formatted`: types "Bring a warm hat" and "Pack a scarf", makes the second line bold, italic, underlined, and red, clicks at the end of the plain first line, clicks Format painter, and paints the second line.
-   `paint-word-by-click`: types "Bring a warm hat", underlines "hat", makes "warm" bold and red, clicks Format painter, then clicks inside "hat".
-   `paint-caret-at-line-end-then-type`: like the first three, with "warm" bold and red, but clicks at the end of "Pack a scarf" instead of dragging, then types " too".
-   `paint-once`: like `paint-line-bold-red`, then drags again, from the end of the third line back to the end of the first.
-   `stays-on-through-keys-and-ribbon`: like `paint-line-bold-red`, but presses Shift+ArrowLeft twice and clicks the Paragraph tab between Format painter and the drag.
-   `paint-numbered-item`: makes a numbered list of One and Two from the Paragraph tab, types "Bring a warm hat" after it, makes "warm" bold and italic, clicks Format painter, and drags from the end of One to the end of Two, as #2850's steps do.
-   `paint-from-text-without-format`: picks All Text Formats in the side pane's Presets, clicks in its first line, which has no format of its own, clicks Format painter, and paints its third line, which is italic.
-   `paint-from-text-without-format-in-dark-mode`: the same, with Dark Mode clicked before the paint.
-   `escape-then-click-word`: like `paint-word-by-click`, with "warm" bold only, but presses Escape after Format painter, for a finding (see Gotchas).

They aren't in the default `diff`, which plays `tools/rooster/samples/`. For any change to Format painter, `getFormatState`, or `applySegmentFormat`, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/format-painter
```

Useful checks for Format painter (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `css` with `piece`, which reads what one part of the text shows: `fontWeight`, `fontStyle`, `textDecorationLine`, `verticalAlign`, `color`, `backgroundColor`, `fontSize`, and `fontFamily`. Check the painted text and the text that should stay as it was.
-   `css` with `"selector": "li"` and `"pseudo": "::marker"`, for a list item's number.
-   `css` with no `selector` or `text`, which reads the editor itself, for `cursor`: `auto`, or while Format painter is on, the brush, a long `url("data:image/svg+xml;base64,…") 8 16, auto` in Edge 159 (the sample's CSS says `8.5 16`).
-   `undo` and `noPageErrors`.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `d6235f0` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/format-painter/_checks/), with the same name and the `expectedBaseFailures` the fix names; each failed on the commit before the fix, for that reason, and passed on the fix:

```
yarn rooster verify --sample tools/rooster/scenarios/format-painter/paint-numbered-item.json --checks tools/rooster/scenarios/format-painter/_checks/paint-numbered-item.json --base 7258b30 --candidate b560b8e
```

-   #3521 (`7258b30` → `b560b8e`): in `paint-numbered-item`, the base paints Two and its number bold but leaves them upright: the item has the italic in its format, but the editor doesn't show it. The fix shows it. #3521 fixed how the editor draws a list item's own italic and underline, whatever set them, and Format painter sets them whenever it paints all of an item's text. That turns out to fix what #2850 described in October 2024: painting a whole list item left its style as it was. With bold and italic, rooster saw that on every build it tried before #3521. On `5991526` (October 2024, when #2850 was filed), `6388b93` (February 2025), and `6307ffb` (July 2025), Two and its number stayed regular and upright. After #3484 (November 2026) made a list item's own bold show, they came out bold but upright, as on `7258b30`. Those older builds predate the DevTools hook (#3455), so rooster saw only that nothing changed on the page.
-   #2998 (`76750e2` → `5246146`): in `paint-from-text-without-format`, the base paints the italic line in Calibri at 11pt (14.6667px), the demo's default format, which the source line doesn't show; the fix paints it in the source's Segoe UI at 14px. Both builds take the italic off.
-   #3101 (`596ed24` → `eb7cfaa`): in `paint-from-text-without-format-in-dark-mode`, the base paints the italic line with the editor's dark-mode white and dark gray as if they were light-mode colors, so it shows their dark versions, dark gray text (`rgb(51, 51, 51)`) on a light gray band (`rgb(207, 207, 207)`). The fix paints it black on white, which shows as white on the editor's dark gray, like the source line. Both builds paint the source's font, since both have #2998.

Every scenario also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change.

One fix couldn't be calibrated: #3096, for #3063, where in Firefox the drag after a click on Format painter extended the source's selection. rooster drives Edge and Chrome, and in Edge, `paint-line-bold-red` passes on the commit before #3096 too (`74bc3e4`).

On `265593d`, `master` on 2026-12-18, with the same browser, OS, and harness tree, all 12 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`) and kept the house rules: no page errors, and one Ctrl+Z undid the last change. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/format-painter`, found no differences. `_checks/escape-then-click-word-stays.json` keeps a finding's assumption and fails on master on purpose (see Gotchas).

Each check says where its expectation comes from: `map` when a test below asserts that case, `report` when a bug report or a fix's own description expects it (each checks file's `about` says which), and `assumption` for the rest. Everything that isn't `map` is under Needs maintainer confirmation.

For anything rooster can't drive yet, use the demo by hand: watch the pointer turn into a brush and back, which rooster's recordings don't show, and paint in Firefox, in Safari, and on a touch screen.

A Format painter bug's PR gives its starting content in this map's form: a scenario in `tools/rooster/scenarios/format-painter/` with what a person types, clicks, and drags, its checks in `_checks/`, linked by a permalink at the PR's head. Its "Try it yourself" writes the steps out for the public demo and the PR's preview, such as: click in the editor, type three lines, select "warm" in the last one, click **Bold** and **Format painter**, then drag from the end of the first line to the end of the second.

What the RoosterJS team expects, as asserted by existing tests. No test covers the demo's `FormatPainterPlugin`, so these come from the tests of the two APIs it calls, and its own choices are under Needs maintainer confirmation. Test files are in `packages/roosterjs-content-model-api/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `applySegmentFormat`. None of the tests cited here are Chrome-only.

-   The format state reports each field of the format at a caret: the font, size, text color, background color, bold, italic, underline, strikethrough, and superscript or subscript (`packages/roosterjs-content-model-dom/test/modelApi/editing/retrieveModelFormatStateTest.ts` "Single selection"), and what all of the selected text shares, such as its font ("With multiple text selection in same format").
-   Painting gives the selected text each field of the format and leaves text outside the selection alone. `publicApi/segment/applySegmentFormatTest.ts` "With selection", "With mixed selection", and "With separate selection". ✅ on `265593d`, from a selected word: bold and red (`paint-line-bold-red`); Courier New, 20pt, red, and a yellow highlight (`paint-font-size-color-highlight`); and bold, italic, underline, strikethrough, and superscript (`paint-text-styles`). The painter always paints a weight and a color, so painting from plain text gives the target regular black (`paint-plain-over-formatted`), and painting from the preset's unformatted line, which reads as upright, takes the italic line's italic off (`paint-from-text-without-format`).
-   A field the format doesn't have takes the target's own value off. `applySegmentFormatTest.ts` "With existing format", where painting an empty format takes a selection's own size and underline off. ✅ on `265593d`: typed plain text has no italic or underline of its own, so painting from it takes the target's italic and underline off (`paint-plain-over-formatted`).
-   With a caret after the last word of a line, painting changes no text and puts the format on the caret, and text typed there takes it. `applySegmentFormatTest.ts` "Collapsed selection"; `packages/roosterjs-content-model-core/test/corePlugin/format/applyPendingFormatTest.ts` "Has pending format". ✅ on `265593d` (`paint-caret-at-line-end-then-type`).
-   Text with no font, size, or color of its own reads as the editor's own, from its computed style (`retrieveModelFormatStateTest.ts` "No format in model, with dom helper", #2998), and in dark mode, the editor's own colors read as their light-mode colors (`packages/roosterjs-content-model-core/test/editor/core/DOMHelperImplTest.ts` "getContainerFormat use style color in dark mode", #3101). Not checked with rooster on their own; the paints that follow from them are under Needs maintainer confirmation.
-   Where the selected text's formats differ, the format state leaves out the ones that differ. `retrieveModelFormatStateTest.ts` "With multiple text selection in different format". Not checked with rooster.
-   In dark mode, text with no color of its own shows the editor's white, as the [dark mode](dark-mode.md) map expects. `packages/roosterjs-content-model-core/test/corePlugin/lifecycle/LifecyclePluginTest.ts` "Handle ContentChangedEvent, change color". ✅ on `265593d`, on the preset's unformatted line (`paint-from-text-without-format-in-dark-mode`).
-   One Ctrl+Z undoes each paint. That's the map's house rule; no test asserts it for Format painter. It held in every scenario.

Needs maintainer confirmation:

-   **Escape doesn't turn Format painter off** (see Gotchas).
-   Painting from text with no format of its own gives the target what the source shows: its font and size (`paint-from-text-without-format`), and in dark mode, its colors (`paint-from-text-without-format-in-dark-mode`). #2998's and #3101's descriptions expect that, so those checks' basis is `report`, but no test paints. Seen with rooster on `265593d`.
-   Painting all of a list item's text paints the item. #2850 expects that of its text, so that check's basis is `report`; its number taking the paint too is an assumption. `applySegmentFormat` includes the item's own format when all of its text is selected (`packages/roosterjs-content-model-dom/test/modelApi/selection/iterateSelectionsTest.ts` "Selection includes format holder from a list item"), but no test paints a list item. Seen with rooster on `265593d` (`paint-numbered-item`).
-   The sample's own choices, which no test covers, seen with rooster on `265593d`: it paints on the first mouse-up, then turns itself off and puts the pointer back (`paint-once`), and keys and a click on the ribbon neither paint nor turn it off (`stays-on-through-keys-and-ribbon`).
-   A click inside a word paints the whole word (`paint-word-by-click`, seen with rooster on `265593d`). That's `formatSegmentWithContentModel`, which grows a caret to its word, as `modelApi/selection/adjustWordSelectionTest.ts` "Adjust Single Word - Middle" asserts, but no test drives `applySegmentFormat` that way.
-   Expected results in Firefox, Safari, Android, and iOS, and with a touch screen.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   Format painter is the demo's sample. A host that wants one builds its own on `getFormatState` and `applySegmentFormat`, and can choose differently, such as painting until Escape.
-   **Escape doesn't turn Format painter off.** The sample handles only mouse-ups, so once it's on, nothing turns it off but a paint. In `escape-then-click-word`, after Escape, a click inside "hat" still paints it bold and takes its underline off (seen with rooster on `265593d`). A second click on Format painter doesn't turn it off either; it reads the format again (from the code). Needs maintainer confirmation; `_checks/escape-then-click-word-stays.json` keeps the assumption that Escape turns it off, so "hat" stays as it was, and fails on master on purpose.
-   **rooster's `click` paints the old selection.** It presses and releases the mouse with nothing in between, and the painter paints on the release, probably before the editor has seen the new caret, so it paints the selection from before the click. After Format painter, a `click` inside "hat" repainted "warm", the source, and changed nothing (seen with rooster on `265593d`). A `drag` moves the mouse between the press and the release, so while Format painter is on, scenarios click in the editor with a drag from an element to itself. A person's click wasn't checked.
-   Only the editor's `mouseUp` paints, and it comes only after a press that started in the editor. Selecting the target with the keyboard doesn't paint, and neither does a click on the ribbon; the painter stays on until the next mouse-up after a press in the editor, however much later (`stays-on-through-keys-and-ribbon`, seen with rooster on `265593d`).
-   Painting changes only text formatting. It doesn't copy paragraph formats, such as alignment, spacing, a heading, or a list, and it doesn't add or take away a link or code. It doesn't paint letter spacing either: the sample reads it, but `applySegmentFormat` doesn't set it (from the code; the demo has no letter spacing control, so only pasted text has any).
-   A paint sets each of its nine fields, on or off, so painting from plain text works like a partial Clear format: it takes the target's bold, italic, and underline off and gives it the source's color (`paint-plain-over-formatted`). Where the source's text differs, such as bold on only part of it, the painter paints regular, and where its fonts or colors differ, the target loses its own (from the code; not checked with rooster).
-   With the demo's default options, typed text has a font, size, and color of its own, from the demo's default format (Calibri, 11pt, and black; `defaultFormat` in `controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`), so #2998 and #3101 don't show on typed text. Setting Editor Options' Default Format font, size, or color to Not Set takes that away (from the code); its menus are `<select>` elements, and rooster has no step that picks an option in one, so that isn't checked. The first five lines of the All Text Formats preset have none, so they show the editor's own Segoe UI at 14px, from the demo page. Painting from one of them also gives the target the editor's own background as a highlight of its own, white, which shows as the editor's dark gray in dark mode (seen with rooster on `265593d`).
-   The brush is the editor's CSS `cursor`, which a `css` check on the editor itself reads (`paint-once`). rooster's recordings don't show the mouse pointer, so a clip can't show the brush.
-   The scenarios ran on Windows 11 in Edge, and macOS isn't checked. There, Playwright sends Edge some of the keys these scenarios press with a Mac editing command: ArrowLeft as `moveLeft`, Shift+ArrowLeft as `moveLeftAndModifySelection`, Escape as `cancelOperation`, and Cmd+Z, in the undo house rule, as `undo`. Enter goes with no command, since Playwright leaves out `insertNewline` in Chromium, and drags send no editing command.
-   rooster drives Edge and Chrome only, so it can't check #3063, which was Firefox's.
