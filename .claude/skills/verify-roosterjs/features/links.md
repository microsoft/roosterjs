# Links

A user links text from the ribbon: Insert link opens a dialog with the web address and the text to show. With text selected, that text becomes the link; with the caret inside a word, the word does; with just a caret anywhere else, the address goes in as the link. The same dialog edits a link when the caret is in one, and Remove link takes a link off and keeps its text. An image can be a link too. In the editor, hovering a link shows a tooltip, Ctrl+click (Cmd+click on a Mac) opens it in a new tab, and a plain click just puts the caret in it. Each change from the ribbon goes through the Content Model, and one Ctrl+Z undoes it. Links made as you type are [auto-format](auto-format.md)'s, and links in dark mode are [dark-mode](dark-mode.md)'s.

Status: 🟢 completed. 14 scenarios pass with rooster on `265593d` (2026-12-18), and checks on them caught four past bugs on the commits before their fixes: #3475, #3297, #3276, and #3027 (see [Driving it with rooster](#driving-it-with-rooster)). One finding needs maintainer confirmation: after you type in a link, it goes to the new address, but its tooltip still shows the old one (see [Gotchas](#gotchas)). So do five results that pass on master but that no test asserts as such, such as Remove link with just the caret in a link, listed under Needs maintainer confirmation at the end of [Driving it with rooster](#driving-it-with-rooster). Still unchecked: Ctrl+click and the hover tooltip, which rooster can drive and read now, but no scenario here does yet, and Cmd+click, which needs a Mac (the manual route is under [Driving it with rooster](#driving-it-with-rooster)); Cancel and Escape in the dialog; the Main tab's link buttons; links in tables and lists, links across paragraphs, and a selection that's only partly a link; Remove link on several links at once; addresses other than `https://`, `www.`, and `javascript:`, such as `mailto:` and `ftp.`; script addresses hidden in other ways, such as with a leading control character; the Hyperlink plugin turned off or with another Label title; browsers other than Edge; and macOS. Expected results come from existing tests; anything else is marked "needs maintainer confirmation". Paths use the code roots from the [map index](README.md#areas).

## Sub-features

The ribbon's **Insert** tab starts with the two link buttons, Insert link and Remove link (`controlsV2/tabs/ribbonButtons.ts`). The **Main** tab, where the demo opens, has them too, among all the other buttons. Both come from roosterjs-react, so a host that uses its ribbon gets the same dialog.

-   **Insert link** (`react/ribbon/buttons/insertLinkButton.ts`) first calls `adjustLinkSelection` (`api/link/adjustLinkSelection.ts`). With the caret or the selection in a link, that selects the whole link; with the caret inside a word, it selects the word. Then the **Insert link** dialog opens (`react/inputDialog/`):
    -   **Web address (URL)** has the focus and starts with the link's address, or empty. **Display as** starts with the selected text.
    -   While the two boxes match, typing in Web address changes Display as too. So with nothing selected, Display as follows the address.
    -   **OK**, or Enter in either box, calls `insertLink` with the address, the address again as the link's own `title`, and Display as. It does that only when the address isn't empty and the address or Display as changed. **Cancel**, or Escape, closes the dialog with no change.
