# Hidden properties

Some of what the editor knows about its content isn't in the HTML: it keeps it as hidden properties, JavaScript properties on the page's elements. The one a user meets is an undeletable link: an anchor, or a link, whose text a user can delete while the anchor itself stays, as an `<a>` with no text, so a host can keep something like a bookmark that a user can't remove by accident. The editor sets the property whenever it writes the page from its Content Model, but a reset from HTML, such as Ctrl+Z or Ctrl+Y putting back an undo snapshot, makes new elements without it, so `HiddenPropertyPlugin` marks the anchors again with a checker the host passes. The demo marks every `<a>` named `DemoUndeletable`, and its Undeleteable Text preset has one: the bold text in its second line.

Status: 🟢 completed. 10 scenarios pass with rooster on `265593d` (2026-12-18), and checks on two of them fail on the commit before a change and pass on it: #2973, which made Delete keep an undeletable anchor, and #3380, which made a copy keep undeletable links (see [Driving it with rooster](#driving-it-with-rooster)). Two findings need maintainer confirmation: right after the preset loads, Delete removes its anchor; and an anchor whose bold text was deleted holds an empty `<b>`, and the next Backspace right before it, or an Enter there after an undo, removes it (see Needs maintainer confirmation). Still unchecked: links with an address, Backspace on a selection, typing over a selection that holds an anchor, drag and drop, a host checker other than the demo's, the other hidden properties (`paragraphMarker` and `imageState`), and browsers and operating systems other than Edge on Windows. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **Undeletable links and anchors** (`dom/domUtils/hiddenProperties/undeletableLink.ts`, #2970 to #2973): `setLinkUndeletable` stores `undeletable` in an `<a>`'s hidden property, a `__roosterjsHiddenProperty` object on the element (`dom/domUtils/hiddenProperties/hiddenProperty.ts`), and `isLinkUndeletable` reads it. Reading the page gives the link's format `undeletable: true`, and writing the model sets the property again (`dom/formatHandlers/segment/undeletableLinkFormatHandler.ts`). An `<a>` with a name and no address is an anchor (#2972); one with no child at all gets an empty text segment that holds it in the Content Model (`dom/domToModel/processors/linkProcessor.ts`).
-   **Deleting around one** (#2973): deleting a selection that holds an undeletable link deletes the link's text and keeps its segment, empty, after the caret. When the selection spans lines, undeletable segments from the lines after the first move to the caret's line (`dom/modelApi/editing/deleteSegment.ts`, `deleteExpandedSelection.ts`, and `deleteSelection.ts`). That covers Delete and Backspace on a selection, and Ctrl+X, which deletes with the same code (`core/corePlugin/copyPaste/CopyPastePlugin.ts`). With the caret right before an undeletable anchor that has no child, Backspace goes through the Content Model instead of the browser, which can remove an empty anchor; that check reads the hidden property from the page (`plugins/edit/keyboardDelete.ts`, `canDeleteBefore`).
-   **`HiddenPropertyPlugin`** (`plugins/hiddenProperty/`): after a `contentChanged` event from `SetContent`, it passes every `<a>` in the editor to the host's `undeletableLinkChecker` and marks the ones it accepts (`fixupHiddenProperties.ts`). Undo and redo put a snapshot back with that source (`core/coreApi/restoreUndoSnapshot/restoreUndoSnapshot.ts`). The demo's checker accepts an `<a>` named `DemoUndeletable` (`controlsV2/options/demoUndeletableAnchorParser.ts`), and Editor Options → Plugins → **Hidden Property**, on by default, turns the plugin off (`controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`).
-   **The demo's link parser**: the demo also adds `demoUndeletableAnchorParser` to the editor's link parsers (`controlsV2/options/defaultDomToModelOption.ts`), so whenever the editor reads the page or a paste, an `<a>` named `DemoUndeletable` gets `undeletable` in the Content Model, with the plugin or without it. In the demo, the plugin decides only what's marked on the page itself: whether Backspace right before an anchor with no child goes through the Content Model.
-   **The Undeleteable Text preset** (`controlsV2/sidePane/presets/allPresets/undeleteablePresets.ts`, #3014): three lines, and in the second, a bold anchor named `DemoUndeletable` that reads "Undeleteable anchor, the text can be deleted, but the anchor cannot." The preset's link has the name but not `undeletable`, and the Presets pane writes it with `formatContentModel`, which keeps that model as the editor's cache (`controlsV2/sidePane/presets/PresetPane.tsx`), so the editor treats the anchor as deletable until it reads the page again (see Gotchas).
-   **Copy and cut** (#3380): trimming a copy of the Content Model to the selection keeps a segment whose link is undeletable even when it isn't selected (`dom/domUtils/selection/pruneUnselectedModel.ts`), and a copy or a cut puts that trimmed model on the clipboard (`core/command/cutCopy/getContentForCopy.ts`). So a copy also carries the undeletable links outside the selection, with their text. Dragging content within the editor trims the same way (`plugins/dragAndDrop/utils/handleDroppedInternalContent.ts`).
-   **Content Model pane**: a link's format shows an **Undeletable** checkbox (`controlsV2/sidePane/contentModel/components/format/formatPart/UndeletableFormatRenderer.ts`, #3390).
-   **Other hidden properties** use the same store but no checker: `paragraphMarker`, which the cache's paragraph map uses when a host turns on `enableParagraphMap` (`core/corePlugin/cache/ParagraphMapImpl.ts`, #2975), and `imageState`, the image editor's mark on the image being edited (`dom/formatHandlers/segment/imageStateFormatHandler.ts`, #3021; see [image-edit](image-edit.md)). Nothing restores them after a reset from HTML; `ImageEditPlugin` clears its mark on `SetContent` instead (`plugins/imageEdit/ImageEditPlugin.ts`).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click **Show side pane**, on the right edge of the page, then **Presets**, then **Undeleteable Text**. Three lines appear; the bold text in the second is the anchor. `?preset=undeleteableText` at the end of the URL loads it too.
3. Put the editor back from HTML once: click at the end of the last line, type a letter, and press Ctrl+Z. Right after the preset loads, the editor doesn't treat the anchor as undeletable yet (see Gotchas).
4. Select the bold text and press Delete. The text goes, and the anchor stays, empty, so there's nothing left to see. Ctrl+X and Ctrl+A with Delete keep it too.
5. Pasted HTML with an `<a name="DemoUndeletable">` gives an anchor that's undeletable right away.
6. Editor Options → Plugins → **Hidden Property** turns the plugin off. Each change in Editor Options recreates the editor, so load the preset after it.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives hidden properties with scenarios, as [the tables map](tables.md#driving-it-with-rooster) does: JSON files of steps a user takes, played with `play`. A scenario loads the preset the way a person does, since rooster can't load `?preset=` URLs: **Show side pane**, **Presets**, then `{ "click": { "selector": "button:text-is('Undeleteable Text')" } }`. It selects from the anchor's first letter to the end of its line with keys: a click on the anchor, Home, 15 ArrowRight, and Shift+End. Every step acts like a user, through the side pane, the keyboard, and the mouse, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/hidden-properties/delete-anchor-text-after-undo-redo.json --checks tools/rooster/scenarios/hidden-properties/_checks/delete-anchor-text-after-undo-redo.json
yarn rooster key ControlOrMeta+z
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/hidden-properties/`](../../../../tools/rooster/scenarios/hidden-properties/)); each one but `paste-anchor-then-delete` loads the preset first, and "after an undo and a redo" means it types a letter at the end of the last line, then presses Ctrl+Z and Ctrl+Shift+Z:

-   `delete-anchor-text-after-undo-redo`: after an undo and a redo, selects from the anchor's first letter to the end of its line and presses Delete.
-   `select-all-delete-after-undo-redo`: after an undo and a redo, presses Ctrl+A and Delete.
-   `cut-anchor-text-after-undo-redo`: after an undo and a redo, selects the same way and cuts with Ctrl+X.
-   `empty-anchor-backspace-after-undo`: after an undo and a redo, selects the same way, takes the bold off with Ctrl+B twice, and deletes, so the anchor has no child; then types a letter, presses Ctrl+Z, and presses Backspace twice right before the anchor.
-   `empty-anchor-backspace-plugin-off`: the same, with Hidden Property turned off in Editor Options first.
-   `paste-anchor-then-delete`: pastes `_anchor.html`, a hand-written line with an `<a name="DemoUndeletable">` in it, then selects the line and presses Delete.
-   `copy-line-copies-anchor`: copies the last line and pastes it on a new line.
-   `delete-anchor-text-after-preset`: types a letter at the end of the last line, without an undo, then deletes the anchor's text as above.
-   `backspace-before-emptied-bold-anchor`: after an undo and a redo, deletes the anchor's text, then presses Backspace right before the anchor.
-   `enter-after-undo-before-emptied-bold-anchor`: after an undo and a redo, deletes the anchor's text, types a letter, presses Ctrl+Z, and presses Enter right before the anchor.

They aren't in the default `diff`, for the same reason as tables' scenarios: they click their build's demo, and older builds lack the preset. For any change to undeletable links or hidden properties, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/hidden-properties
```

Useful checks for hidden properties (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `dom` with `a[name='DemoUndeletable']` and `count`: whether the anchor is still there. Its hidden property isn't in the HTML, so no check reads it. A `model` check sees `undeletable` in the Content Model read back from the page, but in the demo, the link parser sets that from the anchor's name either way.
-   `text` with the same selector and `"equals": ""`: the anchor is empty. `dom` with `a[name='DemoUndeletable']:empty`: it has no child at all.
-   `play` says which steps went through the Content Model: "content changed: Keyboard" after Backspace means the editor handled the key, and no content change means the browser did. In the demo, that's the only place Hidden Property on or off shows (`empty-anchor-backspace-after-undo` and `empty-anchor-backspace-plugin-off`).
-   `undo` and `noPageErrors`.

The first reset, right after the preset loads, is an undo and a redo, not an undo alone: Ctrl+Z back to the state right after the preset loads puts the caret at the start of the editor, so rooster's undo check, which compares the Content Model, sees an extra line there holding only the caret, and fails on a correct build. A redo puts back a snapshot with the caret where the letter was typed. A later Ctrl+Z, back to a snapshot taken after an edit, needs no redo.

Changes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `d1e0e0a` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/hidden-properties/_checks/), with the same name as the scenario and the `expectedBaseFailures` the change names; each failed on the commit before the change, for that reason, and passed on the change:

-   #2973 (`356e23d` → `1aae9ea`): in `paste-anchor-then-delete`, the base deletes the pasted anchor with its line, and the change keeps it, empty. #2973 added the code that keeps undeletable anchors, as the last of four steps; the demo had no preset yet, but its link parser already marked a pasted anchor named `DemoUndeletable`.

    ```
    yarn rooster verify --sample tools/rooster/scenarios/hidden-properties/paste-anchor-then-delete.json --checks tools/rooster/scenarios/hidden-properties/_checks/paste-anchor-then-delete.json --base 356e23d --candidate 1aae9ea
    ```

-   #3380 (`aa54077` → `b4bfffa`): in `copy-line-copies-anchor`, the base's copy holds only the last line, and the change's copy also holds the anchor from the second line, so the paste adds the anchor's sentence, on a line of its own. Both builds predate the DevTools hook, so these checks read the page, not the Content Model.

Both scenarios also kept the house rules on both builds: no page errors, one Ctrl+Z undid the last change, and in `paste-anchor-then-delete`, the paste was handled.

On `265593d`, with the same browser and harness tree, all 10 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`). Their basis is the map, except where the expected results below say otherwise and these assumptions: `copied-line-is-pasted` in `copy-line-copies-anchor`, `anchor-has-no-child` and `backspace-deletes-before-the-anchor` in `empty-anchor-backspace-after-undo`, and both checks of `empty-anchor-backspace-plugin-off`. Three checks files add one check each and fail on purpose: one for the preset finding, `_checks/delete-anchor-text-after-preset-keeps-anchor.json`, whose check is an assumption, and two for the emptied bold anchor, `_checks/backspace-before-emptied-bold-anchor-keeps-anchor.json` and `_checks/enter-after-undo-before-emptied-bold-anchor-keeps-anchor.json`, whose check is what #2973's description sets out ("will not delete it"), so its basis is the report. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/hidden-properties`, found no differences, and the house rules held on every scenario.

To see what rooster can't read, use the demo by hand: the Content Model pane shows a link's **Undeletable** checkbox, and the Undo Snapshots pane shows the HTML each snapshot puts back.

A hidden property bug's PR gives its starting content as a scenario in `tools/rooster/scenarios/hidden-properties/`, with its checks in `_checks/`, as [the tables map says](tables.md#driving-it-with-rooster) for a table bug, and its "Try it yourself" writes the steps out as what a person clicks and types: **Show side pane**, **Presets**, **Undeleteable Text**, a click at the end of the last line, a letter, Ctrl+Z, then the selection and the key.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-dom/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `deleteSelection`. None of the tests cited here are Chrome-only.

-   Deleting a selection that holds an undeletable link deletes its text and keeps the link, empty, after the caret. `modelApi/editing/deleteSelectionTest.ts` "Single paragraph, has undeletable segment and other segments". ✅ on `265593d` (`delete-anchor-text-after-undo-redo`, `paste-anchor-then-delete`), and for a cut, which deletes with the same code (`packages/roosterjs-content-model-core/test/corePlugin/copyPaste/CopyPastePluginTest.ts` "Cut |", "Selection not Collapsed"; `cut-anchor-text-after-undo-redo`).
-   Deleting across lines keeps an undeletable link from a later line, on the caret's line. `modelApi/editing/deleteSelectionTest.ts` "Multiple paragraphs, undeletable segment is in the middle paragraph". ✅ on `265593d` with Ctrl+A (`select-all-delete-after-undo-redo`): one line is left, holding the empty anchor.
-   With the caret right before an undeletable anchor that has no child, Backspace goes through the Content Model, which keeps the empty anchor's segment. `packages/roosterjs-content-model-plugins/test/edit/keyboardDeleteTest.ts` "Next sibling is undeletable"; `modelApi/common/normalizeParagraphTest.ts` "Paragraph has empty anchor". ✅ on `265593d` (`empty-anchor-backspace-after-undo`): "content changed: Keyboard", and the anchor stays.
-   After a reset from HTML, `HiddenPropertyPlugin` marks the anchors the host's checker accepts. `packages/roosterjs-content-model-plugins/test/hiddenProperty/HiddenPropertyPluginTest.ts` "Call fixupHiddenProperties when setContent"; `fixupHiddenPropertiesTest.ts` "should call checker for each element". ✅ on `265593d` through the Backspace above, which follows a Ctrl+Z.
-   Reading the page turns the hidden property into the link's `undeletable` format, and an anchor with no child gets an empty text segment. `domToModel/processors/linkProcessorTest.ts` "undeletable link" and "undeletable anchor"; `formatHandlers/segment/undeletableLinkFormatHandlerTest.ts` "parse from a with the hidden property". Not checked with rooster: no check reads the hidden property.
-   Trimming a copy keeps an undeletable link that isn't selected, with its text, both in a paragraph with nothing selected and next to a selected segment. `domUtils/selection/pruneUnselectedModelTest.ts` "retains unselected segment with undeletable link" and "retains both selected segment and unselected undeletable link segment" (#3380). ✅ on `265593d` (`copy-line-copies-anchor`): a copy of the last line carries the anchor from the second, and pasting it adds the anchor's sentence on a line of its own (see Gotchas). That the paste puts it back is an assumption, as on the [copy-cut](copy-cut.md) page: no test copies and pastes back.
-   One Ctrl+Z undoes each scenario's last change. That's the map's house rule; no test asserts it for undeletable links. It held in every scenario.

Needs maintainer confirmation:

-   Whether the anchor should be undeletable right after the Undeleteable Text preset loads. Seen with rooster on `265593d` (`delete-anchor-text-after-preset`): Delete removes it with its text, even after typing elsewhere, until an undo or a redo makes the editor read the page again. The preset's own text says the anchor can't be deleted; no test loads a preset.
-   Whether an anchor that holds an empty element should stay undeletable. After its bold text is deleted, the anchor holds an empty `<b>`, and the editor counts only an anchor with no child as empty: Backspace right before it goes to the browser, which removes the anchor (`backspace-before-emptied-bold-anchor`), and after an undo, reading the page gives the anchor no segment, so the next edit through the Content Model, such as Enter, drops it (`enter-after-undo-before-emptied-bold-anchor`). Seen with rooster on `265593d`. No test covers an anchor that holds an element; the checks that fail on purpose take #2973's own goal, that editing "will not delete it", as their basis.
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   Right after the Undeleteable Text preset loads, the editor's cached Content Model is the preset's own, whose link has a name but no `undeletable`, and it stays the cache through clicks, selections, and typing. Delete edits the cache, so it removes the anchor. An undo or a redo puts the page back from HTML and clears the cache, and then the demo's link parser marks the anchor when the editor reads the page. Do one before testing deletion.
-   In the demo, the link parser marks an anchor named `DemoUndeletable` every time the editor reads the page, so turning Hidden Property off doesn't change what Delete keeps. The plugin's mark matters only to Backspace right before an anchor with no child, and there Edge keeps the anchor anyway when the browser handles the key (`empty-anchor-backspace-plugin-off`); `play`'s "content changed: Keyboard" is the difference. A host without such a parser relies on the plugin after every undo and redo.
-   Deleting the text of the demo's bold anchor leaves an empty `<b>` in it. `content-model.json`, the page read again into a Content Model, then has no segment for the anchor, though `content-model-live.json`, the editor's cache, still does until the cache is cleared (see Needs maintainer confirmation).
-   A copy of any text carries the undeletable links outside the selection, with their text, as #3380's tests expect, so copying the last line and pasting it adds the anchor's sentence too, on a line of its own (`copy-line-copies-anchor`).
-   A hidden property isn't in the HTML, so a copy of the page loses it: pasting HTML elsewhere, or putting back an undo snapshot, gives plain anchors until something marks them again.
-   In the demo, Ctrl+Z back to the state right after the Undeleteable Text preset loads puts the caret at the start of the editor, not where it was. Seen with rooster on `265593d`; that's why the scenarios undo and then redo.
-   Clicking a preset again doesn't bring its first content back: the Presets pane gives the editor the preset's own blocks as its model (`controlsV2/sidePane/presets/PresetPane.tsx`), so edits change the preset too, until the page reloads. Seen with rooster on `265593d`: after typing at the end of the last line, clicking **Undeleteable Text** again keeps the typed letters.
-   The selection steps need the anchor's line to fit on one line: Home goes to the start of the line as shown, so in a window narrow enough to wrap it, the 15 ArrowRight land somewhere else. It fits at rooster's 1280px, with the side pane open.
-   The scenarios ran on Windows, and macOS isn't checked. On a Mac, Playwright sends some keys as a Mac editing command (`macEditingCommands` in playwright-core 1.65.1): Home is sent as `scrollToBeginningOfDocument`, a scroll that doesn't move the caret, so the 15 ArrowRight would start from where the click put the caret; Shift+End as `moveToEndOfDocumentAndModifySelection`, which selects to the end of the whole document, not the line; and End as `scrollToEndOfDocument`, so in `copy-line-copies-anchor` the selection stays and the Enter after it replaces the copied line. Ctrl+Shift+Z is the redo shortcut on Windows and Cmd+Shift+Z on a Mac, and `ControlOrMeta+Shift+z` presses the right one.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which `copy-line-copies-anchor` and `paste-anchor-then-delete` overwrite.
