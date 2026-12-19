# Logical root

A host can make one part of the editor the only part a user can edit: its logical root, such as a box inside content the user can't change. While a part is the logical root, the rest of the editor isn't editable, and typing, the ribbon, and Ctrl+A act only inside that part. The host moves the logical root as the user clicks around, or gives it back to the whole editor. The demo's Logical Root preset has two such parts, blue 400 x 400 boxes: clicking one makes it the logical root, and clicking anywhere else in the editor gives the logical root back. Editing inside a shadow root, the experimental `ShadowDom` feature, isn't on this page.

Status: 🟢 completed. 11 scenarios pass with rooster on `265593d` (2026-12-18). No past fix could be calibrated: the demo shows no difference on the commits around #3144 or #3113, and fixes from before #3113 predate the demo's Logical Root preset (see [Driving it with rooster](#driving-it-with-rooster)). One finding needs maintainer confirmation: Ctrl+Z doesn't take back typing inside a box. No test edits inside a logical root, so where typing, Enter, Ctrl+A, the ribbon, and a paste land in a box is what rooster saw, and needs maintainer confirmation too (see Needs maintainer confirmation). Still unchecked: Delete, Backspace, copy, and cut inside a box; Export with a box as the logical root (#2531); the table editor's hover handles on a table in a box; the horizontal line editor in a box; redo inside a box; dark mode; scrolling inside a box; editing inside a shadow root, which is the experimental `ShadowDom` feature's; and browsers and operating systems other than Edge on Windows. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

