# Images

A user puts an image in the editor by pasting it, or with Insert image, and changes it: its size, how text wraps around it, its border and shadow, and its alt text. They select it with a click or the keyboard, and delete it. Each change edits the image through the Content Model, and one Ctrl+Z undoes it. Resizing, rotating, cropping, and flipping, with the image's handles, the Image tab, or its menu, are a separate area, [`image-edit`](image-edit.md).

Status: 🟡 drafted. 13 scenarios are ✅ proven with rooster on `3dafc3a` (2026-12-17), and checks on them caught two fixed bugs on the commits before the fixes: #3433 and #3418 (see [Driving it with rooster](#driving-it-with-rooster)). Still unchecked: Insert image and Change Image, which open a file picker rooster can't fill; dropping an image file; Text wrap: In line with text and Square right; the border styles other than dashed, the widths other than 12 pt, and the colors other than red; the shadows other than bottomRight; Remove image, Copy image, and Cut image on the image menu; Backspace on a selected image; the image presets; dark mode; browsers other than Edge; and macOS. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

The ribbon's **Image** tab (`controlsV2/tabs/ribbonButtons.ts`) has Insert image, the border buttons, Change Image, Image Shadow, Image Size, and the Text wrap buttons, then the image-edit buttons Crop Image, Rotate Image, and Flip Image (see `image-edit`). Every button but Insert image is disabled unless the selection includes an image: they check `canAddImageAltText`, which the format state sets when any selected segment is an image (`packages/roosterjs-content-model-dom/test/modelApi/editing/retrieveModelFormatStateTest.ts` 'With selection under image'), and then they change every image in the selection.

