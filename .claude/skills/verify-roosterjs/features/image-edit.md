# Image editing

A user resizes, rotates, crops, and flips an image. Clicking an image shows a frame with handles: dragging a corner resizes it and keeps its shape, a side stretches it, and the round handle turns it. On the Image tab, Crop Image shows crop handles, and Rotate Image and Flip Image turn and mirror the image at once; the image's right-click menu has the same commands and preset sizes. An edit shows on a copy of the image until it ends; then the plugin writes the result into the image, and Ctrl+Z undoes it (see [Gotchas](#gotchas) for what the next Ctrl+Z does). The Image Size dialog, borders, shadows, text wrap, and alt text are the [`images`](images.md) area.

Status: 🟢 completed. 10 scenarios pass with rooster on `3dafc3a` (2026-12-17), and checks caught three fixed bugs on the commits before the fixes: #3414; #3415, with a copy of one of the scenarios for the older ribbon; and #3492, with a proof scenario of its own (see [Driving it with rooster](#driving-it-with-rooster)). rooster drags the handles: they're in a shadow root, and the CSS selectors its steps use reach into it. One finding needs maintainer confirmation: one Ctrl+Z after an image edit, or after Delete on an image that was clicked, leaves the image inside the span the plugin wraps it in, so the next Ctrl+Z only takes that span away (see [Gotchas](#gotchas)). Still unchecked: the other corner and side handles; Shift on a side handle; the 10 px minimum; Rotate Image, Left; Flip Image, vertical, and flips after a rotation; Size, Best fit, Small, and Original, and Crop image, Rotate image, and Flip image on the image menu; moving the crop area or its bottom-right corner from the keyboard, and Escape in crop mode; Escape after a handle drag (seen discarding a resize, but see Gotchas); one Ctrl+Z on a handle edit, a flip, or a crop; text wrap during an edit; images the plugin can't draw on a canvas; zoom; right-to-left paragraphs; touch; `disableSideResize`, which the Editor Options pane can turn on; browsers other than Edge; and macOS. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas), and bare `utils/`, `Resizer/`, `Rotator/`, and `Cropper/` paths are under `plugins/imageEdit/`.

## Sub-features

The plugin is `ImageEditPlugin` (`plugins/imageEdit/ImageEditPlugin.ts`), on in the demo, which passes it only `disableSideResize`, off unless the Editor Options pane turns it on (`controlsV2/mainPane/MainPane.tsx`). Its defaults: a #DB626C frame, a 10 x 10 px minimum, `preserveRatio` on, and rotation on (`DefaultOptions` in `ImageEditPlugin.ts`).

-   **Handles**: clicking an image selects it and starts an edit. The plugin wraps the image in a span with a shadow root, which shows a copy of the image in a frame with eight resize handles, four of them on the sides, and a round rotate handle above it (`utils/createImageWrapper.ts`, `Resizer/createImageResizer.ts`, `Rotator/createImageRotator.ts`).
    -   A corner handle resizes the image and keeps its shape, since `preserveRatio` is on; with it off, Shift keeps the shape. A side handle changes only its own dimension (`Resizer/resizerContext.ts`).
    -   The rotate handle turns the image by the drag's angle. With `minRotateDeg` set, the angle snaps to that step unless Alt is down (`Rotator/rotatorContext.ts`); the demo doesn't set it.