-   `insertLink` (`api/link/insertLink.ts`) turns down an address whose protocol runs script, such as `javascript:`, even with a tab, a line break, or a leading control character hidden in it (`isUnsafeUrl` in `dom/domUtils/isUnsafeUrl.ts`). Before #3276, it turned down any address with `script:` in it. #3276 let one through when a `/` came before the `script:`, and #3475 replaced that check with `isUnsafeUrl`. A `www.` address gets `http://` in front (`matchLink` in `packages/roosterjs-content-model-api/lib/modelApi/link/matchLink.ts`). Any other address without a scheme gets `mailto:` if it starts like an email address, `ftp://` if it starts with `ftp.`, and `http://` otherwise. Then:
    -   With text selected and Display as unchanged, the selected text becomes the link. Spaces at the end of the selection stay in the link without an underline.
    -   With a new Display as, its text replaces the selection, as the link.
    -   With just a caret, Display as, or else the address, goes in at the caret as the link.
    -   With just an image selected, the image becomes the link, with no underline (#3027).
-   **Remove link** (`react/ribbon/buttons/removeLinkButton.ts`, `api/link/removeLink.ts`) widens the selection to every link it touches and takes those links off, keeping their text. It's disabled unless the selection includes a link (`canUnlink`, set in `dom/modelApi/editing/retrieveModelFormatState.ts`).

**HyperlinkPlugin** (`plugins/hyperlink/HyperlinkPlugin.ts`) handles links in the editor. The demo turns it on under Editor Options, Plugins, **Hyperlink Plugin**, with its tooltip in the **Label title** box below it: "Ctrl+Click to follow the link:" and the address, where `$url$` stands for the address (`controlsV2/sidePane/editorOptions/Plugins.tsx`, `linkTitle` in `controlsV2/sidePane/editorOptions/EditorOptionsPlugin.ts`).

-   **Hover**: moving the mouse over a link sets the editor's own `title` to the tooltip. Moving off the link, or any change to the content, clears it. A browser shows the `title` of the nearest element that has one, so a link with its own `title` shows that instead (see Gotchas).
-   **Ctrl+click**, or **Cmd+click** on a Mac (`metaKey` when `isMac`): a left click with the key down opens the link's `href` in a new tab, with `window.open(href, '_blank')` or the target the host passes, and calls `preventDefault()` on the mouseup. A host can take the click first with `onLinkClick`. A plain click just puts the caret in the link, since a browser doesn't follow links in editable content.
-   **Typing in a link**: when a link's text is an address that leads to its `href`, such as a link made from `www.example.com`, typing in the link gives it the address its new text makes, as each key comes up. The plugin sets `href` on the element itself, not through the Content Model.

Elsewhere:

-   A web address, a `tel:` number, or a `mailto:` address typed with a space or Enter becomes a link through [auto-format](auto-format.md) (`plugins/autoFormat/`), which also covers Enter with its Link option off (#3617). Its Unlink option, off in the demo, makes Backspace right after a link remove the link.
-   Formatting part of a link is [text-style](text-style.md)'s: bold, italic, underline, and strikethrough go inside the `<a>`, so it stays one link (#3297). Superscript and subscript go outside it (see Gotchas). Text color on a link sets the link's own color ([font-and-color](font-and-color.md)), and Clear format on a link keeps the link and removes that color ([clear-format](clear-format.md)).
-   Pasted links go through the [paste](paste.md) area. A pasted `href` whose protocol runs script is dropped (`dom/formatHandlers/segment/linkFormatHandler.ts`, `plugins/paste/parsers/linkParser.ts`, #3475). Markdown's `[text](url)` links are [markdown-convert](markdown-convert.md)'s.
-   In dark mode, a link without its own color keeps the browser's blue ([dark-mode](dark-mode.md#gotchas), #3629 item 7).
-   The side pane's **Format State** shows "In Link" when the selection includes a link (`controlsV2/sidePane/formatState/FormatStatePane.tsx`), and **Content Model** shows each link's format (`controlsV2/sidePane/contentModel/components/format/LinkFormatView.tsx`).
-   Links that can't be deleted, from the demo's Undeleteable Text preset, belong to the hidden-properties area (`plugins/hiddenProperty/`).
-   No keyboard shortcut inserts or removes a link (`plugins/shortcut/`), and none of the demo's right-click menus has link items (`react/contextMenu/`).

## How to get to it (user POV)

1. Open <https://microsoft.github.io/roosterjs/index.html>, or <http://localhost:3000> after `yarn start`.
2. Click in the editor and type some text. To link part of it, select it with the mouse or Shift+Arrow keys, or put the caret inside a word.
3. Click the **Insert** tab, then **Insert link**, its first button, a chain link. The Main tab has the same button.
4. In the **Insert link** dialog, type the address in **Web address (URL)**. **Display as** shows the selected text; change it to show other text. Click **OK**, or press Enter.
5. To edit a link, click it, which doesn't open it, then click **Insert link** again: the dialog shows the link's address and text.
6. To take a link off, click in it or select part of it, and click **Remove link**, the second button, a chain link with an x. It's grayed out until the selection includes a link.
7. Hover a link to see its tooltip, and Ctrl+click it (Cmd+click on a Mac) to open it in a new tab.
8. Ctrl+Z undoes each change.
9. To turn the Hyperlink plugin off or change its tooltip, click **Show side pane**, then **Editor Options**, open **Plugins**, and use **Hyperlink Plugin** and its **Label title** box. Each click, and leaving the box, recreates the editor.

## Driving it with rooster

`yarn rooster` ([`tools/rooster`](../../../../tools/rooster/README.md); start at [`SKILL.md`](../SKILL.md)) drives links with scenarios, as for [tables](tables.md#driving-it-with-rooster): JSON files of steps a user takes, played with `play`. Every scenario opens Insert link from the Insert tab and fills in the dialog from the keyboard: the dialog puts the focus in Web address (URL), Tab moves to Display as, and Ctrl+A selects a box's text. A step clicks OK by its text, or presses Enter. A scenario's paste leaves its clipboard on the browser's clipboard, so Ctrl+V in Web address pastes it there: that's how `unsafe-address-with-a-tab` gets a tab into the address.

Explore one build:

```
yarn rooster doctor
yarn rooster up --sha <sha>        # keeps running; start it in the background and wait for "ready"
yarn rooster play tools/rooster/scenarios/links/edit-link-address.json --checks tools/rooster/scenarios/links/_checks/edit-link-address.json
yarn rooster click --selector "#RoosterJsContentDiv a"    # or --label "Remove link"
yarn rooster undo
yarn rooster down
```

Scenarios ([`tools/rooster/scenarios/links/`](../../../../tools/rooster/scenarios/links/)); each starts with an empty editor and inserts its link from the Insert tab, after selecting all the text it typed with Ctrl+A unless it says otherwise:

-   `insert-link-with-nothing-selected`: Insert link with just the caret in the empty editor; Display as follows the address.
-   `insert-link-right-after-a-word`: types "Read the docs", then Insert link with the caret right after "docs".
-   `insert-link-on-selected-text`: selects "docs" in "Read the docs" with Shift+ArrowLeft, then Insert link.
-   `insert-link-on-word-at-caret`: puts the caret inside "docs" with ArrowLeft, then Insert link, submitted with Enter.
-   `insert-link-with-new-display-text`: selects "docs" in "See docs", then Insert link with Display as changed to "the guide".
-   `edit-link-address`: links "Example", clicks the link, and gives it a new address with Insert link.
-   `remove-link-at-caret`: links "Example", clicks the link, and clicks Remove link.
-   `remove-link-from-part-of-it`: links "Example", selects "ple" with Shift+ArrowLeft, and clicks Remove link.
-   `link-on-image`: pastes the images map's `_image.html`, clicks the image, and links it.
-   `bold-part-of-link`: links "Read the docs", selects "the" with Shift+ArrowLeft, and presses Ctrl+B.
-   `link-with-script-in-its-address`: selects "script" in "See the script", links it to `https://example.com/script:.js`, and presses ArrowRight, so the link shows unselected.
-   `unsafe-link-address`: links "Click me" to `javascript:alert(1)`.
-   `unsafe-address-with-a-tab`: pastes `_address-with-a-tab.json`, a plain-text clipboard written by hand with a tab inside the `script` of `javascript:alert(1)`, presses Escape, then links the pasted text to the same address, pasted into Web address with Ctrl+V, and presses ArrowRight, so the text shows unselected. A person makes the same clipboard by typing `javas`, a Tab, and `cript:alert(1)` in Notepad and copying it.
-   `type-in-link-updates-its-address`: Insert link with `www.example.com` and just the caret, then types "s" before ".com".

The scenarios aren't in the default `diff`, which plays only `tools/rooster/samples/`, like the other areas' scenarios. For any change to links, compare them:

```
yarn rooster diff --base <merge-base> --candidate <head> --samples tools/rooster/scenarios/links
```

Useful checks for links (every kind is in the [README](../../../../tools/rooster/README.md#checks)):

-   `dom` on `a`, with `count` and `attributes`: `href`, and `title`, the link's own tooltip. Add `text` to pick a link by its text, or use a selector such as `a > img` for an image link.
-   `text`, on the editor, or with `"selector": "a"` for a link's text.
-   `image` for a linked image; `undo` and `noPageErrors`.

Fixes caught with `verify --sample <scenario> --checks <file>`, on 2026-12-18 with Microsoft Edge 159.0.4402.55 (headless) on Windows 11 and harness tree `3159475` (what `git rev-parse <commit>:tools/rooster` gives). Each scenario's checks are in [`_checks/`](../../../../tools/rooster/scenarios/links/_checks/), with the same name as the scenario and the `expectedBaseFailures` the fix names; for example:

```
yarn rooster verify --sample tools/rooster/scenarios/links/unsafe-address-with-a-tab.json --checks tools/rooster/scenarios/links/_checks/unsafe-address-with-a-tab.json --base 48048d8 --candidate 8fda5d9
```

Each scenario's checks failed on the commit before the fix, for the reason the fix names, and passed on the fix:

-   #3475 (`48048d8` → `8fda5d9`): in `unsafe-address-with-a-tab`, OK on the base links the pasted text to `http://javas`, a tab, and `cript:alert(1)`: the check before #3475 looked for `script:` with only line feeds (`\n`) inside it, so the tab got through, and `http://` went in front. The fix makes no link. That check's basis is `report`: it's what #3475's own description asks for (see Needs maintainer confirmation). Its clipboard was written by hand, so #3475's description, which names the same kind of hidden tab, is the other evidence.
-   #3297 (`c930b60` → `28f5018`): in `bold-part-of-link`, Ctrl+B on "the" splits the base's link into three `<a>` elements, "Read ", "the" inside a `<b>`, and " docs", as #3292 reported. The fix keeps one `<a>`, with the `<b>` inside it. Its checks' basis is `report`, as in text-style's `bold-part-of-link`, which proves the same fix through an auto link and the ribbon's Bold.
-   #3276 (`8e876ca` → `6699195`): in `link-with-script-in-its-address`, OK makes no link on the base, which turned down any address with `script:` in it. The fix links "script" to `https://example.com/script:.js`.
-   #3027 (`d7760c1` → `2b7075d`): in `link-on-image`, OK on the base replaces the image with the link, whose text is the address typed into Web address. The fix keeps the image and puts the link around it.

All of these checks read the DOM only. Six of the eight builds, the ones for #3297, #3276, and #3027, predate the DevTools hook (#3455). Every scenario also kept the house rules on both builds: no page errors, and one Ctrl+Z undid its last change.

On `265593d`, `master`, with the same harness tree, browser, and OS, all 14 scenarios passed their checks in `_checks/` (`run --sample <scenario> --checks _checks/<scenario>.json --sha 265593d`), whose basis is the map, apart from the `report` and `assumption` checks listed under Needs maintainer confirmation below. `_checks/type-in-link-updates-its-address-and-tooltip.json` is that scenario's checks plus one assumption, and fails on master on purpose (see Gotchas). `diff` of `265593d` against itself, with `--samples tools/rooster/scenarios/links`, found no differences, and the house rules held on every scenario.

No scenario here drives two parts of this area yet, so check them by hand on the demo:

-   **Ctrl+click.** A click can hold Ctrl now (`"with": "ControlOrMeta"`), and an `opened` check reads the address the editor opens, but no scenario here does yet. What the scenarios check instead: the link's `href`, which is what Ctrl+click opens, and that a plain click puts the caret in the link without leaving the page (`edit-link-address` and `remove-link-at-caret` click the link, then act on it). By hand: insert a link, Ctrl+click it (Cmd+click on a Mac), and a new tab opens at its address; a plain click opens nothing.
-   **The hover tooltip.** A `hover` step can point at a link, and a check with `"page": true` reads the editor's own `title`, where HyperlinkPlugin puts its tooltip, but no scenario here does yet. What the scenarios check instead: the link's own `title`, which a browser shows first. By hand: hover a link from Insert link, and the tooltip is its address as typed; hover a link that auto-format made from `www.bing.com` and a space, and it's "Ctrl+Click to follow the link:http://www.bing.com".

A link bug's PR gives its starting content as a scenario, as tables describes (see [The PR for a bug](../SKILL.md#the-pr-for-a-bug)): it adds the scenario to `tools/rooster/scenarios/links/`, with its checks in `_checks/`, lists it under Scenarios above, and links it by a permalink at the PR's head. Its "Try it yourself" writes the steps out for a person: for example, type "Read the docs", press Ctrl+A, click Insert, then Insert link, type `https://www.example.com/docs`, and click OK. `yarn rooster play <scenario>` replays the same steps.

What the RoosterJS team expects, as asserted by existing tests. Test files are in `packages/roosterjs-content-model-api/test/` unless noted; run one with `yarn test:fast --testPathPattern=<part of its path>`, such as `publicApi/link`. None of the tests cited here are Chrome-only.

-   With just a caret, Insert link puts the address in at the caret as a link whose text is the address. `publicApi/link/insertLinkTest.ts` 'Valid url'. ✅ on `265593d`, in the empty editor (`insert-link-with-nothing-selected`), and right after a word, which Insert link doesn't take, so the address goes in against it: `modelApi/selection/adjustWordSelectionTest.ts` 'Adjust Single Word - After', under both 'No format -' and 'Formatted -' (`insert-link-right-after-a-word`).
-   With text selected and Display as unchanged, the selected text becomes the link and keeps its text. `insertLinkTest.ts` 'Valid url on existing text, no display text'. ✅ on `265593d`.
-   With the caret inside a word, Insert link selects the word and starts Display as from it. `publicApi/link/adjustLinkSelectionTest.ts` 'Doc without link, expand for word'. ✅ on `265593d`, submitted with Enter.
-   A new Display as replaces the selected text with the link. `insertLinkTest.ts` 'Valid url on existing text, with display text and target'. ✅ on `265593d`.
-   With the caret in a link, Insert link selects the whole link and starts the dialog from its text and address. `adjustLinkSelectionTest.ts` 'Doc with link, expand both sides from a selection marker'. Not read with rooster, since the dialog is outside the editor; what OK does next needs maintainer confirmation (see below).
-   Remove link on part of a link removes the whole link and keeps its text. `publicApi/link/removeLinkTest.ts` 'Expand selection with multiple links', and for a whole link, 'One link is selected'. ✅ on `265593d` (`remove-link-from-part-of-it`). With just the caret in the link: needs maintainer confirmation (see below).
-   Insert link with just an image selected links the image, which stays an image. `insertLinkTest.ts` 'Valid url and image selection' (#3027). ✅ on `265593d`, and #3027 caught.
-   A link with a bold part renders as one `<a>`, with the `<b>` inside it. `packages/roosterjs-content-model-dom/test/endToEndTest.ts` 'Link with partial bold' (#3297). ✅ on `265593d`, in `bold-part-of-link`. That Ctrl+B on part of a link makes one needs maintainer confirmation (see below).
-   An address with `script:` after its protocol makes a link. `packages/roosterjs-content-model-dom/test/domUtils/isUnsafeUrlTest.ts` 'Safe urls that look similar to a script protocol', which asserts `https://example.com/script:.js` is safe (#3276, whose own test was `checkXssTest.ts` 'With script but it is safe'), with 'Valid url on existing text, no display text'. ✅ on `265593d`, and #3276 caught.
-   An address whose protocol runs script, such as `javascript:`, makes no link and changes nothing. `isUnsafeUrlTest.ts` 'Unsafe protocols' with `insertLinkTest.ts` 'Invalid url'. ✅ on `265593d` (`unsafe-link-address`). The same goes for one hidden with a tab, a line break, or a leading control character: 'Unsafe protocols obfuscated with characters that browsers ignore' (#3475). In Web address, a pasted tab stays and a pasted line break turns into a space, so `unsafe-address-with-a-tab` pastes an address with just a tab inside `script`. The test's only tab inside `script` comes with line breaks around it, so that check needs maintainer confirmation (see below), and #3475 caught.
-   Typing in a link whose text is an address that leads to its `href` gives the link the address its new text makes. `packages/roosterjs-content-model-plugins/test/hyperlink/HyperlinkPluginTest.ts` 'keyDown and keyUp'; a `www.` address gets `http://`: `modelApi/link/matchLinkTest.ts` 'www.eartheasy.com/grow_compost.html'. ✅ on `265593d`.
-   Hovering a link sets the editor's own `title` to the tooltip, and moving off it or a content change clears it: `HyperlinkPluginTest.ts` 'MouseOver', 'MouseOut', and 'ContentChanged'. Ctrl and a left click make the plugin open the link in a new tab, and a plain click, a middle click, or a drag don't: 'mouseUp' and 'mouseUp with target'. No test sets `isMac`, so Cmd+click on a Mac comes from the code. Not checked with rooster (see above).
-   One Ctrl+Z undoes each of these changes. That's the map's house rule; no test asserts it for links. It held in every scenario.

Needs maintainer confirmation:

-   Whether the tooltip should keep showing a link's old address after you type in it (see Gotchas). `_checks/type-in-link-updates-its-address-and-tooltip.json` adds the assumption that it doesn't, and fails on master on purpose.
-   Whether a link from Insert link should have its own tooltip, the address as typed, which hides HyperlinkPlugin's "Ctrl+Click to follow the link" tooltip (see Gotchas). `insert-link-with-nothing-selected`'s check that the link's `title` is its address is an assumption: no test covers the ribbon's button.
-   That Insert link on a link keeps its text, stays one link, and gets the new address. 'Valid url on existing text, no display text' starts from text with no link, and no test starts from a link, so all three of `edit-link-address`'s checks on the link are assumptions.
-   That Remove link with just the caret in a link removes the whole link and keeps its text. removeLink's tests start from selected text, so both of `remove-link-at-caret`'s checks are assumptions.
-   That Ctrl+B on part of a link keeps it one link, with the bold inside it. #3292, the bug report #3297 fixed, expects it, and #3297's test asserts how such a link renders, but no test presses Ctrl+B on part of a link, so `bold-part-of-link`'s checks have a `report` basis, as text-style's do.
-   That a `javascript:` address with just a tab inside `script` makes no link. #3475's own description asks for script protocols hidden with characters that browsers ignore to be turned down, and its test's only tab inside `script` comes with line breaks around it, so `unsafe-address-with-a-tab`'s `no-link` check has a `report` basis.
-   Every assumption and `report` check held on `265593d`, apart from the tooltip's assumption.
-   Expected results in Safari, Firefox, Android, and iOS, and Cmd+click on a Mac.

## Gotchas

-   The public demo tracks `master`. Record the commit when you run locally.
-   The steps ran on Windows, and macOS isn't checked. Ctrl+A, Ctrl+B, and Ctrl+V are written `ControlOrMeta+a`, `ControlOrMeta+b`, and `ControlOrMeta+v`, which press Ctrl there and Cmd on a Mac. On a Mac, Playwright sends ArrowLeft, ArrowRight, and Shift+ArrowLeft with the editing commands that move or select one character, Cmd+A with `selectAll`, and Escape with `cancelOperation`. It drops every `insert…` command, so Enter gets none, and Tab has none either: Tab still moves from Web address to Display as, and the dialog still submits on Enter's keypress, from the code. Cmd+B gets no command, so the key reaches the editor, whose shortcut makes the bold, and Cmd+V is sent with `paste`, so it should paste the browser's clipboard into Web address there too, but that isn't checked. On a Mac, HyperlinkPlugin opens a link on Cmd+click, not Ctrl+click.
-   With the caret right after a word, as it is after typing, Insert link doesn't take the word: the address goes in at the caret, right against it, as "Read the docshttps://www.example.com/" (`insert-link-right-after-a-word`). The tests assert both parts: no word is taken, and the address goes in at the caret. Type a space first, or select the word.
-   Display as follows Web address only while the two boxes match. With text selected, or on a link whose text isn't its address, typing in Web address leaves Display as alone. On a link whose text is its address, a new address changes the text too.
-   OK changes nothing when the address is empty or unsafe, or when neither box changed, and the dialog still closes. Then the undo check's last change is the step before, as in `unsafe-link-address`.
-   Insert link with the caret inside a word or a link selects it before the dialog opens, so rooster reports a `Format` content change on that click without a change to the HTML. Cancel leaves it selected.
-   Insert link, roosterjs-react's ribbon button, gives each link its own `title`, the address as typed, and a browser shows a link's own `title` on hover. So a link from Insert link shows its address, and HyperlinkPlugin's tooltip, "Ctrl+Click to follow the link:" and the address, shows only on links without a `title` of their own, such as auto-format's or a pasted link without one. The Label title setting changes only those. Needs maintainer confirmation.
-   After you type in a link whose text is an address that leads to its `href`, HyperlinkPlugin changes its `href` but not its `title`, so its tooltip still shows the old address. In `type-in-link-updates-its-address`, the link goes to `http://www.examples.com`, and hovering it shows `www.example.com` (seen with rooster on `265593d` as the link's `title`; a headless browser doesn't draw tooltips). Needs maintainer confirmation. `_checks/type-in-link-updates-its-address-and-tooltip.json` adds the assumption that the tooltip drops the old address, and fails on master on purpose.
-   Superscript or subscript on part of a link splits it into three links, with the `<sup>` or `<sub>` around the middle one (seen with rooster on `265593d`). #3297 kept them outside the `<a>` on purpose, "to avoid rendering a weird result of SUB/SUP with link", as its description says, and `endToEndTest.ts` 'Link with superscript' asserts `<sup>` around the `<a>`. So a check for one link fails after Superscript, though Bold passes.
-   HyperlinkPlugin's tests use mocks, not a real editor or browser, so they don't check what a person sees: that the typed letter lands in the link, or which tooltip shows.
-   No test covers the ribbon's Insert link and Remove link buttons: roosterjs-react has no tests for them. What the dialog does comes from their code.
-   rooster clicks a link with the mouse, so the click also hovers it, and HyperlinkPlugin sets the editor's `title`. Only a check with `"page": true` reads it, since checks otherwise search inside the editor.
-   A scenario's paste stays on the browser's clipboard, so a later Ctrl+V pastes it again, into whatever has the focus. In Web address, a pasted tab stays in the address, and a pasted line break turns into a space (seen with rooster on `265593d`). After a paste, the "(Ctrl)" paste-options button shows, and the next Control opens its options, so `unsafe-address-with-a-tab` presses Escape first.
-   Clicking an image in the demo starts the image-edit plugin's edit (see [image-edit](image-edit.md)); the click on the Insert tab ends it and keeps the image selected, so rooster reports a `Format` content change on those two clicks. The link wraps the image in an `<a>` with `text-decoration: none`.
-   The dialog's boxes have had accessible names since #3387, so a step could click Display as by its label, but in older builds it can't. The scenarios reach it with Tab, which works in every build.
-   "Insert" names the Insert tab, and on the Table tab, the Table's Insert menu too. The Main tab has that menu as well, but at rooster's 1280px window it sits under More commands, so there "Insert" matches only the tab; in a wider window, pick the tab with `"nth": 0`. dark-mode's `colors-to-dark` does that from the Table tab.
-   The scenarios here were written before rooster could hover, hold a key during a click, read the address a click opens, or read the dialog, which is outside the editor, with `"page": true`. They read the dialog's result in the editor instead.
-   A headless browser has its own clipboard, so `yarn rooster` doesn't touch yours. With `--headed`, the browser uses the system clipboard, which `link-on-image` and `unsafe-address-with-a-tab` overwrite with their pastes.