-   **Insert image** (also on the Insert tab): opens the browser's file picker for `image/*` and inserts each file with `insertImage`, which reads it as a data: URL, puts it at the caret, and selects it (`react/ribbon/buttons/insertImageButton.ts`, `api/image/insertImage.ts`).
-   **Paste**: Ctrl+V with an image on the clipboard, such as a screenshot, or with HTML that has an `<img>`, such as a copy from a web page, goes through the [paste](paste.md) area (`core/command/paste/`, `plugins/paste/`). The image keeps its source, alt text, and size, unless it's wider than the editor: then it loses its width and height so it fits (`plugins/paste/parsers/imageSizeParser.ts`, #3199). A normal paste of only an image keeps the caret's text format for what's typed after it (`core/command/paste/mergePasteContent.ts`, #3433).
-   **Image Size**: a dialog, "Image Size", with Width and Height boxes that take CSS values, such as 200px, 50%, or auto, and blank for auto. Enter or OK calls `setImageSize`; a value the browser can't read as a size changes nothing (`controlsV2/demoButtons/imageSizeButton.ts`, `api/image/setImageSize.ts`, #3499).
-   **Text wrap: In line with text**, **Text wrap: Square left**, **Text wrap: Square right**, and **Text wrap: Top and bottom**: `setImageTextWrap` makes the image inline, floats it left or right, or makes it a block on a line of its own (`controlsV2/demoButtons/imageTextWrapButtons.ts`, `api/image/setImageTextWrap.ts`, #3504).
-   **Image Border Color**, **Image Border Width** (8 to 72 pt), and **Image Border Style** (dashed, dotted, solid, double, which the menu lists as "doubled", groove, ridge, inset, and outset): each calls `setImageBorder` with one part of the border and a 5 px corner radius, and keeps the parts the image already has; a new border gets 1 px and solid for the parts it lacks (`controlsV2/demoButtons/imageBorder*Button.ts`, `api/image/setImageBorder.ts`, `packages/roosterjs-content-model-api/lib/modelApi/image/applyImageBorderFormat.ts`). **Remove Image Border** removes it (`controlsV2/demoButtons/imageBorderRemoveButton.ts`).
-   **Image Shadow**: ten choices, listed by their names: noShadow, bottomRight, bottom, bottomLeft, right, center, left, topRight, top, and topLeft. Each calls `setImageBoxShadow` with a gray (#aaaaaa) shadow and a 4 px margin on every side, and noShadow removes both (`controlsV2/demoButtons/imageBoxShadowButton.ts`, `api/image/setImageBoxShadow.ts`).
-   **Change Image**: opens the file picker and gives the selected image the new file with `changeImage`, which also clears its width, height, alt text, and edit info (`controlsV2/demoButtons/changeImageButton.ts`, `api/image/changeImage.ts`).

Elsewhere:

-   Selecting: a click selects an image, and in the demo, where the image-edit plugin is on, also shows its handles (see `image-edit`). From the keyboard, Shift+ArrowRight or Shift+ArrowLeft across just an image selects it as an image (`core/corePlugin/selection/SelectionPlugin.ts`, `core/corePlugin/selection/isSingleImageInSelection.ts`). A selected image shows a #DB626C outline (`core/coreApi/setDOMSelection/setDOMSelection.ts`). Outside Safari, pressing Shift or a modifier with an image selected turns the selection into a range around the image, and Shift+F10 turns it back (#3418).
-   The image menu: right-click a selected image, or press Shift+F10 on Windows or Linux: Add alternate text, Size (Best fit, Small, Medium, Original), Crop image, Remove image, Rotate image, Flip image, Copy image, and Cut image (`react/contextMenu/menus/createImageEditMenuProvider.tsx`; on in the demo through the `imageMenu` option). The demo sets alt text only here: Add alternate text opens a dialog with one box, and Enter or OK calls `setImageAltText` (`api/image/setImageAltText.ts`). Size, Crop image, Rotate image, and Flip image are in `image-edit`.
-   Delete or Backspace removes a selected image (`packages/roosterjs-content-model-dom/lib/modelApi/editing/deleteSelection.ts`), and so does Remove image on the menu.
-   An image in a table cell or a list item is selected and changed the same way.

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Put an image in: copy one, from a screenshot tool or a web page, and press Ctrl+V in the editor; or click the **Insert** or **Image** tab, click **Insert image**, and pick a file. To start from an image, click **Show side pane**, then **Presets**, and pick one of the Image 64x64 presets, or add `?preset=image64x64Gradient` to the URL (`controlsV2/sidePane/presets/allPresets/imagePresets.ts`).
3. Select the image: click it, and a frame with handles appears; or put the caret just before it and press Shift+ArrowRight.
4. Click the **Image** tab. Its buttons show only icons; hover one for its name. At 1280 px wide, all of them fit on the tab.
5. For alt text, right-click the image, or select it and press Shift+F10 (Windows and Linux), then pick **Add alternate text**, click the box, replace its text, and press Enter.
6. To delete it, select it and press Delete.
7. Ctrl+Z undoes each change.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives images with scenarios, as for [tables](tables.md#driving-it-with-rooster): JSON files of steps a user takes, played with `play`. Insert image and Change Image open the browser's file picker, which rooster can't fill, so every scenario puts its image in by pasting: `_image.html`, a 200 x 100 PNG embedded as a data: URI, with alt text and text after it, like a copy from a web page; or the paste library's `image-png-only.json`, a clipboard with only a PNG on it, like a screenshot tool's copy (hand-written, as its `provenance` says). rooster can't right-click either, but Shift+F10 on a selected image opens the same image menu, so scenarios reach it from the keyboard.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/images/image-border.json --checks tools/rooster/scenarios/images/_checks/image-border.json
yarn rooster click --selector "#RoosterJsContentDiv img"    # or --label "Image Shadow", or --text "bottomRight"
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/images/`](../../../../tools/rooster/scenarios/images/)); each pastes `_image.html` unless it says otherwise:

-   `paste-image-with-text`: just the paste.
-   `paste-image-after-colored-text`: pastes `image-png-only.json`, types "Red" in red, pastes the image again with Ctrl+V, and types "after".
-   `image-size-dialog`: Image Size, with Width 100px and Height 50px.
-   `text-wrap-square-left`: Text wrap: Square left.
-   `text-wrap-top-and-bottom`: Text wrap: Top and bottom.
-   `image-border`: Image Border Style dashed, Image Border Width 12, then Image Border Color red.
-   `remove-image-border`: a dashed border, then Remove Image Border.
-   `image-shadow`: Image Shadow, bottomRight.
-   `alt-text-from-menu`: selects the image with Shift+ArrowRight, opens its menu with Shift+F10, and sets its alt text with Add alternate text.
-   `delete-image-with-keyboard`: selects the image with Shift+ArrowRight and presses Delete.
-   `image-menu-from-keyboard`: selects the image with Shift+ArrowRight and presses Shift+F10.
-   `image-in-table-cell`: pastes `_image-in-table.html`, a table with the image alone in its first cell, and deletes the image from the keyboard.
-   `image-in-list-item`: pastes `_image-in-list.html`, a bulleted list whose first item starts with the image, and sizes the image with Image Size.

They aren't in the default `diff`, for the reason tables gives: a scenario clicks its build's ribbon, and older builds lack some of these buttons, such as Image Size (#3499) and the Text wrap buttons (#3504). For any change to images, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/images
```

Useful checks for images (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `image`: the count, `alt`, the rendered `width` and `height` (computed, without the border), `naturalWidth` and `naturalHeight`, `src` (`{ "startsWith": ... }` reads its start, such as a PNG header that gives its size), and `attributes`.
-   `css` on `img`: `float` and `display` for text wrap, the `border*` properties, `boxShadow` and the margins, and `outlineStyle` and `outlineColor` for the selection's outline.
-   `table` and `list`, for an image in a cell or an item; `undo` and `noPageErrors`.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `ad52521` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/images/_checks/), with the same name as the scenario and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/images/paste-image-after-colored-text.json --checks tools/rooster/scenarios/images/_checks/paste-image-after-colored-text.json --base 005e981 --candidate 8d5e38c
```

Each scenario's checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3433 (`005e981` → `8d5e38c`): in `paste-image-after-colored-text`, the base makes the text typed after the pasted image black (`rgb(0, 0, 0)`), and the fix keeps it red (`rgb(200, 38, 19)`), like the text before the image. That check's basis is `report`: it's what #3433's PR fixes (see Needs maintainer confirmation).
-   #3418 (`fb75ae6` → `82f273d`): in `image-menu-from-keyboard`, pressing Shift on the base turns the image selection into a range and nothing turns it back, so after Shift+F10 the image loses its outline, the image menu doesn't open, and the caret ends up before the image. The fix selects the image again, with its outline, and opens the image menu.

All four builds predate the DevTools hook (#3455), so these checks read the DOM only. Every scenario also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change.

On `3dafc3a`, #3602's head, whose packages and demo are `master` at `11d5a33`, with the same harness tree, browser, and OS, all 13 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`), whose basis is the map, apart from the checks listed under Needs maintainer confirmation below. `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/images`, found no differences, and the house rules held on every sample.

For anything rooster can't drive yet, use the demo by hand: Insert image and Change Image with a file from your disk, an image file dragged in from the desktop (the drag-drop area), and a right-click on the image. The Content Model pane shows an image's format, and the Format State pane shows "In Image" when an image is selected.

An image bug's PR gives its starting content as a scenario, as tables describes (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)): it adds the scenario to `tools/rooster/scenarios/images/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the steps out for a person: for `_image.html`, open the file in a browser, copy the image and its text, and paste them into the editor. `yarn rooster play <scenario>` replays the same steps.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-api/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `publicApi/image`. None of the tests cited here are Chrome-only.

-   A pasted image keeps its width when it's no wider than the editor. `packages/roosterjs-content-model-plugins/test/paste/parsers/imageSizeParserTest.ts` 'Width less than editor view width', which has no height. ✅ on `3dafc3a`. That it keeps its height, source, and alt text needs maintainer confirmation (see below).
-   A normal paste of only an image doesn't force black into the format the paste uses, so the paste keeps the caret's text color. `packages/roosterjs-content-model-core/test/command/paste/mergePasteContentTest.ts` 'Merge paste content | Paste Type = normal | Paste an image only should not force text color to black' (#3433). ✅ on `3dafc3a`: the text typed after the image stays red, which needs maintainer confirmation (see below).
-   Image Size sets the width and height to the values in the dialog. `publicApi/image/setImageSizeTest.ts` 'Sets both dimensions and preserves other image properties'. ✅ on `3dafc3a`: Width 100px and Height 50px make the 200 x 100 image 100 x 50.
-   Square left floats the image left; Top and bottom makes it a block with no float. `publicApi/image/setImageTextWrapTest.ts` 'Square left' and 'Top and bottom'. ✅ on `3dafc3a`.
-   Each border button changes one part of the border and keeps the rest, with a 5 px radius. `modelApi/image/applyImageBorderFormatTest.ts` 'apply only style to image without format', 'apply only width to image with format in points', and 'apply only color to image with format'; `publicApi/image/setImageBorderTest.ts` 'Doc with selection and image - set style'. ✅ on `3dafc3a`: dashed, then 12 pt (16 px), then red.
-   Remove Image Border removes the border. `setImageBorderTest.ts` 'Doc with selection and image - remove border'. ✅ on `3dafc3a`.
-   Image Shadow sets the shadow and the margins the demo passes. `publicApi/image/setImageBoxShadowTest.ts` 'Doc with selection and image'. ✅ on `3dafc3a`: bottomRight is `rgb(170, 170, 170) 4px 4px 3px 0px` with 4 px margins.
-   Add alternate text sets the image's alt text. `publicApi/image/setImageAltTextTest.ts` 'Doc with selection and image'. ✅ on `3dafc3a`.
-   Delete removes a selected image, leaves the caret in its place, and keeps the text after it. `packages/roosterjs-content-model-dom/test/modelApi/editing/deleteSelectionTest.ts` 'Delete image with border', for the image and the caret, and `deleteSegmentTest.ts` 'paragraph has segments, deleting image', in the same folder, for the text. ✅ on `3dafc3a`.
-   Shift+ArrowRight across just an image selects it as an image (`packages/roosterjs-content-model-core/test/corePlugin/selection/SelectionPluginTest.ts` 'onSelectionChange on image | 4'), and Shift+F10 on a range that holds just an image selects the image (same file, 'From Range, Press Shift+F10 with a single image in selection', #3418). ✅ on `3dafc3a`.
-   One Ctrl+Z undoes each of these changes. That's the map's house rule; no test asserts it for images. It held in every scenario.
-   Insert image puts the file's image at the caret and selects it: `publicApi/image/insertImageTest.ts` 'Insert image with selection'. Change Image replaces the source and clears the size and alt text: `publicApi/image/changeImageTest.ts` 'Doc with selection and image'. Not checked with rooster: both need the file picker.

Needs maintainer confirmation:

-   That the text typed after a pasted image keeps the caret's color. That's what #3433's PR fixes ('Fix text color turning black after pasting an image'), but its test asserts the format the paste uses, not the typed text, so `paste-image-after-colored-text`'s check for it has a `report` basis. Its two other checks are controls on its own steps, the red text before the image and the second paste, with an `assumption` basis.
-   That a paste keeps an image's height, source, and alt text. The paste's parser clears the height only with a width that's too wide (`plugins/paste/parsers/imageSizeParser.ts`), and `packages/roosterjs-content-model-dom/test/domToModel/processors/imageProcessorTest.ts` 'Image with src and alt' asserts the source and alt text for an `<img>` converted on its own. No test pastes one from a web page (`packages/roosterjs-content-model-plugins/test/paste/word/processPastedContentFromWacTest.ts` 'Contain Single WAC Image' pastes one from Word Online), so `paste-image-with-text`'s check for them has an `assumption` basis.
-   That Delete removes an image in a table cell and keeps the cell and the table, and that Image Size sizes an image in a list item and keeps the list's items. No test covers an image in a table or a list, so every check in `image-in-table-cell` and `image-in-list-item`, apart from undo and page errors, has an `assumption` basis.
-   Every assumption and the `report` check held on `3dafc3a`.
-   Expected results in Safari, Firefox, Android, and iOS.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The steps ran on Windows. Ctrl+V is written `ControlOrMeta+v`, which presses Ctrl there and Cmd on a Mac, but macOS isn't checked. There, Playwright sends Home and End as scroll commands that don't move the caret, Shift+Home as a select-to-the-start-of-the-document command, and Ctrl+Home with no editing command, and Chromium doesn't open a context menu for Shift+F10 (`web_frame_widget_impl.cc`), which `alt-text-from-menu` and `image-menu-from-keyboard` press.
-   The Image tab's buttons show only icons, but each has its name as an `aria-label`, so steps click them with `label`. Menu items are clicked by their `text`, which is Playwright's `getByText`: it matches every element whose text contains the words, ignoring case, hidden ones included. "12" picks the 12 pt border width, but "Size" matches four elements once the image menu is open, so `resize-from-menu` in `image-edit` picks it with `"nth": 3`.
-   Insert image and Change Image click a file input from script (`fileInput.click()`). rooster has no step that picks a file, so in a rooster run the click inserts nothing.
-   In the demo, clicking an image also starts the image-edit plugin's edit, which wraps the image in a span with a shadow root until the edit ends (see `image-edit`). A ribbon click ends the edit and keeps the image selected, so the Image tab's changes undo cleanly. Delete during the edit is different: the image still has the plugin's hidden editing marker, which the HTML that Ctrl+Z restores doesn't have, so rooster's undo check fails on the Content Model, and one Ctrl+Z brings the image back inside the edit's span (see `image-edit`'s Gotchas). That's why this area's delete scenarios select the image from the keyboard, which doesn't start an edit; `image-edit`'s `undo-delete-then-edit-again` needs the click, so it ends with a ribbon change instead.
-   Pressing Shift with an image selected turns the selection into a range around the image (`SelectionPlugin.ts`; `SelectionPluginTest.ts` 'key down - other key with modifier key', with Ctrl). Shift+F10 selects it as an image again only since #3418.
-   After a paste, the "(Ctrl)" paste-options button shows, and the next Control, even in Ctrl+Home, opens its options. Scenarios that start from the keyboard press Escape first, which closes the button.
-   A floated image's computed `display` is `block`, so check `float`, not `display`, for Square left and Square right.
-   Remove Image Border keeps the 5 px corner radius the other border buttons set, since `setImageBorder` keeps the radius when it isn't given, as its doc comment says (`api/image/setImageBorder.ts`), so the image's corners stay rounded.
-   The Image Size dialog's Width box starts with the current width, and typing adds to it: select its text first (End, then Shift+Home). Tab into Height selects its text.
-   Add alternate text's box has no label and isn't focused when the dialog opens, so a step clicks it with `[role='dialog'] input`.
-   With a table first in the editor, Ctrl+Home puts the caret before the table, outside its cells. `image-in-table-cell` reaches the image from the next cell: Home, ArrowLeft, then Shift+ArrowLeft.
-   The `image` check reads the computed width and height, so a border or a shadow doesn't change them.
-   rooster can't load `?preset=` URLs, right-click, or pick a file yet: make images with a paste, and reach the image menu with Shift+F10.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which a scenario that pastes overwrites.
