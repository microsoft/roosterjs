# RoosterJS feature map

A behavior-level map of RoosterJS: what people do in the editor, how to reach each feature, what correct looks like, and what can fool you. Agents read it first, to decide what to drive and what evidence counts. Maintainers can walk it as a regression checklist. [`../SKILL.md`](../SKILL.md) says how to drive a feature and prove a result with `yarn rooster`.

The RoosterJS maintainers own expected behavior. A page states an expected result only when an existing test asserts it or a fix's own description states it, and marks anything else "needs maintainer confirmation".

## Status legend

-   ⬜ not started: listed here, with no page yet.
-   🟢 completed: the area has a page, and its scenarios, samples, or cases pass with rooster. Its "Still unchecked" list says what's left.

Inside a page, ✅ marks evidence, not a status: next to an expected result, a rooster check drove the user path and read that result, on the commit or with the case the page names, as in "✅ on `3dafc3a`"; next to a kept case, the case failed on its known-bad build and passed on its known-good one.

## Baseline preconditions

-   Drive the demo site. The public demo, <https://microsoft.github.io/roosterjs/index.html>, is deployed from `master` when master's tests pass, so it isn't evidence about any particular commit. For a known commit, run `yarn` and `yarn start`, then open <http://localhost:3000> (`webpack.config.js`; `tools/start.js` picks another port if 3000 is taken).
-   The demo needs network access: `index.html` loads React and Fluent UI from cdnjs. `yarn rooster` saves them and serves its saved copies, so once a run with its cache has loaded them, it doesn't need cdnjs ([README](../../../../tools/rooster/README.md#what-the-page-loads-from-the-internet)).
-   The demo isn't a default host. It turns on every built-in plugin, Markdown auto-conversion on paste, and the experimental features `FilterInvisibleUnicode` and `HandleDropInternalContent` (`controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`).
-   A URL hash opens the side pane: `#<pane>/<path>`, where `<pane>` is `format`, `options`, `event`, `api`, `Snapshot`, `contentModel`, `Preset`, `plainText`, or `textUtilities` (`controlsV2/sidePane/SidePane.tsx`). Without a hash, the side pane starts hidden.
-   `?preset=<id>` loads starting content, such as `wipe`, `sTable`, or `sList` (`controlsV2/sidePane/presets/allPresets/`).
-   Record the browser and version, OS, demo URL or commit, and every option you changed.

## Driving conventions

-   Act like a user: real clicks, keys, and clipboard, through the ribbon, menus, and shortcuts a person would use.
-   Read editor state only after the user action: the DOM and its computed styles, the Content Model pane, or Format State.
-   Never create the symptom by calling editor APIs. API Playground panes replay fixtures; they don't prove the user path. Find and Replace is the exception: it's the demo's find bar, which a person types into and clicks, and it calls `find`, `moveHighlight`, and `replace` as a host's find bar would ([find-replace](find-replace.md)).
-   Keep fixtures public-safe: no customer content, credentials, or internal links.
-   Put temporary files, captured clipboard data, and screenshots in the repo-root `.personal/` folder, which is gitignored (`.github/copilot-instructions.md`).

## Proof and skip rules