-   **Crop Image** (Image tab) and Crop image (the image menu): show four corner crop handles and darken what's cut (`Cropper/createImageCropper.ts`, `Cropper/cropperContext.ts`). From the keyboard (#3481), Tab focuses the top-left corner, the bottom-right corner, then the whole image; arrow keys crop one pixel at a corner or move the crop area on the whole image; Enter applies, and Escape cancels (`Cropper/ImageCropKeyboardHelper.ts`).
-   **Rotate Image** (Left and Right: 270 and 90 degrees) and **Flip Image** (horizontal and vertical) on the Image tab call the plugin's `rotateImage` and `flipImage`, which apply at once (`controlsV2/demoButtons/createImageEditButtons.ts`). Rotate image and Flip image on the image menu call the same functions, but the menu's Left turns −90 degrees, the same turn written as a different `angleRad`, and its flip items are Flip Horizontally and Flip Vertically.
-   **Size** on the image menu: Best fit clears the size and sets `max-width: 100%`; Small, Medium, and Original make the image 25%, 50%, and 100% of its natural size (`react/contextMenu/menus/createImageEditMenuProvider.tsx`). The menu shows Crop image, Rotate image, and Flip image only for an image the plugin can draw on a canvas (`utils/canRegenerateImage.ts`).
-   Ending an edit: a click elsewhere in the editor, a click outside it, such as on the ribbon, or a key. Escape discards the edit, Delete and Backspace delete the image, and any other key applies it (`ImageEditPlugin.ts`). Releasing a handle doesn't end it, so several drags make one edit.
-   Writing the result: for a resize alone, `applyChange` keeps the image's source and drops its edit info. A rotation, flip, or crop draws a new PNG on a canvas and keeps the original source in the image's edit info (`data-editing-info`), so the next edit starts from the original (`utils/applyChange.ts`, `utils/generateDataURL.ts`). A new source fires `editImage`, which lets a host swap in its own URL. An image whose pixels the canvas can't read, such as a cross-origin one, can't be redrawn; the `resolveImageSource` option lets a host give the plugin a readable copy (#3301).
-   During an edit, the wrapping span keeps the image's float, and a Top and bottom image's span is `flow-root`, so the text stays where it was and the paragraph isn't split (`utils/createImageWrapper.ts`, #3504).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Paste or insert an image (see [images](images.md#how-to-get-to-it-user-pov)).
3. Click the image. A red frame appears, with round handles at its corners and sides and a round rotate handle at the top. For an image at the top of the editor, the rotate handle sits inside the image.
4. Drag a corner to resize the image and keep its shape, a side to stretch it, or the rotate handle to turn it. Click elsewhere to finish.
5. Or, with the image selected, click the **Image** tab. **Crop Image** shows crop corners: drag them, or press Tab and the arrow keys, then click elsewhere or press Enter. **Rotate Image** has Left and Right, and **Flip Image** has horizontal and vertical.
6. Or right-click the image, or select it and press Shift+F10 (Windows and Linux), for Size, Crop image, Rotate image, and Flip image.
7. Ctrl+Z undoes the edit. The next Ctrl+Z only takes away a span the plugin left around the image (see Gotchas).

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives image editing with scenarios, as for [tables](tables.md#driving-it-with-rooster), and each pastes the images area's `_image.html` first. A `drag` step drags a handle: the handles are in the shadow root on the span that wraps the image, and the CSS selectors in steps, which are Playwright's, reach into open shadow roots. `.r_resizeH[data-x='e'][data-y='s']` is the bottom-right resize handle (`data-x` is `w`, empty, or `e`, and `data-y` is `n`, empty, or `s`), `.r_rotateH` the rotate handle, `.r_cropH[data-x='w'][data-y='n']` the top-left crop handle, and `.r_imageB` the frame, whose middle is the image's middle (`plugins/imageEdit/types/ImageEditElementClass.ts`). A check reaches them with `"shadow": true`. A drag can start or end at a point on an element (`"at"`) or move `"by"` a distance, but the scenarios here were written when a drag went from the middle of one element to the middle of another, so they drag a handle to the image's middle or to another handle.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/image-edit/crop-with-handle.json --checks tools/rooster/scenarios/image-edit/_checks/crop-with-handle.json
yarn rooster screenshot --selector "p" --padding 40 --scale 2
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/image-edit/`](../../../../tools/rooster/scenarios/image-edit/)); unless one says otherwise, each ends the edit by clicking the Image tab and then gives the image a dashed border with Image Border Style, so its last change is one that one Ctrl+Z undoes exactly (see Gotchas):

-   `resize-with-corner-handle`: drags the bottom-right handle to the image's middle.
-   `resize-with-side-handle`: drags the right-side handle to the image's middle.
-   `resize-from-menu`: selects the image with Shift+ArrowRight, opens its menu with Shift+F10, and picks Size, Medium. No border: it starts no edit.
-   `rotate-with-handle`: drags the rotate handle to the right-side handle.
-   `rotate-right-from-ribbon`: Rotate Image, Right.
-   `flip-horizontal-from-ribbon`: Flip Image, horizontal.
-   `crop-with-handle`: Crop Image, then drags the top-left crop handle to the image's middle.
-   `crop-with-keyboard`: Crop Image, Tab, ten ArrowRights and five ArrowDowns, then Enter.
-   `undo-delete-then-edit-again`: clicks the image, presses Delete and Ctrl+Z, clicks the next paragraph, and clicks the image again.
-   `rotate-right-then-undo`: Rotate Image, Right, a click in the next paragraph, and Ctrl+Z. No border: it ends with Ctrl+Z, so rooster can't check one more Ctrl+Z, and `diff` notes that.

They aren't in the default `diff`, for the reason tables gives. For any change to image editing, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/image-edit
```

Useful checks for image editing (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `image` on `img` after the edit ends: the rendered `width` and `height`, `src` (`{ "startsWith": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMgAAABkCAIAAABM5Ohc" }` matches `_image.html`'s PNG header, which says 200 x 100 and RGB; the plugin's canvas writes RGBA, so a redrawn image doesn't match), and `"attributes": { "data-editing-info": null }` for an image with no edit info.
-   `dom` with an attribute selector that reads the edit info, for what an edit did: `img[data-editing-info*='"angleRad":1.5707963267948966']` is a quarter turn, `img[data-editing-info*='"flippedHorizontal":true']` a horizontal flip, and `img[data-editing-info*='"leftPercent":0.05,']` a 5% crop from the left.
-   `layout` on `span:has(> img)` during an edit: the span that hosts the frame. A check reads the frame itself, in the shadow root, only with `"shadow": true`, which came after these checks; the span's box is the frame plus the room a rotation needs.
-   `undo` and `noPageErrors`.

Fixes proven with `verify --sample <scenario> --checks <file>`, on 2026-12-17 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `ad52521` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/image-edit/_checks/), with the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/image-edit/_bordered-image-rotate-after-resize.json --checks tools/rooster/scenarios/image-edit/_checks/bordered-image-rotate-after-resize.json --base be9e310 --candidate 95f960e
```

Each scenario's checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3492 (`be9e310` → `95f960e`): `_bordered-image-rotate-after-resize.json` gives the image a solid border from the Image tab, shrinks it with the bottom-right handle, then drags the rotate handle. On the base, the frame goes back to the image's size before the edit, 200 x 100 plus the border, and the image sits in its corner: the span that hosts it is 202 x 167. With the fix, the frame stays the new size plus the border, and the span that hosts it is 102 x 117. The bug shows only during an edit, so this scenario ends mid-edit. It can't keep the undo house rule (one Ctrl+Z ends the edit first), so its checks have no undo check, and its `_` name keeps it out of `diff`.
-   #3415 (`b50d167` → `4551697`): with `_rotate-right-from-ribbon-before-3504.json` and the checks for `rotate-right-from-ribbon`, Rotate Image, Right does nothing on the base, since the demo's ribbon called an image editor that the editor didn't use; with the fix, the image turns to 100 x 200. The copy clicks "Right" without `nth`, as the July ribbon needs (see Gotchas); its `_` name keeps it out of `diff`.
-   #3414 (`4e8f7ca` → `b50d167`): in `undo-delete-then-edit-again`, Ctrl+Z after Delete brings the image back inside the span its edit wrapped it in (see Gotchas). On the base, that span has the id `ImageEditShadowRoot` and the image's width and height, so when the next edit ends, the paragraph becomes `<div id="ImageEditShadowRoot" style="width: 200px; height: 100px; display: inline-block;">` with only the image in it, and "Text after the image." ends up outside it. With the fix, the image stays in its paragraph, next to its text. Both checks' basis is `report`: #3414's PR says the id and styles kept the wrapper in the editor after the edit ended, adding divs.

The builds for #3414 and #3415 predate the DevTools hook (#3455), so their checks read the DOM only. Their scenarios kept the house rules on both builds: no page errors, and one Ctrl+Z undid the last change.

On `3dafc3a`, #3602's head, whose packages and demo are `master` at `11d5a33`, with the same harness tree, browser, and OS, all 10 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 3dafc3a`), whose basis is the map, apart from the checks listed under Needs maintainer confirmation below. One finding showed up (see Gotchas): after `rotate-right-then-undo`, the image is inside the editing span, so `_checks/rotate-right-then-undo-no-wrapper.json`, which adds a check whose basis is an assumption, fails. `diff` of `3dafc3a` against itself, with `--samples tools/rooster/scenarios/image-edit`, found no differences, and the house rules held on every sample, apart from the undo rule that `rotate-right-then-undo` can't check.

For anything rooster can't drive yet, use the demo by hand: touch, zoom (the title bar's Zoom), and an image from another site, which the canvas can't read. The Content Model pane shows an image's edit info under its dataset.

An image-editing bug's PR gives its starting content as a scenario, as tables describes (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)), in `tools/rooster/scenarios/image-edit/`. Its "Try it yourself" writes the drags out as a person makes them: for example, click the image, then drag its bottom-right corner to the image's middle.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-plugins/test/imageEdit/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `imageEdit/Resizer`. The `applyChangeTest.ts` tests cited here are Chrome-only (`itChromeOnly`), so they don't run in Edge or other browsers.

-   A side handle changes only its own dimension. `Resizer/ResizerTest.ts` 'Not shift key' and 'With shift key'. ✅ on `3dafc3a`: the right handle made the 200 x 100 image 101 x 100.
-   A corner handle keeps the image's shape when the ratio is kept, as `preserveRatio` does: `Resizer/ResizerTest.ts` 'With shift key', but only for a 100 x 200 image. An image wider than it's tall, like `_image.html`'s, takes the other branch of `Resizer.onDragging` (`Resizer/resizerContext.ts`), which no test runs, so that result needs maintainer confirmation (see below).
-   A resize alone keeps the image's source and drops its edit info: that's `applyChange`'s ResizeOnly branch (`utils/applyChange.ts`), but no test asserts it. `utils/applyChangeTest.ts` 'Write back with resize only' checks only the DOM image, which `applyChange` doesn't write, so `resize-with-corner-handle`'s check for it has an `assumption` basis. ✅ on `3dafc3a`.
-   With `minRotateDeg` set, the rotate handle turns the image by an angle snapped to that step. `Rotator/rotatorTest.ts` 'Rotate no alt key' and 'Rotate alt key', both with `minRotateDeg` 10 ('Rotate alt key' passes `altkey`, not `altKey`, so it snaps too). The demo doesn't set `minRotateDeg`, and no test turns an image without snapping, so the demo's turn needs maintainer confirmation (see below).
-   A quarter turn records `angleRad` π/2 in the edit info, keeps the original source there, and writes a turned PNG with the width and height swapped. `utils/applyChangeTest.ts` 'Write back with rotate only'. ✅ on `3dafc3a`: Rotate Image, Right made it 100 x 200.
-   Flip Image, horizontal mirrors the image, keeps its size, and records the flip in the edit info. No test asserts these: `ImageEditPluginTest.ts` 'flip' only checks that an edit-info object comes back, which it always does, and `utils/imageEditUtilsTest.ts` 'should flip horizontally' checks only the mirrored copy shown during the edit. So `flip-horizontal-from-ribbon`'s checks have an `assumption` basis. ✅ on `3dafc3a`: the edit info has `"flippedHorizontal":true`, and the image stays 200 x 100.
-   A crop handle crops from its corner, and the result is the kept part, as a new PNG. `Cropper/ImageCropKeyboardHelperTest.ts` 'reuses the drag handler for one-pixel corner cropping and key repeats' crops at the top-left corner through `Cropper.onDragging`, the handler a mouse drag uses; `utils/applyChangeTest.ts` 'Write back with crop only'. ✅ on `3dafc3a`: about 44% from the left and 39% from the top, 111 x 61.
-   From the keyboard, Tab reaches the top-left crop corner first, each arrow key crops one pixel, and Enter applies the crop once. `Cropper/ImageCropKeyboardHelperTest.ts` 'exposes top left, bottom right, and the whole image in tab order' and 'reuses the drag handler for one-pixel corner cropping and key repeats'; `Cropper/keyboardCropTest.ts` 'applies repeated cropping once with Enter and supports undo'. ✅ on `3dafc3a`: 190 x 95.
-   While a bordered image turns, its frame is the image's current size plus the border. `utils/imageEditUtilsTest.ts` 'uses the supplied dimensions rather than the original image size with borders'; `utils/updateWrapperTest.ts` 'should keep the current bordered wrapper size during repeated rotation updates' (#3492). ✅ on `3dafc3a`.
-   During an edit, a Top and bottom image's paragraph isn't split. `utils/createImageWrapperTest.ts` 'top and bottom image should not split paragraph when parsed to model' (#3504). Not checked with rooster yet.
-   One Ctrl+Z undoes each of these changes. That's the map's house rule, and `keyboardCropTest.ts` 'applies repeated cropping once with Enter and supports undo' asserts it for a keyboard crop. rooster hasn't checked it for a handle edit, a flip, or a crop: those scenarios' undo checks undo the dashed border added after the edit. `rotate-right-then-undo` checks it for Rotate Image, Right, and the image turns back, inside the span (see Gotchas).

Needs maintainer confirmation:

-   Whether one Ctrl+Z after an image edit should also take the image out of the span the plugin wraps it in during the edit, so that the next Ctrl+Z undoes the change before the edit (see Gotchas). `_checks/rotate-right-then-undo-no-wrapper.json` assumes it should, and fails on `3dafc3a`. The same question goes for one Ctrl+Z after Delete on an image that was clicked.
-   Results no test asserts, so their checks have an `assumption` basis, all of which held on `3dafc3a`: Size, Medium making the image half its natural size (the menu has no tests); Flip Image, horizontal mirroring the image and keeping its size; a resize alone keeping the image's source; a corner handle keeping a wide image's shape: 102 x 51 in `resize-with-corner-handle`; and the rotate handle turning the image by the drag's angle, unsnapped, in a box that fits the turned image: about 1.2 radians and about 166 x 223 in `rotate-with-handle`.
-   Results from a fix's PR, whose checks have a `report` basis, since no test asserts them: after Delete and Ctrl+Z, editing the image again keeps it in its paragraph next to its text, and no element keeps the id `ImageEditShadowRoot` (#3414's PR; it removed the two tests that pinned the wrapper's size, and no test asserted the id). Both held on `3dafc3a`.
-   Expected results in Safari, Firefox, Android, and iOS, and on touch screens.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The steps ran on Windows. Ctrl+Z is written `ControlOrMeta+z`, which presses Ctrl there and Cmd on a Mac, but macOS isn't checked. There, Playwright sends Ctrl+Home with no editing command, and Chromium doesn't open a context menu for Shift+F10 (`web_frame_widget_impl.cc`); `resize-from-menu` presses both.
-   During an edit, the image has the plugin's hidden `imageState` marker, `isEditing`, which is in the Content Model but not in the HTML (`packages/roosterjs-content-model-dom/lib/domUtils/hiddenProperties/imageState.ts`). The HTML that Ctrl+Z restores doesn't have it, and neither does an undo snapshot, so rooster's undo check compares the editor without the marker and the edit's wrapper. The scenarios here were written before it did, so they end the edit with a ribbon click and then make one more change, a dashed border, that one Ctrl+Z undoes exactly: the house rule then checks the border's undo, not the edit's. After Escape, the image keeps the marker until the next edit starts, so no scenario presses Escape after a drag.
-   One Ctrl+Z after an image edit turns the image back, but leaves it inside the span the plugin wraps it in: `<span style="display: inline-block; vertical-align: bottom; overflow: visible;">`. `formatContentModel` takes its undo snapshot before it writes the new content (`packages/roosterjs-content-model-core/lib/coreApi/formatContentModel/formatContentModel.ts`), and for an image edit the image is wrapped by then: Rotate Image and Flip Image wrap it to start their edit, and a handle edit is wrapped from the click. Nothing moves on the page, and the span goes the next time that paragraph is written from the Content Model, such as at the next edit; until then the editor's HTML has it. The next Ctrl+Z only takes the span and the image's selection away, with no change to the content, so undoing an edit takes two Ctrl+Z, and the second seems to do nothing. The same happens after a resize with a handle, and after Delete on an image that was clicked, since the click wrapped it (all seen with rooster on `3dafc3a`). Needs maintainer confirmation.
-   Releasing a handle doesn't end the edit: the handle's mousedown stops its event, so the editor never sees the drag's mouse up (`packages/roosterjs-content-model-plugins/lib/pluginUtils/DragAndDrop/DragAndDropHelper.ts`). A drag step doesn't change the editor's HTML, and the step that ends the edit does.
-   A drag goes from one element's middle to another's. The crop handle's middle sits 11 px inside its corner, so dragging it to the image's middle crops 44.5% and 39%, not 50%. The rotate handle's place sets the angle, and the demo doesn't snap it, so `rotate-with-handle` checks a range.
-   For an image at the top of the editor, the rotate handle sits inside the image's top edge (`Rotator/updateRotateHandle.ts`).
-   A rotation, flip, or crop writes a PNG drawn on a canvas at the device's pixel ratio, so its `naturalWidth` and `naturalHeight` depend on the screen. Check the rendered `width` and `height`.
-   A `text` target is Playwright's `getByText`: it matches every element whose text contains the words, ignoring case, hidden ones included. So "Right" also matches hidden text on the Image tab since #3504 added Text wrap: Square right, and steps pick the Rotate Image menu's Right with `"nth": 1`. On builds from before #3504, only the menu's matches, so `_rotate-right-from-ribbon-before-3504.json` clicks it without `nth`. On the image menu, "Size" matches four elements; the menu's is `"nth": 3`.
-   In Safari, Crop Image doesn't call `focus()`, since Safari keeps the selection when the button is clicked (`ImageEditPlugin.ts` `cropImage`).
-   On touch screens, the handles take touch events (`DragAndDropHelper.ts`, #3435); rooster drives a mouse.
-   The scenarios here open the image menu with Shift+F10 on an image selected from the keyboard, and Shift+F10 opens no menu on a Mac. A `rightClick` step on the image opens the same menu (checked on `265593d`), but no scenario here uses one yet.
