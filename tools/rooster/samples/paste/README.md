# Paste samples

Clipboard snapshots for `yarn rooster diff`, which pastes each one into two RoosterJS builds and reports every difference. A sample doesn't say what the result should be.

Each `<id>.json` is one clipboard in the shape the demo saves from **API Playground** → **Paste** → **Export Clipboard Data**: a `ClipboardData` object (`packages/roosterjs-content-model-types/lib/parameter/ClipboardData.ts`) passed through `JSON.stringify`. An image file becomes `{}` there, so the image itself survives only as `imageDataUri`. **Import Clipboard Data** in the same pane reads these files back.

[`index.json`](index.json) lists every sample: its `id`, the source `app`, a one-line `description`, the `pasteSource` RoosterJS detects for it (`KnownPasteSourceType` in `packages/roosterjs-content-model-plugins/lib/paste/pasteSourceValidations/getDocumentSource.ts`), where it came `from`, and any `notes`.

## Where they came from

-   28 are the distinct clipboard inputs of the paste e2e tests in `packages/roosterjs-content-model-plugins/test/paste/e2e/` at master `cc69e7f`. `from` names the test file and tests. Most are captures from the app; the ones described as hand-written are short HTML written by the test.
-   18 are synthetic, for kinds the tests don't cover: plain text only, a web page snippet, a web page table, an image-only clipboard, five for Word line heights in percent, Word lists with their indent written inline, and style sheets where a more specific rule comes before a later `p` rule, three PowerPoint tables with a list in a cell and a PowerPoint list outside a table as their control, a Word list with bold numbered headings and a bold item, and four lists whose items carry their own italic and underline, on and off: two from Word (one in an italic paragraph style, with Word's italic numbered Heading 4) and two from web pages, where an item turns italic off inside an italic block or an italic item and has one italic word again. Their content is made up.

The harvested inputs were changed to match a fresh export:

-   `snapshotBeforePaste`, from the old export format, is gone.
-   `html` and `htmlFirstLevelChildTags` are gone. `paste()` derives them from `rawHtml` each time.
-   `modelBeforePaste` is gone. It's the exporting editor's content, not clipboard data, and `paste()` pastes into it instead of into the current editor.
-   Missing `files` became `[]`, and missing `pasteNativeEvent` became `false`, which `paste()` treats the same as missing.

## Add a sample

1. Run `yarn start`, open <http://localhost:3000/#api/paste>, click in the editor, and paste the content with Ctrl+V.
2. If the content isn't public, open **Advanced actions** in the Paste pane and tick **Should mask the text content in clipboard**. It replaces the text with ■ but leaves attributes, links, and images alone.
3. Click **Export Clipboard Data** and save the file here as `<id>.json`.
4. Delete `modelBeforePaste` from the file. The mask doesn't cover it, and it holds whatever was in the editor before the paste.
5. Add the sample to `index.json`.
