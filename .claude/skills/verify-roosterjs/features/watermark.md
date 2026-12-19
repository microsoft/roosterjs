# Watermark

A user sees placeholder text, such as "Type content here ...", in an empty editor. It goes away as soon as they type, or once the editor holds anything that doesn't count as empty, such as a second line, an indent, or a list, and it comes back when they delete everything. It's a light gray, a little smaller than typed text, and a dimmer gray in dark mode. It isn't content: it's a style on the editor, so it's never in the editor's HTML or the Content Model, and undo doesn't see it.

Status: 🟢 completed. 9 scenarios pass with rooster on `265593d` (2026-12-18). The checks here don't read the watermark itself, so each scenario's checks pin the content that decides whether it shows, and its screenshot shows the watermark; for the same reason, no past fix was calibrated with `verify` (see [Driving it with rooster](#driving-it-with-rooster)). One finding needs maintainer confirmation: when dark mode turns on while the editor has content, deleting everything brings the watermark back in white, like typed text. Still unchecked: an image, an entity, a right margin, or two line breaks in an empty editor; IME composition; a host's own font, size, and color; switching back to light mode; turning the plugin off in Editor Options; a shadow root; macOS; and browsers other than Edge. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

`WatermarkPlugin` (`plugins/watermark/WatermarkPlugin.ts`) takes the text and, optionally, a `WatermarkFormat` with `fontFamily`, `fontSize`, and `textColor` (`plugins/watermark/WatermarkFormat.ts`). Without one, it's 14px and `#AAAAAA`.

-   **How it shows**: as the `::before` of the editor's own element, with `position: absolute`, `pointer-events: none`, `margin-inline-start: 1px`, `content` set to the text, and the format's `font-family`, `font-size`, and `color`, each with `!important`. `setEditorStyle` writes that rule into a `<style>` element at the end of the document's body, or in the shadow root (`core/coreApi/setEditorStyle/setEditorStyle.ts`, `appendToRoot` in `core/editor/core/DOMHelperImpl.ts`), and hiding the watermark removes the rule. The 1px margin keeps the caret in sight in high-contrast themes (#3031, for #3030).
-   **When it shows**: when the editor is ready, and after each content change, `input`, and IME composition, the plugin asks `isModelEmptyFast` (`plugins/watermark/isModelEmptyFast.ts`, exported since #2888) and shows or hides it. Typed text (an `insertText` input) hides it right away, without asking, and so does the start of an IME composition (#2913, for #2903; before it, #2611 hid the watermark when a composition ended).
-   **What counts as empty**: no blocks; or one paragraph with no text, image, entity, or other element, no left or right margin above 0 (#2625, for #2622), and at most one line break. A second block, or a first block that isn't a paragraph, such as a list, a table, a quote, a horizontal line, or an entity, isn't empty. A paragraph's heading and alignment don't matter.
-   **Dark mode**: when the editor switches between light and dark while the watermark shows, the plugin writes it again with the dark or the light color (#2702). It gets the dark color once, from the editor's color manager (`getColorManager().getDarkColor`), the first time dark mode turns on while it shows; until then, a watermark shown in dark mode has no color of its own (see Gotchas).
-   **Subclasses**: `watermark`, the text, is protected (#2614), and so are `show` and `hide`, so a host can subclass the plugin to change them.

The demo turns the plugin on with the text "Type content here ..." and no format (`watermarkText` in `controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`, used in `controlsV2/mainPane/MainPane.tsx`). In the side pane, **Editor Options** → **Plugins** has a **Watermark Plugin** checkbox, which recreates the editor with or without it, and a **Watermark text:** box, which recreates the editor with the new text when you click away from it (`controlsV2/sidePane/editorOptions/Plugins.tsx`).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`. The empty editor shows "Type content here ..." in light gray at its top left.
2. Click in the editor and type: it goes away. Select everything with Ctrl+A (Cmd+A on a Mac) and press Backspace: it comes back.
3. In the empty editor, press Enter, or click **Increase indent** or **Bulleted list** on the Main tab: it goes away. On the **Paragraph** tab, pick **Heading**, then **Heading 1**: it stays.
4. In the empty editor, click **Dark Mode**, the moon among the buttons at the right end of the row of tabs: it turns a dimmer gray.
5. To change it, click **Show side pane**, then **Editor Options**, open **Plugins**, and edit **Watermark text:** under **Watermark Plugin**; the new text shows once you click away. Clear **Watermark Plugin** to turn it off.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives the watermark with scenarios: JSON files of steps a user takes, played with `play`. The steps type, press keys, click the ribbon and **Dark Mode**, and change Editor Options in the side pane. Every step acts like a user, never through editor APIs.

The checks here don't read the watermark: it's the `::before` of the editor's own element, which a `css` check with `pseudo` reads only with `"page": true`, as [dark-mode](dark-mode.md) says, and these checks were written before that. So each scenario's checks pin the content that decides whether it shows, as `isModelEmptyFast`'s tests define it, and its screenshot, of the whole page, shows the watermark. Look at the screenshot: the checks pass whether or not the watermark is right.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/watermark/delete-all-shows.json --checks tools/rooster/scenarios/watermark/_checks/delete-all-shows.json
yarn rooster screenshot            # the whole page, with the watermark when it shows
yarn rooster screenshot --selector div --padding 8    # just the editor's first line, where the watermark sits
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/watermark/`](../../../../tools/rooster/scenarios/watermark/)); each starts in the empty editor, and each line ends with what its screenshot showed on `265593d`:

-   `type-hides`: types Hello. Hidden.
-   `delete-all-shows`: types Hello world, then presses Ctrl+A and Backspace. Shown.
-   `enter-hides`: presses Enter. Hidden.
-   `indent-hides`: clicks Increase indent. Hidden.
-   `bullets-hide`: clicks Bulleted list. Hidden.
-   `heading-keeps-watermark`: picks Heading 1 on the Paragraph tab. Shown.
-   `dark-mode-while-empty`: clicks Dark Mode, then types `a` and deletes it. Shown, in a dimmer gray.
-   `dark-mode-then-delete-all`: types Hello, clicks Dark Mode, then presses Ctrl+A and Backspace. Shown, in white. It backs a finding.
-   `custom-text`: changes Watermark text to `Say hi` in Editor Options, then types `a` and deletes it. Shows Say hi.

They aren't in the default `diff`, which plays `tools/rooster/samples/`. For any change to the watermark, compare them, and look at their screenshots too, since `diff` can't see the watermark either; it saves each side's `editor.png` under `samples/<scenario>.json/base/` and `candidate/` in its output folder:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/watermark
```

Useful checks for the content that decides it:

-   `model` with a `where` and a `count`, such as `{ "blockType": "Paragraph" }` for the number of paragraphs, nested ones included, or `{ "segmentType": "Text", "text": "Hello" }`; and with a `path`, such as `blocks[0].format.marginLeft` for an indent.
-   `text` with `"equals": ""` for an empty editor, `dom` for its one `br` or an `h1`, and `list` for a bullet.
-   `css` with no selector, for the editor itself: in dark mode it's `rgb(51, 51, 51)` with white text.
-   `undo` and `noPageErrors`.

There's no kept case for the watermark, and no fix could be proven with `verify`:

-   #2625, which made an indent count as content: rooster can't build its parent, `8d2aa9f` (May 2024), whose demo build stops on 419 TypeScript errors, most of them in the legacy `roosterjs-editor-*` packages.
-   #2611 and #2913, which hide the watermark when an IME composition ends and, since #2913, when one starts: rooster can't compose with an IME, and #2611's commits are from May 2024 too.
-   #3031, the 1px margin for the caret in high-contrast themes: rooster can't turn on forced colors, and checks can't read the watermark's position.
-   #2702, the dark color: the checks here don't read it, though a `css` check with `"page": true` and `"pseudo": "::before"` can. The runs' screenshots show the change by eye instead. On `08c948c`, the commit before it, the watermark keeps its light gray in dark mode, whether dark mode turned on while it showed (`dark-mode-while-empty`) or before it showed (`dark-mode-then-delete-all`). On `d8854e7`, #2702, the first turns a dimmer gray and the second turns white, as on `265593d`. Both builds passed both scenarios' checks and kept the house rules.

On `265593d`, with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `dfe3698`, all 9 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`), and every one kept the house rules: no page errors, and one Ctrl+Z undid the last change. Its screenshot showed the watermark as each scenario's line above says. `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/watermark`, found no differences. The finding has no checks file that fails on master, since the checks here were written before a `css` check with `"page": true` could read the watermark's color; its screenshot is the evidence.

A watermark bug's PR gives its starting content as a scenario (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)): it adds the scenario to `tools/rooster/scenarios/watermark/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. A `css` check with `"page": true` and `"pseudo": "::before"` reads the watermark's style, such as its color; for anything else, its evidence is the screenshots, cropped to the editor's first line, such as with `yarn rooster screenshot --selector div --padding 8`. Its "Try it yourself" writes the steps out as what a person types and clicks on the public demo and on the PR's preview, such as: `Hello` in the editor, Dark Mode, then Ctrl+A and Backspace.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/watermark/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `test/watermark`. None of these tests are Chrome-only. `WatermarkPluginTest.ts` gives the plugin a mock editor and a mock `isModelEmptyFast`, so it asserts the style rule the plugin writes, not what a person sees. The checks here don't read the watermark, so a result about it says what the screenshots showed, and ✅ marks only what a check read:

-   An empty editor shows the watermark once the editor is ready, with the host's text, 14px, and `#AAAAAA`. `WatermarkPluginTest.ts` "WatermarkPlugin" › "No format, empty editor, with text". Not checked with rooster: the checks here don't read the watermark. Seen at every scenario's start on `265593d`, and with the text from Editor Options in `custom-text`. A host's own format: "Has format, empty editor, with text". Not checked with rooster yet; the demo passes none.
-   Typed text hides it right away, without checking the content. `WatermarkPluginTest.ts` "Input event with insertText". Not checked with rooster: the checks here don't read the watermark. Seen hidden on `265593d` after typing; the check pins the typed text.
-   After an input, it hides once the editor isn't empty, and shows again once it is. `WatermarkPluginTest.ts` "No format, empty editor, with text" and "No format, not empty editor, with text". Seen on `265593d` in the scenarios; the next items say which content counts as empty.
-   One paragraph with only a line break, and the caret, is empty. `isModelEmptyFastTest.ts` "Single Paragraph block - one BR segment" and "Single Paragraph block - one selection marker and one BR segment". Ctrl+A and Backspace leave that: deleting a paragraph's only text when it's all selected leaves the caret in an empty paragraph (`packages/roosterjs-content-model-dom/test/modelApi/editing/deleteSelectionTest.ts` "Single text selection"), and an empty paragraph gets a line break (`packages/roosterjs-content-model-dom/test/modelApi/common/normalizeParagraphTest.ts` "Add Br for empty paragraph"). ✅ on `265593d` for that content: one paragraph, one `br`, and no text. The watermark isn't checked; seen shown.
-   A paragraph with text isn't empty, and neither are two blocks. `isModelEmptyFastTest.ts` "Single Paragraph block - one text segment" and "Multiple blocks". Enter in an empty line makes two empty paragraphs (`packages/roosterjs-content-model-plugins/test/edit/keyboardEnterTest.ts` "Single paragraph, only have selection marker"). ✅ on `265593d` for that content, after typing and after Enter. The watermark isn't checked; seen hidden.
-   A paragraph with a left margin isn't empty. `isModelEmptyFastTest.ts` "Single Paragraph block - left margin 0.25rem" (#2625). Increase indent gives a paragraph 40px (`packages/roosterjs-content-model-api/test/modelApi/block/setModelIndentationTest.ts` "indent" › "Group with selected paragraph", whose paragraph has selected text rather than an empty line). ✅ on `265593d` for the 40px on an empty line. The watermark isn't checked; seen hidden.
-   An image, an entity, a right margin, or two line breaks isn't empty either. `isModelEmptyFastTest.ts` "Single Paragraph block - one image segment", "Single Paragraph block - one entity segment", "Single Paragraph block - right margin 10px", and "Single Paragraph block - two BR segment". Not checked with rooster yet.
-   Switching to dark mode while it shows gives it the dark version of its color, and switching back gives the light one. `WatermarkPluginTest.ts` "WatermarkPlugin dark mode" › "Has format, empty editor, with text" (#2702). The editor's black text on white turns dark (`packages/roosterjs-content-model-core/test/corePlugin/lifecycle/LifecyclePluginTest.ts` "Handle ContentChangedEvent, change color"), with the demo's dark colors for those, white text on `#333333` (`packages/roosterjs-color-utils/test/utils/getDarkColorTest.ts` "textColors" and "backgroundColors"). ✅ on `265593d` for the editor's colors. The watermark isn't checked; seen in a dimmer gray. Switching back isn't checked with rooster yet.
-   One Ctrl+Z undoes each scenario's last change. That's the map's house rule; no test asserts it for the watermark. It held in every scenario.

Needs maintainer confirmation:

-   A list in an empty editor hides the watermark. Bulleted list passes `UL` to `setListType` (`packages/roosterjs-content-model-api/test/publicApi/list/toggleBulletTest.ts` "toggleBullet"), which turns the only, empty line into a list item (`packages/roosterjs-content-model-api/test/modelApi/list/setListTypeTest.ts` "still turn on list for empty paragraphs if it is the only selected paragraph", which tests it with `OL`); ✅ on `265593d` for the bullet. A first block that isn't a paragraph isn't empty (`isModelEmptyFastTest.ts` "Single FormatContainer block", "Single Divider block", and "Single Entity block"), but no test builds a list. Seen hidden on `265593d`.
-   An empty heading keeps the watermark. Heading 1 makes the line an `h1` (`packages/roosterjs-content-model-api/test/publicApi/block/setHeadingLevelTest.ts` "setHeadingLevel to 1" › "Collapsed selection", whose paragraph has text rather than an empty line); ✅ on `265593d` for the `h1`. `isModelEmptyFast` doesn't look at a paragraph's heading, but no test has one. Seen shown on `265593d`.
-   The finding in Gotchas: the white watermark in dark mode.
-   Expected results in Safari, Firefox, Android, and iOS, and with an IME.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The watermark is the `::before` of the editor's own element, from a `<style>` element outside the editor. A check without `"page": true` matches only the editor's descendants, so it can't read it, but a `css` check with `"page": true`, `"selector": "#RoosterJsContentDiv"`, and `"pseudo": "::before"` reads its style, as [dark-mode](dark-mode.md) says. No scenario here does yet, so look at the screenshots, or crop to the editor's first line with `yarn rooster screenshot --selector div --padding 8`.
-   The watermark isn't content, so showing or hiding it doesn't change the editor's HTML, and rooster's undo check can't see it: one Ctrl+Z after typing brings back the empty editor, and the watermark with it, but the check compares only the content.
-   Switching to dark mode changes the editor's HTML but isn't an undo step, so a scenario that ended on the switch would break the undo house rule (see [dark-mode.md](dark-mode.md)). Each dark mode scenario ends with an edit after the switch: `dark-mode-while-empty` types `a` and deletes it, which brings the watermark back in its dark color, and `dark-mode-then-delete-all` deletes everything with Ctrl+A and Backspace, which brings it back white (see below).
-   Each change in Editor Options recreates the editor, so option steps go first. The Watermark text box applies its text when it loses focus, so `custom-text` clicks in the editor twice after typing in it: the first click leaves the box, which recreates the editor, and the second clicks in the new one.
-   Shift+Enter in an empty editor makes a second paragraph, as Enter does (seen on `265593d`; [typing.md](typing.md) maps Shift+Enter as the same paragraph split), so typing can't make one paragraph with two line breaks, one of the other ways a paragraph without text counts as not empty.
-   The watermark sits at the editor's start edge, not where the paragraph's text starts, since it's on the editor: an empty paragraph that's centered keeps it at the left (seen on `265593d` in a one-off run), while an indented one hides it.
-   When dark mode turns on while the editor has content, the watermark that shows later in dark mode, such as after Ctrl+A and Backspace, is white, the editor's text color, and looks like typed text. The plugin gets the dark color only when dark mode turns on while the watermark shows; otherwise its rule in dark mode has no color, and the `::before` takes the editor's. Seen on `265593d` and on `d8854e7`, #2702, but not on `08c948c`, the commit before it, where the watermark keeps its light gray in dark mode. By the same code, a host that starts in dark mode would show it white from the start; rooster's browser prefers light, so the demo starts light, and that isn't checked. Needs maintainer confirmation; `dark-mode-then-delete-all`'s screenshot shows it.
-   The steps ran on Windows, and macOS isn't checked. On a Mac, Playwright 1.65.1 sends Cmd+A to Edge and Chrome as `selectAll` and Backspace as `deleteBackward`, sends typed characters with no editing command, and sends Enter with none, since it drops every `insert…` command (`chromium/crInput.ts`).