-   Mark ✅ only as the [Status legend](#status-legend) says.
-   A bug counts only when it reproduces from something a real person does, not only from a sample written by hand or copied from an app a script drove ([Bugs a person can hit](../SKILL.md#bugs-a-person-can-hit)).
-   A run that couldn't validly happen (blocked CDN, no clipboard permission, the wrong paste source detected, an unsupported browser) is "couldn't run", never a pass. `yarn rooster` reports it as `blocked`.
-   A skipped test isn't a pass. `itChromeOnly` tests turn into `xit` outside Chrome, Edge included (`packages/roosterjs-content-model-dom/test/testUtils.ts`).
-   Tie every expected result to the test that asserts it or the fix whose description states it, or mark it "needs maintainer confirmation".

## Areas

Code roots: `plugins/` = `packages/roosterjs-content-model-plugins/lib/`, `core/` = `packages/roosterjs-content-model-core/lib/`, `api/` = `packages/roosterjs-content-model-api/lib/publicApi/`, `dom/` = `packages/roosterjs-content-model-dom/lib/`, `types/` = `packages/roosterjs-content-model-types/lib/`, `markdown/` = `packages/roosterjs-content-model-markdown/lib/`, `react/` = `packages/roosterjs-react/lib/`, `controlsV2/` = `demo/scripts/controlsV2/`. Paths starting with `packages/` or `demo/` are literal. "Platform" marks code that branches by browser or device: check those on a matching device, and expect some manual steps.

### Typing and editing

-   🟢 [typing](typing.md), 21 scenarios and four past fixes caught: Type text and press Enter, Backspace, Delete, or Tab in paragraphs, lists, and tables. `plugins/edit/`. Platform: Android, Mac.
-   🟢 [shortcuts](shortcuts.md), 11 scenarios and two past fixes caught: Which keys fire which command: Ctrl+B, I, and U, clear format, undo and redo, bullets and numbering, font size, list indent. What each command does belongs to its own area, such as [undo-redo](undo-redo.md). `plugins/shortcut/`. Platform: Mac (Cmd).
-   🟢 [undo-redo](undo-redo.md), 14 scenarios and two past fixes caught: Undo and redo edits with Ctrl+Z and Ctrl+Y or Ctrl+Shift+Z (Cmd+Z and Cmd+Shift+Z on Mac), or Undo and Redo at the right end of the row of tabs; the demo's Undo Snapshots pane shows the stack. `core/corePlugin/undo/`, `core/command/undo/`, `core/command/redo/`. Platform: Mac.
-   🟢 [selection](selection.md), 12 scenarios and four past fixes caught: Select text, table cells, and images with the mouse and keyboard. `core/corePlugin/selection/`. Platform: Safari.
-   🟢 [pending-format](pending-format.md), 13 scenarios and one past fix caught: Turn on bold or pick a font with nothing selected, then type; new text uses the default format. `core/corePlugin/format/`. Platform: Android IME.
-   ⬜ ime: Compose text with an IME, such as CJK input or a mobile keyboard. `core/corePlugin/domEvent/DOMEventPlugin.ts`. Platform: Android; partly manual.
-   ⬜ touch: Tap to place the caret; double-tap to select a word. `plugins/touch/`. Platform: touch devices; partly manual.

### Clipboard, Markdown, and export

-   🟢 [paste](paste.md), eight cases: Paste with Ctrl+V, the ribbon, or the paste-options button; content from Word, Excel, PowerPoint, OneNote, Google Sheets, and Word Online is cleaned up for its source. `core/command/paste/`, `plugins/paste/`, `react/pasteOptions/`. Platform: Android, Safari.
-   🟢 [copy-cut](copy-cut.md), 16 scenarios and three past fixes caught: Copy and cut selected content. `core/corePlugin/copyPaste/`, `core/command/cutCopy/`. Platform: Safari.
-   🟢 [drag-drop](drag-drop.md), 10 scenarios and four past fixes caught: Drag content into, within, and out of the editor; dropped HTML is sanitized. `plugins/dragAndDrop/`. Partly manual for files dragged from the OS.
-   🟢 [markdown-typing](markdown-typing.md), 12 scenarios and one past fix caught: Type `*bold*`, `_italic_`, `~strike~`, or `` `code` `` and get the formatting. `plugins/markdown/`.
-   🟢 [markdown-convert](markdown-convert.md), 12 samples and four past fixes caught: Turn Markdown into editor content and back (the demo's Markdown Editor pane). `markdown/`.
-   🟢 [export](export.md), 7 scenarios: Export content as HTML or plain text (title bar Export); the editor stays as it was, and the export window is checked by hand. `controlsV2/demoButtons/exportContentButton.ts`, `core/command/exportContent/`, `dom/modelToText/`.

### Text formatting (Text tab)

-   🟢 [text-style](text-style.md), 13 scenarios and one past fix caught: Bold, italic, underline, strikethrough, superscript, subscript, and change case. `api/segment/`.
-   🟢 [font-and-color](font-and-color.md), 10 scenarios and one past fix caught: Font, font size (set, grow, shrink), text color, and highlight color. `api/segment/`.
-   🟢 [clear-format](clear-format.md), 8 scenarios and one past fix caught: Remove formatting from the selection. `api/format/clearFormat.ts`.
-   🟢 [format-painter](format-painter.md), 12 scenarios and three past fixes caught: Copy formatting onto other text (demo sample). `controlsV2/plugins/FormatPainterPlugin.ts`, `api/segment/applySegmentFormat.ts`.

### Paragraphs and lists (Paragraph tab)

-   🟢 [paragraph-layout](paragraph-layout.md), 13 scenarios and two past fixes caught: Alignment, LTR or RTL direction, indent and outdent, line spacing, and space before and after. `api/block/`.
-   🟢 [block-styles](block-styles.md), 14 scenarios and two past fixes caught: Headings, block quote, and code, and what Enter and Backspace do at a heading's or a quote's edges. `api/block/`, `api/segment/toggleCode.ts`, `plugins/edit/deleteSteps/deleteEmptyQuote.ts`.
-   🟢 [lists](lists.md), 15 scenarios and four past fixes caught: Bulleted and numbered lists, list styles, list level, and start number. `api/list/`.

### Links, images, tables, and other inserted content

-   🟢 [links](links.md), 14 scenarios and four past fixes caught: Insert, edit, and remove links; hover shows a tooltip; Ctrl+click (Cmd+click on Mac) opens the link. `api/link/`, `plugins/hyperlink/`. Platform: Mac.
-   🟢 [images](images.md), 13 scenarios and two past fixes caught: Insert and change images; set size, text wrap, border, shadow, and alt text. `api/image/`.
-   🟢 [image-edit](image-edit.md), 10 scenarios and three past fixes caught: Resize, rotate, crop, and flip an image. `plugins/imageEdit/`. Platform: touch, Safari.
-   🟢 [tables](tables.md), 12 scenarios and four past fixes caught: Insert and format tables, including a total row and last column; shade, border, merge, split, insert and delete rows and columns, set cell size, distribute rows and columns, and align. `api/table/`.
-   🟢 [table-edit](table-edit.md), 18 scenarios and four past fixes caught: Use hover handles to insert rows and columns, resize, move, and select rows or columns. `plugins/tableEdit/`. Platform: touch.
-   ⬜ horizontal-lines: Insert a horizontal line (Insert tab), then click it and resize it with its handles or the arrow keys. `api/block/insertHorizontalLine.ts`, `plugins/horizontalLineEdit/`.
-   🟢 [entities](entities.md), 14 scenarios, two past fixes and one past change caught: Embedded content the editor treats as one unit: the demo's SampleEntity block (Ctrl+M) and the `@` picker's mention; type and press Enter next to one, delete it whole, select, cut, copy, paste, and undo. `api/entity/`, `core/corePlugin/entity/`.

### Automatic formatting and pickers

-   🟢 [auto-format](auto-format.md), 14 scenarios and four past fixes caught: As you type, get bullets, numbering, links, phone and email links, hyphens, fractions, ordinals, horizontal lines, and text direction. `plugins/autoFormat/`.
-   🟢 [custom-replace](custom-replace.md), 10 scenarios: Replace typed strings, such as `;)` with an emoji. `plugins/customReplace/`.
-   🟢 [picker](picker.md), 13 scenarios and one past fix caught: A trigger character opens a picker (demo sample: `@`). `plugins/picker/`, `controlsV2/plugins/SamplePickerPlugin.tsx`.
-   🟢 [emoji](emoji.md), 12 scenarios: Typing `:` opens an emoji picker, built on the picker plugin. `react/emoji/`.

### Find, menus, and editor UI

-   🟢 [find-replace](find-replace.md), 12 scenarios: Find text as you type, step through the matches, and replace one or all (API Playground Find and Replace). `plugins/findReplace/`.
-   🟢 [context-menus](context-menus.md), 16 scenarios, two past fixes and one past change caught: Right-click menus for lists, tables, and images; Shift+F10 or the Menu key opens them from the keyboard. `react/contextMenu/`, `plugins/contextMenuBase/`, `core/corePlugin/contextMenu/`. Platform: Safari, touch.
-   🟢 [ribbon-ui](ribbon-ui.md), 13 scenarios and two past fixes caught: Ribbon buttons, color picker, and input dialogs. `react/ribbon/`, `react/colorPicker/`, `react/inputDialog/`.
-   🟢 [watermark](watermark.md), 9 scenarios: Placeholder text in an empty editor that hides when there's content and comes back when it's empty again. `plugins/watermark/`.

### Editor-wide behavior

-   🟢 [dark-mode](dark-mode.md), 10 scenarios and two past changes caught: Switch to dark mode and back (title bar Dark Mode). `core/editor/Editor.ts` (`setDarkModeState`), `packages/roosterjs-color-utils/`.
-   🟢 [zoom](zoom.md), 14 scenarios and one past fix caught: Zoom the editor (title bar Zoom scales it and fires `zoomChanged`); image, table, and horizontal line handles and scrolling the caret into view keep working at 50% to 200%. `controlsV2/demoButtons/zoomButton.ts`, `plugins/pluginUtils/DragAndDrop/`, `dom/domUtils/scrollRectIntoView.ts`.
-   🟢 [announcements](announcements.md), 14 scenarios and three past fixes caught: Screen reader announcements, such as table selection and list auto-correct. `plugins/announce/`, `core/coreApi/announce/`.
-   🟢 [hidden-properties](hidden-properties.md), 10 scenarios and two past changes caught: Hidden properties, such as undeletable links, survive a reset from HTML (demo Undeleteable Text preset). `plugins/hiddenProperty/`.
-   🟢 [logical-root](logical-root.md), 11 scenarios: Edit inside a logical root, the one part of the editor a host makes editable (demo Logical Root preset). `core/coreApi/setLogicalRoot/`.
-   ⬜ popout: Keep editing in a separate window (title bar Open in a separate window; demo). `controlsV2/demoButtons/popoutButton.ts`.
-   ⬜ legacy-adapter: Run legacy plugins through `EditorAdapter`. `packages/roosterjs-editor-adapter/`.

### Experimental features (off unless the host turns them on)

Each one changes an area above. Toggle them in the demo under Editor Options → Experimental features, and record which were on. Graduated flags (`GraduatedExperimentalFeature`) remain only for backward compatibility and aren't listed.

-   ⬜ `KeepSelectionMarkerWhenEnteringTextNode`: Keeps a pending bold, italic, or underline when CJK typing on mobile starts on an empty line.
-   ⬜ `ShadowDom`: Selection, focus, and inserts work inside a shadow root.
-   ⬜ `FilterInvisibleUnicode`: Strips invisible Unicode tag characters (U+E0000 to U+E007F). On in the demo.
-   ⬜ `HandleDropInternalContent`: Handles content dragged within the same editor. On in the demo.
-   ⬜ `WordLikeStyles`: Word-like list spacing; images without a vertical alignment default to middle (#3482).

## How this list was built

Read from `master` at `be9e310` (2026-11-16), then updated for the 15 commits up to `cc69e7f` (2026-12-08):

-   Plugins: `packages/roosterjs-content-model-plugins/lib/index.ts` and its folders.
-   Core: `packages/roosterjs-content-model-core/lib/corePlugin/` and `lib/command/`.
-   APIs: folders under `packages/roosterjs-content-model-api/lib/publicApi/`.
-   Markdown and React UI: `packages/roosterjs-content-model-markdown/lib/index.ts` and folders under `packages/roosterjs-react/lib/`.
-   Flags: `packages/roosterjs-content-model-types/lib/editor/ExperimentalFeature.ts`. Platform notes come from `isMac`, `isAndroid`, `isSafari`, and `isMobileOrTablet` checks in package `lib/` code.
-   Demo: ribbon tabs and buttons (`controlsV2/tabs/ribbonButtons.ts`), title bar and wired plugins (`controlsV2/mainPane/MainPane.tsx`), plugin toggles and defaults (`controlsV2/sidePane/editorOptions/`), presets, and API Playground entries (`controlsV2/sidePane/apiPlayground/apiEntries.ts`).

Internal plumbing with no user-visible behavior (caching, core API wiring, DOM conversion) isn't listed. To update the list, re-read the same sources, add new folders or exports as ⬜ lines, and remove lines whose code is gone.

## Where a new behavior goes

When a change adds or alters something a user does or sees, find its area in [Areas](#areas):

-   It goes on that area's page, even when a new API, button, option, or shortcut is how a user reaches it: add the new way to the page's sub-features, next to the old ones, with a scenario or sample. An area has one page, so don't start a second one, such as a "V2".
-   An area marked ⬜ has no page yet: keep its line here true.
-   Start a new area only when none fits: add its line here, and its page once it's mapped, following the [Entry contract](#entry-contract).

For example, the special list markers that auto-format makes belong on [lists](lists.md), and the typing that makes them on [auto-format](auto-format.md). When an API for the markers lands, it's a new sub-feature and scenario on `lists.md`, not a second lists map.

## Entry contract

Each feature page is `features/<area>.md`, named after its area id above. It opens with a short paragraph on what the feature does from the user's point of view, then a status line: `Status: 🟢 completed.`, what passes with rooster on which commit, and what's still unchecked. Then it uses exactly these four H2s, in order:

1. `Sub-features`: entry points and variants, with the code behind each.
2. `How to get to it (user POV)`: steps from opening the demo to using the feature, with the labels a user sees.
3. `Driving it with rooster`: how to drive the feature with `yarn rooster` (`tools/rooster/`): its samples, useful checks, and kept cases, each case with the date, commit, and browser it was proven on, plus the manual route for anything rooster can't drive yet.
4. `Gotchas`: what can fool you, such as detection rules, browser differences, demo-only defaults, and skipped tests.

State expected results inside those sections, each tied to the test that asserts it or the fix whose description states it, or marked "needs maintainer confirmation".