-   **`setLogicalRoot`** (`core/coreApi/setLogicalRoot/setLogicalRoot.ts`, `IEditor.setLogicalRoot`; #2441 split the editor's root into a physical root and a logical root, and #2492 added the API): makes an element inside the editor the logical root, or with `null`, gives the logical root back to the whole editor. An element outside the editor changes nothing. The old logical root stops being editable (`contentEditable = 'false'`) and the new one starts (`'true'`), so while a box is the logical root, the editor around it isn't editable. It clears the cached selection and Content Model, and fires `beforeLogicalRootChange` before the change and `logicalRootChanged` after it.
-   **What follows the logical root**: the editor reads its Content Model from the logical root and writes it back there (`core/coreApi/createContentModel/createContentModel.ts`, `core/coreApi/setContentModel/setContentModel.ts`), so the ribbon and the keyboard edit only its content; a selection counts only inside it (`core/coreApi/getDOMSelection/getDOMSelection.ts`); `focus` focuses it (`core/coreApi/focus/focus.ts`); the cache watches it for changes (`core/corePlugin/cache/CachePlugin.ts`); and the selection plugin moves its focus and blur handlers to it, which keeps the selection when focus goes to the ribbon (`core/corePlugin/selection/SelectionPlugin.ts`, #3065).
-   **Undo**: an undo snapshot holds the whole editor's HTML and, while a part is the logical root, its path (`logicalRootPath`; `core/coreApi/addUndoSnapshot/addUndoSnapshot.ts`). Undo and redo give the logical root back to the whole editor, put the HTML back, and make the snapshot's part the logical root again (`core/coreApi/restoreUndoSnapshot/restoreUndoSnapshot.ts` and `restoreSnapshotLogicalRoot.ts`; #3144 added the first step). When the logical root is in an entity, the snapshot asks the entity's owner for its state (`snapshotEntityState`). Putting a snapshot back reuses an entity's element as it is when the entity can persist, which new entities can by default (`restoreSnapshotHTML.ts`; `core/corePlugin/entity/EntityPlugin.ts`), so the entity's content comes back only through its owner (`updateEntityState`).
-   **Plugins that follow it**: image editing ends when the logical root moves (`plugins/imageEdit/ImageEditPlugin.ts`, #3077), and the horizontal line editor finishes editing and attaches its handlers to the new logical root (`plugins/horizontalLineEdit/HorizontalLineEditPlugin.ts`, #3496). The table editor works on the tables a host's `tableSelector` picks, each with a logical root of its own, and makes that root the logical root when a handle is used (`plugins/tableEdit/TableEditPlugin.ts` and `editors/TableEditor.ts`, #3048). The default, which the demo uses, picks the editable tables with no logical root, so a handle used on a table in a box would give the logical root back to the whole editor; a `hover` step can reach the handles now, but no scenario here checks it yet.
-   **The demo** (#3113): the Logical Root preset puts two readonly entities of type `LogicalRoot`, 400 x 400 with a blue border, between empty lines (`controlsV2/sidePane/presets/allPresets/logicalRootPreset.ts`). The demo's Logical Root plugin listens to mousedown on the editor before other handlers: a mousedown in a box makes the box the logical root, and one anywhere else in the editor gives the logical root back (`controlsV2/plugins/createLogicalRootPlugin.tsx`). On `logicalRootChanged`, it focuses the new logical root, and when the click was on an image, it selects the image. The Undo Snapshots pane shows a snapshot's **Logical root path** when you pick it.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click **Show side pane**, on the right edge of the page, then **Presets**, then **Logical Root**. Two blue boxes appear, with an empty line above, between, and below them. `?preset=logicalRoot` at the end of the URL loads it too.
3. Click inside the first box and type: the text goes in the box. Use the ribbon in it, such as Bold, Bulleted list, or Insert table on the Table tab; press Enter for a new line; press Ctrl+A to select what's in the box; or paste.
4. Click the second box to make it the logical root instead, or click the line between the boxes to give the logical root back to the whole editor.
5. Ctrl+Z takes back edits outside the boxes, and puts the logical root back where it was when the snapshot was taken, but it doesn't take back typing inside a box (see Gotchas).
6. To watch the logical root, open the side pane's **Undo Snapshots**: each snapshot taken while a box was the logical root shows its path.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives the logical root with scenarios, as [the tables map](tables.md#driving-it-with-rooster) does: JSON files of steps a user takes, played with `play`. A scenario loads the preset the way a person does, since rooster can't load `?preset=` URLs: **Show side pane**, **Presets**, then `{ "click": { "selector": "button:text-is('Logical Root')" } }`; the text "Logical Root" alone matches two elements on the page. It clicks the middle of a box with `{ "click": { "selector": "._EType_LogicalRoot", "nth": 0 } }`, or `"nth": 1` for the second, and the line between the boxes with `#RoosterJsContentDiv > div:nth-child(3)`. Every step acts like a user, through the side pane, the ribbon, the keyboard, and the mouse, never through editor APIs.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/logical-root/type-in-box.json --checks tools/rooster/scenarios/logical-root/_checks/type-in-box.json
yarn rooster click --selector "._EType_LogicalRoot" --nth 1
yarn rooster key a b c
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/logical-root/`](../../../../tools/rooster/scenarios/logical-root/)); each loads the preset, and each ends by clicking the line between the boxes and typing "Outside text" there (see below):

-   `type-in-box`: clicks the first box and types.
-   `switch-boxes`: types in the first box, then in the second.
-   `bold-in-box`: types in the first box, selects the line with Shift+Home, and clicks Bold on the ribbon.
-   `enter-in-box`: types a line in the first box, presses Enter, and types another.
-   `select-all-in-box`: types two lines in the first box, presses Ctrl+A, and types a letter.
-   `table-in-box`: clicks the first box, inserts a 2 x 2 table from the Table tab, and types in its first row.
-   `paste-in-box`: types a line on the editor's last line, copies it, and pastes it in the first box.
-   `bullets-in-box`: clicks the first box, clicks Bulleted list, and types.
-   `undo-back-into-box`: types two words in the first box, types between the boxes, presses Ctrl+Z twice, and types a letter.
-   `undo-typing-in-box`: types two words in the first box and presses Ctrl+Z.
-   `select-images-in-box`: copies the image of the Image 64x64 Black preset, loads the Logical Root preset, pastes the image twice in the first box, and clicks the first image, the second, and the first again, as #3110 does.

They aren't in the default `diff`, for the same reason as tables' scenarios: they click their build's demo, and builds from before #3113 lack the preset. For any change to the logical root, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/logical-root
```

Useful checks for the logical root (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `text` with `._EId_LogicalRoot_5`, the first box, or `._EId_LogicalRoot_6`, the second: the ids come from the preset, so they're the same on every build that has it.
-   `dom` with `._EType_LogicalRoot[contenteditable='false']`: which boxes aren't editable.
-   `css` with no selector and `webkitUserModify`, Chromium's name for whether an element is editable: `read-write` when the editor itself is, `read-only` when a box is the logical root.
-   `image` with `._EId_LogicalRoot_5 img` and `nth` for an image's size, and `dom` with `._EId_LogicalRoot_5 span[style*='inline-block']` for the frame the image editor puts around an image it's editing.
-   `undo` and `noPageErrors`.

Two things in the demo break rooster's undo house rule on a correct build, so every scenario ends outside the boxes: Ctrl+Z doesn't take back typing in a box (see Gotchas), and a click that moves the logical root changes the editor's HTML, the boxes' `contenteditable`, without an undo step of its own. So each scenario ends by clicking the line between the boxes and typing two words there, and the house rule's Ctrl+Z takes back the second word, after a snapshot taken outside the boxes.

The Content Model that rooster saves, and that `model` checks and `diff` read, is only the logical root's: rooster uses `getContentModelCopy('disconnected')`, which reads the logical root, not the whole editor (`'clean'` reads the whole editor; `core/editor/Editor.ts`). A scenario that ends with a box as the logical root saves a model of just that box. These scenarios end with the whole editor as the logical root.

Fixes that couldn't be calibrated; #3144 and #3113 were tried on 2026-12-18, and the others looked at:

-   #3144 (`4764716` → `13bded5`), which gives the logical root back to the editor before an undo puts the HTML back, since the browser could otherwise scroll the editor to the wrong place: typing two words in the second box and pressing Ctrl+Z leaves the editor where it was on both builds, with the second box's top 233px below the editor's content box (a `layout` check), as on `265593d`. The demo's boxes don't scroll themselves.
-   #3113 (`dc7b236` → `be90b35`), which fixed #3110, a selected image in a logical root going to 0 x 0: the base has no Logical Root preset, so it got #3113's own demo changes (its preset, its demo plugin, and the `capture` option of `attachDomEvent` they use) as a `--base-patch`. With that, `select-images-in-box` kept both images at 64 x 64 on the base too, and two pasted images 200px wide with `height: auto`, as in #3110, gave the same sizes on both builds. #3110's images loaded from the web; the demo's are data URLs. `select-images-in-box` keeps #3110's steps: each image keeps its size, as #3110 asks ("The image retains its size even when selected"), so its size checks have the report as their basis. #3113's `packages/roosterjs-content-model-plugins/test/imageEdit/ImageEditPluginTest.ts` "Image not loaded 2" asserts only that editing info measured at 0 x 0 takes the image's rendered size.
-   #3077 and #3065 (June 2025) and #3048 (May 2025): their builds have no Logical Root preset, and #3113's demo changes don't apply to the June ones. #3048's table handles also need a hover, which no scenario here does yet.
-   #2531 (March 2024), which made Export return the whole editor with a logical root set: rooster can't build commits from early 2024, and Export opens a new window.

On `265593d`, with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `d1e0e0a` (what `git rev-parse <commit>:tools/rooster` gives), all 11 scenarios passed their checks in [`_checks/`](../../../../tools/rooster/scenarios/logical-root/_checks/) (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`); the expected results below say which checks are the map's and which are assumptions. `_checks/undo-typing-in-box-takes-back-the-word.json` adds an assumption and fails on purpose (see Gotchas). `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/logical-root`, found no differences, and the house rules held on every scenario.

To see the logical root by hand, use the demo: the Undo Snapshots pane shows each snapshot's logical root path, and a box that's the logical root shows a caret when you click in it.

A logical root bug's PR gives its starting content as a scenario in `tools/rooster/scenarios/logical-root/`, with its checks in `_checks/`, as [the tables map says](tables.md#driving-it-with-rooster) for a table bug, and its "Try it yourself" writes the steps out as what a person clicks and types: **Show side pane**, **Presets**, **Logical Root**, a click in the first blue box, then the keys and the ribbon.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-core/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `setLogicalRoot`. None of the tests cited here are Chrome-only.

-   A part of the editor becomes the logical root and the only editable part; another part takes over from it; `null` gives the logical root back to the whole editor; an element outside the editor changes nothing. `coreApi/setLogicalRoot/setLogicalRootTest.ts` "is called with nested element", "is called with different nested element", "is called with null", and "is called with unrelated, non-nested element". ✅ on `265593d`: after the click between the boxes, both boxes read `contenteditable="false"` and the editor reads `read-write`, in every scenario.
-   A snapshot taken while a part is the logical root records its path, and putting it back makes that part the logical root again. `coreApi/addUndoSnapshot/addUndoSnapshotTest.ts` "Has custom logical root"; `coreApi/restoreUndoSnapshot/restoreSnapshotLogicalRootTest.ts` "Nested logical root". ✅ on `265593d` (`undo-back-into-box`): after the second Ctrl+Z, the letter typed goes in the first box, after "One", where the caret was.
-   Undo and redo give the logical root back to the editor when they put a snapshot back. `coreApi/restoreUndoSnapshot/restoreUndoSnapshotTest.ts` "restore snapshot". Since #3144, that happens before the HTML goes back (`restoreUndoSnapshot.ts`), which no test asserts. Not checked with rooster: the demo shows no difference (see above).
-   A snapshot taken in a logical root inside an entity asks the entity's owner for its state. `coreApi/addUndoSnapshot/addUndoSnapshotTest.ts` "Has custom logical root inside entity". Putting a snapshot back keeps the entity's element by default, so in the demo, whose Logical Root plugin keeps no state, Ctrl+Z leaves a box's content as it is (`undo-typing-in-box`).
-   The selection plugin moves its focus and blur handlers to each new logical root. `corePlugin/selection/SelectionPluginTest.ts` "handles logical root change - non Safari" (#3065). It's what lets a ribbon click keep the box's selection; the result in the box is under Needs maintainer confirmation.
-   Image editing ends when the logical root moves. `packages/roosterjs-content-model-plugins/test/imageEdit/ImageEditPluginTest.ts` "should call applyFormatWithContentModel and clean up on beforeLogicalRootChange when editing" (#3077). ✅ on `265593d` in that no image has its editing frame after the click between the boxes (`select-images-in-box`), but a click away from an image ends editing too, so that check doesn't single out the cleanup.
-   The cache moves its watcher to the new logical root (`corePlugin/cache/CachePluginTest.ts` "logicalRootChanged event", "Change to a new node"), the table editor makes a table's root the logical root when a handle is used (`packages/roosterjs-content-model-plugins/test/tableEdit/tableEditorTest.ts` "onBeforeEditTable applies the logical root"), and the horizontal line editor attaches its handlers to the new logical root (`packages/roosterjs-content-model-plugins/test/horizontalLineEdit/HorizontalLineEditPluginTest.ts` "reattaches resize events when the logical root changes"). Not checked with rooster yet.
-   One Ctrl+Z undoes each scenario's last change, the second word typed between the boxes. That's the map's house rule; no test asserts it for the logical root. It held in every scenario.

Needs maintainer confirmation:

-   Whether Ctrl+Z should take back typing inside a box in the demo. Seen with rooster on `265593d` (`undo-typing-in-box`): after typing "One two" in the first box, Ctrl+Z leaves both words, and `_checks/undo-typing-in-box-takes-back-the-word.json` fails on purpose. Putting a snapshot back reuses each entity's element as it is, and the demo's Logical Root plugin keeps no entity state, so nothing puts the box's content back (see Gotchas). A host that keeps its entities' state may not see this.
-   Whether editing inside a box should act as it does in the whole editor. No test types, formats, or pastes inside a logical root. Seen with rooster on `265593d`, and held by checks whose basis is an assumption: typed text and a paste land in the box; Enter adds a line in the box; Ctrl+A selects only the box's content, so a letter typed after it replaces just that; Bold and Bulleted list format the box's text; and Insert table puts the table in the box (`type-in-box`, `switch-boxes`, `enter-in-box`, `select-all-in-box`, `bold-in-box`, `bullets-in-box`, `table-in-box`, and `paste-in-box`).
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The demo's boxes are readonly entities, and undo leaves an entity's content to its owner. Putting a snapshot back reuses each entity's element as it is, so the box keeps whatever is in it now, and Ctrl+Z moves the logical root and the caret back without taking back typing in the box (`undo-typing-in-box`, `undo-back-into-box`). A scenario whose last change is in a box breaks rooster's undo house rule for that reason, on a correct build.
-   Clicking a box, or clicking out of one, changes the editor's HTML, since it flips `contenteditable`, but takes no undo step, so rooster's undo check counts the click as a change it can't undo. End a scenario with an edit after the last click.
-   Ctrl+Z after an edit outside the boxes can still move the logical root: it goes back to the last snapshot, and if that was taken while a box was the logical root, the box becomes the logical root again, with the caret in it. The scenarios type two words at the end so the house rule's Ctrl+Z goes back to a snapshot taken between them, outside the boxes.
-   The Content Model that rooster saves, and that `model` checks and `diff` read, is only the logical root's (see [Driving it with rooster](#driving-it-with-rooster)).
-   The text "Logical Root" matches two elements on the page, so a click by `text` is blocked; click the preset's button with `button:text-is('Logical Root')`.
-   The scenarios here were written before rooster's `file` step, so a scenario gets an image into a box by copying one from an Image preset first; the clipboard keeps it when the Logical Root preset replaces the content.
-   The scenarios ran on Windows, and macOS isn't checked. On a Mac, Playwright sends Shift+Home as `moveToBeginningOfDocumentAndModifySelection`, which selects to the start of the whole document, not the line (`bold-in-box` and `paste-in-box`).
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which `paste-in-box` and `select-images-in-box` overwrite.
