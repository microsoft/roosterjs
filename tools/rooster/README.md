# rooster

Drives the RoosterJS demo the way a user does, on the exact commits you name, in an installed Edge or Chrome, and reports what happened with evidence.

It's built for agents checking their own work, so it answers in a way they can act on: JSON results, an exit code, and `blocked` instead of a guess when a run couldn't validly happen. People can run it too. The agent-facing guide is [`.claude/skills/verify-roosterjs/SKILL.md`](../../.claude/skills/verify-roosterjs/SKILL.md); the feature map next to it says what correct looks like.

## Usage

```
yarn rooster doctor
yarn rooster up --sha 69bbe67                  # keeps running; start it in the background
yarn rooster paste tools/rooster/samples/paste/word-online-table.json --checks my-checks.json
yarn rooster undo
yarn rooster play tools/rooster/scenarios/tables/merge-row-with-outside-borders.json
yarn rooster down

yarn rooster diff --base c785db6 --candidate 69bbe67
yarn rooster verify word-online-table-padding --base c785db6 --candidate 69bbe67
yarn rooster verify --sample my-sample.json --checks my-checks.json --base c785db6 --candidate 69bbe67
yarn rooster selftest --quick                  # after changing tools/rooster: the first drive, about 3 minutes
yarn rooster selftest
yarn rooster mapcheck --area tables            # replay one feature map on origin/master
```

`yarn rooster` with no arguments prints every command and option, and `yarn rooster checks` prints every kind of check and its fields.

-   **Sessions** explore one build step by step. `up` builds the commit's demo (or reuses the cached build), serves it on 127.0.0.1, and opens it in a fresh headless browser profile. It keeps running until `down`, Ctrl+C, or 30 idle minutes: agents start it as a background command and wait for the "ready" line, and in a terminal `--detach` starts it in the background. `paste`, `play`, `observe`, `undo`, `key`, `click`, and `screenshot` drive it; `--session <name>` picks one when several are running. `screenshot --selector <css> --scale <n>` crops to the first element in the editor that matches, at n times the pixel density; with `--page`, it looks anywhere on the page, such as for a dialog (`.ms-Dialog-main`). `--padding <px>` adds room around it (a list's markers sit outside its items). The session's `undo` presses Ctrl+Z once and says whether that put the editor back to how it was before the last change: it fails (exit 1) when it didn't, and it's blocked (exit 2) when there's nothing to compare, such as right after another `undo`. An `undo` check in `paste --checks`, `play --checks`, or `observe --checks` presses Ctrl+Z, so the session presses redo afterward and says whether the last change came back.
-   **`play`** reloads the demo and plays a sample: it pastes a clipboard, like `paste`, or takes a [scenario](#scenarios)'s steps, and says what each step did. Each mapped area but paste is driven this way, from its folder in [`scenarios/`](scenarios/).
-   **`key` and `click`** act like a user, then save what the editor shows, like `observe`. `key Control t` presses each key in order (Playwright key names; `Control,t` works as one argument too), and `click --text "(Ctrl)"`, `--title "Paste text (T)"`, `--label "Insert table"` (an element's exact label, such as its `aria-label`: the ribbon gives its buttons no title, and many show only an icon), `--selector <css>`, or `--cell <row>,<cell>` (a table cell in the editor, see [Scenarios](#scenarios)) clicks one element on the page (`--nth` picks among several, see [Scenarios](#scenarios); `--table` picks a table for `--cell`). A disabled element is blocked, since a user can't click it, and so is one that something else covers, such as a dialog's overlay: the message says what covers it. `key` warns about a key that acts differently on a Mac (see [Scenarios](#scenarios)). That's how to reach the paste types other than `normal`: after a Ctrl+V, Control then P, T, M, or I picks the "(Ctrl)" paste option (Paste as is, Paste text, merge format, or Paste as image). Each reply says whether the editor pasted again, and with which paste type, and what happened to the "(Ctrl)" paste options (`step.pasteOptions` in `observation.json`: `none`, `button`, or `options`, before and after). While the button shows, Control opens its options, even in a shortcut such as Ctrl+I, which still reaches the editor; while they're open, the next P, T, M, or I, or Enter, pastes again. `key Escape` closes them.
-   **`run` and `verify`** check a kept case on one build, or on a base and a candidate. With `--sample <file> --checks <file>` instead of a case, they check any sample without keeping a case, for a one-off "does this fix work" answer. A plain list of checks lets `verify` count any failing check on the base; `{ "checks": [...], "expectedBaseFailures": ["<id>"] }` names the ones that must fail, like a case, and `"expectedBaseFailures": []` makes a control that must pass on both builds. Each check can say where its expectation comes from with `basis`; when every check the candidate fails is an `assumption`, `verify` says needs judgment instead of not fixed.
-   **`mapcheck`** replays every feature map on one build and says where the map and the editor disagree (see [Map check](#map-check)). CI runs it every night.
-   **`diff`** plays every sample in two builds and reports every difference.
-   **`selftest`** runs the documented first drive through the command line, then re-proves every kept case, the wrong-build check, a zero-difference diff, and a diff against a build planted with one more undo step. The first drive starts with `build`, then runs every other step behind a firewall that blocks every host but this machine, the way Copilot's cloud agent runs after its setup steps (see [What the page loads from the internet](#what-the-page-loads-from-the-internet)). It also checks what its steps save and say, for what agents ran into in real use, such as the "(Ctrl)" paste options after a key and `verify` with one build on both sides. `selftest --quick` runs just the first drive, on the commit where the branch left `origin/master`.
-   **`build`** and **`builds`** warm, list, or clear the build cache. `build` also saves everything its demo page can load from the internet, and exits 2 if it can't.

Results go in `.personal/rooster/`, the repo's gitignored folder for local files and screenshots (see `.github/copilot-instructions.md`): session commands in `sessions/<name>/<NNN>-<command>/`, and the other commands in a new timestamped folder, or `--out` (a new or empty folder).

You need Node 20+, Yarn 1, git, an installed Edge or Chrome, and network access: installs use the npm feed, and the first page load with an empty cache fetches React and Fluent UI from cdnjs, which rooster saves. For clips, run `node node_modules/playwright-core/cli.js install ffmpeg` once: `run` and `verify` record one, so without it they're blocked, and `yarn rooster doctor` says so. Sessions and `diff` don't record, so they work without it. `playwright-core` is an optional dependency because it needs Node 20: on older Node, such as CI's Node 18, `yarn` skips it, and `yarn rooster` stops with a message saying what to do. In a fresh checkout, `yarn install --frozen-lockfile --ignore-scripts` installs everything rooster needs; plain `yarn` also runs postinstall scripts, and if one of them fails, `yarn rooster doctor` still decides whether rooster is ready. `yarn rooster` is `node tools/rooster/rooster.js`, so in a checkout whose `package.json` doesn't have the `rooster` script, run that directly.

## Builds

Each commit is built once: a `git worktree add --detach` copy in the temp folder, installed with its own `yarn.lock` (`yarn install --frozen-lockfile --ignore-scripts`, one install at a time), and built with its own `webpack.config.js`, the config `yarn start` serves. `index.html` and `scripts/` go to `.personal/rooster/builds/<sha>/` with a `build.json` of every file's sha256. The build reports ready as soon as it's saved, and the copy is removed in the background. A cached build is rehashed before every use.

An install takes minutes, and most builds don't change what's installed, so each install is kept in `.personal/rooster/installs/<key>` and moved into the next copy with the same key: the same `yarn.lock`, the same dependency lists in every `package.json`, and the same Node major version. Moving it keeps every path inside the copy, so the bundle is byte for byte what a fresh install gives. One build uses a kept install at a time, and the 4 most recently used are kept. A patched build of a commit that's been built before skips the install: about a minute, instead of 5 or 6.

Set `ROOSTER_BUILD_CACHE` to a folder to keep builds, installs, and the files the page loads from the internet there instead (in its `builds/`, `installs/`, and `cdn/`), so every checkout that sets it shares them. A build made in one checkout is used as is in another, after the same digest check, and the lock files work across checkouts too. `doctor` says which cache is in use, and `builds --clear` clears its builds and installs.

`--patch <file>` (or `--base-patch` and `--candidate-patch`) applies a patch to the disposable copy first, to try a fix or plant a bug for a self-test. The patch is never committed, and the build is cached under the commit plus the patch's digest. Every command names a patched build by both, such as `cc69e7f + fix.patch (sha256 1a2b3c4d5e6f)`, and the build log says when the patch was applied and which files it changed. A patch with a byte order mark, or saved as UTF-16 by Windows PowerShell's `>`, is read as the same text. When a patched build's bundle is byte-identical to the same commit's build without the patch, rooster warns that the patch changes nothing the demo runs, and `verify` and `diff` warn when their two builds have the same bundle. When both of `verify`'s pages loaded the same build byte for byte, it says inconclusive, unless the checks are a control.

Lockfiles from before #3442 (2026-08-20) resolve packages from the public npm registry. For those commits, rooster points the copy's `yarn.lock` at the registry in this checkout's `.npmrc` for the install only, and restores it afterward; the lockfile's hashes still pin every package. Set `ROOSTER_NPM_REGISTRY` to use another npm registry instead. `build.json` records when this happened.

Every page load proves which build it got: every response must carry the run's nonce, and the sha256 of every file the page loaded, including `scripts/demo.js`, must match the build. Otherwise the run is `blocked`.

### What the page loads from the internet

The demo page loads React and Fluent UI from cdnjs, Fluent UI loads its fonts from Microsoft's CDN, and the title bar shows two badges. rooster saves each of those files in the cache's `cdn/` folder, and serves the saved copy to the demo's pages, even with the internet there: the first time a page asks for a file, rooster fetches it and saves it. So every run that uses the same cache loads the same bytes, and needs the internet only for a file no run with that cache has loaded yet. `build` saves everything its page can load, including every icon font and the fonts the machine doesn't have, such as Segoe UI on Linux, and exits 2, naming the files, if it couldn't save them all. A page or frame from another host, such as the tab the title bar's Wiki link opens, isn't the demo's, so rooster leaves it and everything it loads to the network: it loads where its host can be reached and doesn't where a firewall blocks it, and rooster doesn't save or count any of it. A frame with no address of its own, such as `about:blank`, counts as another host's too, and the demo's page has none. The demo's pop-out window (Open in a separate window) has no address of its own either, and Chromium stalls such a window's requests whenever its opener's requests are routed, as rooster's are ([microsoft/playwright#43496](https://github.com/microsoft/playwright/issues/43496)), so under rooster the pop-out's icons never load.

If the editor doesn't load because the page couldn't get a file that isn't saved, the run is blocked, and the message names the file. A font, icon, or badge the page couldn't get doesn't stop a run, but what it draws doesn't show: `up` warns and names the file, and so does the session's `doctor`, without calling the session unhealthy. `doctor` also counts the saved files, and only when there are none does it check that cdnjs answers. To start over, delete the `cdn/` folder `doctor` names, and run `build` again.

That's what lets Copilot's cloud agent run rooster. Its firewall blocks cdnjs and Microsoft's CDN for everything the agent starts, but not for its setup steps (`.github/workflows/copilot-setup-steps.yml`), which run `build`. To try a command the way it runs there, put it behind `lib/firewall.js`, which blocks every host but this machine, even the ones Copilot's firewall lets through, such as GitHub's. Give its full path, since rooster builds in other folders, and use a commit that's built already, since a build behind it can't install packages: `NODE_OPTIONS="--require $PWD/tools/rooster/lib/firewall.js" yarn rooster up --sha <sha>`. In PowerShell, run `$env:NODE_OPTIONS = '--require "' + ((Resolve-Path tools/rooster/lib/firewall.js).Path -replace '\\', '/') + '"'` first, and `Remove-Item Env:NODE_OPTIONS` when you're done, since it cuts every Node program in that window off. `selftest`'s first drive runs that way, and checks that the page got every file from a saved copy.

## Paste modes and the clipboard

`browser` mode (the default) clicks into the editor, writes the sample to the clipboard with the async Clipboard API, and presses Ctrl+V; only it proves the user path. `synthetic-event` dispatches a `paste` event from script. Every result records its mode.

-   Edge and Chrome keep Office markers through the clipboard: `<html>` attributes, `<meta name=ProgId>`, `<style>`, and conditional comments. A fragment comes back wrapped in `<html><head></head><body>`.
-   Each headless browser has its own clipboard, so runs don't touch yours or each other's. With `--headed`, the browser uses the system clipboard.
-   In browser mode, a paste is blocked unless the paste event is trusted and its `text/plain` matches the sample's, which catches anything else on the clipboard.

## Samples

A sample is one clipboard, or a [scenario](#scenarios) of steps a user takes:

-   `.html` or `.htm`: pasted as `text/html`. `text/plain` comes from a `.txt` file with the same name, or else from the HTML's text.
-   `.json`: what the demo's Paste pane exports (**Export Clipboard Data**), a `ClipboardData` object. `rawHtml` is pasted as `text/html`, `text` as `text/plain`, and `imageDataUri` as `image/png`. `web …` custom types go on empty, but a Ctrl+V paste event doesn't carry them.
-   `.json` with a `steps` list: a scenario.

[`samples/paste/`](samples/paste/README.md) has the paste e2e tests' clipboards, synthetic ones, and copies from a normally opened Word. Its `index.json` gives each sample's app, origin, how it was made (`provenance`: a normally opened app, a script-driven app, hand-written, or unknown), and expected paste source. `diff --samples <dir>` reads any folder recursively and skips names starting with `_` or `.`.

Every command that pastes a sample flags a Word copy that looks script-made, since a bug it shows may not reproduce for a person: `<o:PixelsPerInch>0</o:PixelsPerInch>`, or `■` in a masked export, means a Word that a script started without showing it. `<o:DoNotRelyOnCSS/>` alone, Word's "Rely on CSS for font formatting" turned off, gets a softer note, since a person can choose it. Both point to a copy from a normally opened Word, and neither changes a verdict. `paste` prints them as `Warning:` and `Note:` lines, and `run` and `verify` log them; they're in `sample.warnings` (each with a `level` of `warning` or `note`) in `observation.json` and `result.json`, in `verify.json`'s `warnings`, and in `diff`'s notes for the sample.

[`scenarios/`](scenarios/) has a folder of scenarios for each mapped area but paste, named after the area's page in the feature map, with each scenario's checks in the folder's `_checks/`, under the same name. For example, [`scenarios/tables/`](scenarios/tables/) has 12 scenarios that make a table, from the ribbon or a paste, and edit it; `_rtl-cells.html` is the clipboard that `rtl-cell-align-left` and its variant paste, and `_rtl-cell-align-left-before-3500.json` is a variant for builds whose Table tab doesn't overflow. `diff` skips every name that starts with `_`. Scenarios aren't under `samples/`, so the default `diff` doesn't play them: a scenario clicks its build's ribbon, and older builds lack some controls (Distribute columns and Total Row came in #3510 and #3509), which would block a `diff` against them. Play one area's with `diff --samples tools/rooster/scenarios/<area>`, or every area's with `diff --samples tools/rooster/scenarios`.

### Scenarios

A scenario drives what a paste can't reach, such as the Table tab: `{ "about": "<what it does>", "paste": "<clipboard sample>", "steps": [...] }`. `paste` is optional: a clipboard sample, relative to the scenario, pasted first. Then each step does one thing, like a user:

-   `{ "click": <target> }` clicks one element.
-   `{ "key": "Tab" }` or `{ "key": ["Shift+ArrowRight", "Shift+ArrowDown"] }` presses keys in order (Playwright key names).
-   `{ "type": "A1" }` types text, one key at a time. A character a keyboard layout types, such as a Hebrew letter, é, or °, is a key press, as that layout sends it. An emoji, a symbol outside Latin-1, such as ™ or →, or Chinese, Japanese, or Korean text, goes in as text input without a key press, which the editor's undo doesn't count. An IME commits its text as a composition, which the editor's undo does count, but rooster doesn't make one yet (see the undo boundaries below).
-   `{ "drag": { "from": <target>, "to": <target> } }` drags the mouse from the middle of one element to the middle of another. Dragging from one table cell to another selects the cells between them.

A target is one of `{ "text": "Merge selected cells" }` (visible text that contains it), `{ "title": "Black" }` (an exact title, like a color in the shade picker), `{ "label": "Insert table" }` (an exact label: an `aria-label`, or the text of a `<label>` or `aria-labelledby` element; the ribbon names its buttons with `aria-label`, and many show only an icon), or `{ "selector": "#cell_3_3" }` (CSS, anywhere on the page); or `{ "cell": [1, 0] }`, a cell of the first table in the editor (`"table"` picks another): the row's index in the table and the cell's index in that row, from 0, as the DOM has them, so a merged cell counts once. When several elements match, the target is the only visible one, or for `text`, the only visible one whose whole text it is, such as "LowerAlpha" in a menu that also has "LowerAlphaParenthesis". Otherwise the step is blocked, and the message names each visible match with the `"nth"` that picks it: `"nth"` counts every match from 0, hidden ones too. No match, a disabled element, or one that something else covers is blocked as well. Any other field is an error, so a typo can't quietly skip a step.

Some keys act differently on a Mac. Playwright sends many as the Mac's own editing commands, and some get none, and the editor takes Cmd and Option there where Windows and Linux take Control. They're Home and End, PageUp and PageDown, Shift+Delete, Control with an arrow, Home, End, Backspace, Delete, or a character, Alt with an arrow, Backspace, Delete, PageUp, or PageDown, and `ControlOrMeta`, which is Cmd there, with an arrow, Home, End, Backspace, or Delete. For example, Home only scrolls, Shift+Home selects to the start of the whole document, Control+ArrowLeft moves to the start of the line, and Shift+Delete deletes instead of cutting. CI and the Copilot cloud agent run Linux, where they act as on Windows, so every command that plays a scenario, and `key`, warns about them, and on a Mac, a step that presses one is blocked instead of doing something else. For the editor's shortcuts, use `ControlOrMeta`, which is Cmd on a Mac.

`play`, `run`, `verify`, and `diff` report what each step did: whether the editor's HTML changed, the sources of the content changes the editor reported (with the DevTools hook), and any pastes. A scenario's house rules are that the paste was handled (for a scenario that pastes), no page errors, and one Ctrl+Z undoes the last change: the last change a step made to the editor's HTML, or else the paste. A step that pastes again, such as with a "(Ctrl)" paste option, counts, since the editor makes each paste its own undo step. Selecting table cells or an image gives it an `id` without an undo snapshot, so the undo check doesn't count that as a change. Clicking an image starts an image edit, which wraps the image in a span and marks it in the Content Model, also without an undo snapshot, so the undo check compares the editor without them; a wrapper still there after the Ctrl+Z counts. After a step, the undo check compares the HTML and the Content Model without its selection: Ctrl+Z puts the selection back as the editor's last undo snapshot had it, and selecting alone doesn't take a snapshot. In a session, a `click` or `key` that changes the editor becomes the last change the same way. Results name a scenario by its file (`fileSha256`) and by the clipboard it pastes (`clipboardSha256`, null when it pastes nothing), and a Word copy it pastes warns as it would on its own.

One step can make several changes that the editor undoes one at a time, so rooster splits a step where it knows the editor's undo does, and the last change is the last part:

-   Each key of a `key` step, or of a session's `key`, is a part, but in the editor a run of the same Backspace or Delete is one part, and so are characters, which split like typed text.
-   Text typed in the editor splits before a space that follows other text and on both sides of a new line: after `{ "type": "Hello world" }`, one Ctrl+Z leaves "Hello".
-   Text typed anywhere else splits into keystrokes, since a box such as Cell width applies as you type: typing 300 applies 30, then 300.

After an undo or redo key (Ctrl+Z, Ctrl+Y, or Ctrl+Shift+Z), or the session's `undo` command, rooster can't tell what one more Ctrl+Z undoes, so the next undo check is blocked, and `diff` notes that it couldn't check that house rule. While text is typed in the editor, the editor can change the content on its own and make that its own undo step: an auto-format, such as a numbered list from typing "1. ", a Markdown conversion, such as bold from `*bold*`, a new text direction, such as right to left for Hebrew, or a paste, from a "(Ctrl)" paste option's letter. rooster takes the last such change as the last change, or, when more was typed after it, the typing after it. An undo snapshot is HTML, so when that change starts partway through a step, rooster compares the HTML only. On one build, rooster can't tell an undo step the editor means from one a regression adds, so when the undo house rule holds on both builds, `diff` reports a difference if one Ctrl+Z took back a different change on each, or from the same text, left different text, and `verify` warns.

rooster doesn't follow these boundaries, so an undo check right after one can fail on a correct build:

-   Typing, or a run of the same Backspace or Delete, that carries on from one step into the next, which may have none in the editor.
-   A Backspace right after an auto-format, a Markdown conversion, or an emoji pick, which undoes it.
-   Chinese, Japanese, or Korean text, which an IME commits as a composition that the editor's undo counts, but which rooster types as plain text input.

Typing two or more characters over a selection is different: one Ctrl+Z leaves the selection deleted without the typed text, which looks like an editor bug (see [typing](../../.claude/skills/verify-roosterjs/features/typing.md#gotchas)), so the check fails there.

The ribbon follows the demo of its commit. At rooster's 1280px window, the Table tab overflows since #3500 added Cell height and Cell width, so Align table cell and Align table sit under **More commands**; a scenario for an older commit may need its own steps.

## What a paste records

`paste` reloads the demo first, so every paste starts from an empty editor with a fresh undo stack. It waits until the editor reports a finished paste (`contentChanged` from `Paste`) and stops changing, and until its images load. Then it saves:

-   `observation.json`: the build, browser, mode, sample (with `fileSha256`, the file's digest as `sha256sum` gives it, and `clipboardSha256`, what went on the clipboard), paste event, the editor's `beforePaste` processors and parsers, the paste source inferred from them, page errors, and check results.
-   `content-model.json`, `content-model-live.json`, `editor.html`, `text.txt`, `styles.json` (computed styles of every element in the editor, by tag path, plus each list item's `::marker`), `screenshot.png`, and `received-clipboard.html` (the HTML the paste event delivered).
-   The two Content Models can differ. `content-model.json` is the page re-parsed into a Content Model (`getContentModelCopy('disconnected')`, which skips the editor's cache); `model` checks and `diff` read it. `content-model-live.json` is the editor's own cached model, which its next command, such as Ctrl+I, starts from, so it can hold a format the page doesn't show. `contentModels` in `observation.json` and `result.json` says which is which. There's no `content-model-live.json` when the editor has no cached model, and then its next command re-parses the page too, or when rooster can't read the cache, and then `contentModels` says why.

The paste source is inferred from the processors and parsers each source installs (`lib/pasteSource.js`), because `PastePlugin` doesn't report it. `paste` also applies rooster's copy of RoosterJS's detection rules (`getDocumentSource` and its validators, as of `cc69e7f`) twice: to what the editor got (its `beforePaste` inputs; needs the DevTools hook) and to the clipboard as the paste event delivered it (needs nothing). When they disagree, it says what was lost on the way: in the demo, the DOMPurify step drops Word's `xmlns:w`, Excel's `xmlns:x`, and `<google-sheets-html-origin>`. The rules also tell Excel desktop from Excel Online, which the processors can't. If the sample is in a library `index.json` and took another path, `paste` says so, and whether that's expected on the demo.

Builds older than the DevTools hook (#3455) still paste and record HTML, text, styles, screenshots, and Undo. The Content Model and the paste path are reported as unavailable, and only checks that need them are blocked.

## Checks

`--checks <file>` takes a JSON list, or an object: `{ "about": "<what these checks are for>", "checks": [...], "expectedBaseFailures": ["<id>"], "failsOnPurpose": { "<id>": "<page section or issue>" } }`. `about` is recorded with the results, `expectedBaseFailures` only matters to `verify` (an empty list makes a control), `failsOnPurpose` only matters to `mapcheck` (see [Map check](#map-check)), and any other field is an error, so a misspelled one can't quietly change a verdict. A case uses the same list. Paste once without checks and read `editor.html` before writing selectors: the editor often writes the sample's text with different elements.

Every check can say where its expectation comes from, with `"basis"`: `report` (the bug report asks for it), `map` (the feature map expects it; `undo` and `noPageErrors` checks are `map` unless they say otherwise), or `assumption` (nobody asked for it yet). An assumption can guard a fix but not reject one on its own: when every check the candidate fails is an assumption, `verify` says needs judgment.

| Kind           | What it checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Example                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `css`          | Computed styles of the first element matching `selector` (and `text`), of a pseudo-element with `pseudo`, or with `"effective": true`, of the text inside it (`piece` reads one part of that text). Without `selector`, it's `*` with `text` or `textContains` (the outermost element with that text), or else the editor itself; `pseudo` needs a `selector`                                                                                                                                                                                                                                        | `{ "kind": "css", "selector": "li", "text": "One", "pseudo": "::marker", "expect": { "color": "rgb(0, 0, 0)" } }` |
| `text`         | The editor's (or an element's) text, whitespace collapsed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `{ "kind": "text", "expect": { "contains": ["Owner", "Plain cell"] } }`                                           |
| `dom`          | How many elements match, and the first one's tag and attributes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `{ "kind": "dom", "selector": "h1", "expect": { "count": 1 } }`                                                   |
| `list`         | Every `li` in order: `level`, `listType` (`OL` or `UL`), `text`, `markerText` (its bullet or number as it shows, such as `1.` or `•`), `marginLeft`, and `textOnMarkerLine`; with `markersMatchText`, every bullet or number must look like its own item's text (it compares each marker with the element holding its item's first text, so an item whose text sits right in its `li` can't fail it, and the result names those items); with `markersInside`, every marker's ink must stay inside its ancestor, such as `td`; with `textOnMarkerLine`, every item's text starts on its marker's line | `{ "kind": "list", "expect": { "markersInside": "td" } }`                                                         |
| `table`        | A table's rows, columns, and cell text                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | `{ "kind": "table", "expect": { "rows": 1, "columns": 2 } }`                                                      |
| `layout`       | Where an element sits in the editor's content box, or with `within`, inside its nearest matching ancestor: its left, right, and top gaps, its size, and whether it's centered (within `tolerance`, 1px by default)                                                                                                                                                                                                                                                                                                                                                                                   | `{ "kind": "layout", "selector": "p", "expect": { "height": { "min": 1 } } }`                                     |
| `model`        | The Content Model: nodes like `where`, or the value at `path`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | `{ "kind": "model", "where": { "blockType": "Table" }, "expect": { "count": 1 } }`                                |
| `image`        | An image's count, attributes, load state, and rendered and natural size                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `{ "kind": "image", "expect": { "loaded": true, "width": "200px" } }`                                             |
| `undo`         | One Ctrl+Z puts the editor back to how it was before the last change (the paste, or a later action that changed the editor), or with `"expect": { "empty": true }`, leaves no text                                                                                                                                                                                                                                                                                                                                                                                                                   | `{ "kind": "undo", "expect": { "empty": true } }`                                                                 |
| `noPageErrors` | No uncaught page errors since the page loaded (add `"consoleErrors": true` for console errors)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `{ "kind": "noPageErrors" }`                                                                                      |
| `pasteSource`  | The paste path the editor took, or with `"from": "editor"` or `"clipboard"`, what RoosterJS's detection rules give; `clipboard` works without the DevTools hook                                                                                                                                                                                                                                                                                                                                                                                                                                      | `{ "kind": "pasteSource", "from": "clipboard", "expect": "wordDesktop" }`                                         |

Selectors are searched inside the editor. `text` matches an element's whole text, and `textContains` part of it, with whitespace collapsed. Text is read as it shows, so a `<br>` or block boundary counts as a space: `First item<br>Wrapped line` reads "First item Wrapped line". The joined-up `textContent` form ("First itemWrapped line") still matches too, in locators, list items, and table cells. Text color and alignment are `css` checks, for example `{ "color": "rgb(0, 0, 0)", "textAlign": "center" }`. In a `model` `matches`, an object matches when every listed field matches, and `null` means the field must be absent. Undo checks run last, after the evidence is saved, and share one Ctrl+Z.

`css` reads the matched element's own style. RoosterJS writes bold, italic, and underline as `<b>`, `<i>`, and `<u>` inside a span, so a span can read `fontWeight` `400` while its text is bold. Add `"effective": true` to read what every piece of text inside the element shows, including underlines, highlights, and `<sup>`/`<sub>` from the elements around it; pieces that differ read `mixed: ...`, and `"piece": "Plain body"` reads just that part of the text. A `model` check on the segment's format works too.

Any expected number or px value can be a range, `{ "min": 1 }` or `{ "min": "13px", "max": "16px" }`, and any expected value can be a list of acceptable values, such as `"fontFamily": ["Calibri", "Aptos"]`. A failure prints the range or the list.

Every field, as `yarn rooster checks` prints it:

```text
Every check is { "kind": ..., "id": optional name used in results, "basis": where
its expectation comes from }, plus:

css           selector (default: "*" with text or textContains, else the editor itself), text |
              textContains, nth, pseudo ("::marker"; needs a selector) | effective (true),
              piece ("<part of the element's text>"; reads only that part, effective implied)
              expect: { <camelCase CSS property>: "<computed value>" }
text          selector (default: the editor), text | textContains, nth
              expect: { equals | contains: [...] | notContains: [...] }
dom           selector, text | textContains, nth
              expect: { count | min | max | tagName | attributes: { <name>: "<value>" | null } }
list          selector (default: the editor)
              expect: { items: [{ level, listType: "OL" | "UL", text, markerText, marginLeft,
                                  textOnMarkerLine }],
                        markersMatchText: ["fontSize", "fontFamily", "fontWeight", "fontStyle", "color"],
                        markersInside: "<ancestor, such as td>",
                        textOnMarkerLine: true }
table         nth
              expect: { rows | columns | cells: [["a", "b"], ...] }
layout        selector, text | textContains, nth, tolerance (px, default 1), within ("<ancestor>")
              expect: { leftGap | rightGap | topGap | width | height (px) | centered: true | false }
model         path ("blocks[0].format") | where ({ "blockType": "Table" })
              expect: { equals | matches | count | exists }
image         selector (default "img"), nth
              expect: { count | loaded | src | alt | width | height | naturalWidth | naturalHeight |
                        attributes }
undo          expect: { empty: true } (optional; default: back to how it was before the last change,
              the paste or a later action that changed the editor)
noPageErrors  consoleErrors: true (optional)
pasteSource   from: "path" (default) | "editor" | "clipboard"
              expect: "wordDesktop" | "wacComponents" | "excel" | "powerPointDesktop" |
                      "oneNoteDesktop" | "googleSheets" | "default" (from editor or clipboard:
                      "excelDesktop" | "excelOnline" | "excelNonNativeEvent" instead of "excel")

basis: "report" (the bug report asks for it), "map" (the feature map expects it, including the
house rules: undo and noPageErrors checks are "map" unless they say otherwise), or "assumption"
(nobody asked for it yet). verify prints each failure with its basis, and when every check the
candidate fails is an assumption, it says needs judgment instead of not fixed.

Values: any expected number or px value can be a range, { "min": 1 } or { "min": "13px", "max":
"16px" }, and any expected value can be a list of acceptable values, such as
"fontFamily": ["Calibri", "Aptos"]. A layout tolerance applies to exact numbers only.

css reads the element's own style. RoosterJS writes bold, italic, and underline as <b>, <i>, and
<u> inside a span, so the span alone can read fontWeight "400" while its text is bold. effective:
true reads what the text inside shows instead, including lines, highlights, and <sup>/<sub> from
around it; if pieces of the text differ, it reads "mixed: ...". piece reads just one part. With
no selector, css reads the first element whose text matches text or textContains, as "*" would:
the outermost one, so with textContains it can be a whole list, and piece reads just the part you
mean. With neither, it reads the editor itself. pseudo needs a selector, such as "li" for a list
item's "::marker": the outermost element with an item's text can be its whole list.

list markerText is each item's bullet or number as it shows, trimmed, such as "1.", "2.1", or "•"
("" when the item shows none), read from the browser's accessibility tree; it's null when the
browser doesn't take the li for a list item, such as with role="none". markersMatchText compares
each marker with the element holding its item's first text. When that's the li itself, the li
styles the text and its marker alike, so that item can't fail; the result names those items.

layout within measures from the nearest matching ancestor's inner border edge (inside its border,
padding included). list markersInside measures each marker's ink from a screenshot against that
same edge, since a ::marker has no box. textOnMarkerLine: an item's text starts less than one
font size below the item's top, like the Word Online e2e test.

pasteSource from "editor" applies rooster's copy of RoosterJS's detection rules to what the
editor got; from "clipboard", to the clipboard as received, which needs no DevTools hook but only
says which path a build with those rules would take.

Text is read as it shows: a <br> or block boundary counts as a space, and whitespace is collapsed.
text matches an element's whole text and textContains part of it (the joined-up textContent works
too). Selectors are searched inside the editor. In model matches, null means the field must be
absent.
```

## Results

| Verdict | Meaning                                                                                                                                                                                                                                       | `run`, `paste`, `play`, `observe`, `undo`, `key`, `click` exit code |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| pass    | Every check passed (or, with no checks, the command did what it says).                                                                                                                                                                        | 0                                                                   |
| fail    | A check ran and a value was wrong or missing, or `undo`'s one Ctrl+Z didn't put the editor back.                                                                                                                                              | 1                                                                   |
| blocked | The run couldn't validly happen: the build, browser, or clipboard failed, `run` or `verify` couldn't record its clip (no ffmpeg), the wrong build was served, the paste took the wrong path, or a check needs something the build can't give. | 2                                                                   |

| `verify` outcome | Meaning                                                                                                                                                                                                                                                                                                                                                                            | Exit code |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| verified         | The base fails exactly the case's `expectedBaseFailures` (ad hoc without them: at least one check), and the candidate passes. With `"expectedBaseFailures": []`, a control: both builds pass.                                                                                                                                                                                      | 0         |
| not fixed        | The candidate fails a check whose basis isn't `assumption`.                                                                                                                                                                                                                                                                                                                        | 1         |
| needs judgment   | It would be verified, but the candidate fails checks whose basis is `assumption`. Nobody asked for those, so they can't reject a fix on their own; `verify.json` names them.                                                                                                                                                                                                       | 2         |
| inconclusive     | Anything else: a blocked run; a base and candidate whose pages loaded the same build byte for byte, which tests no fix (unless the checks are a control, which needs both builds to pass); or a base that doesn't fail the way the checks expect, including one that passes too. It names only the difference: the expected failures that passed and the failures nobody expected. | 2         |

| `diff` outcome | Meaning                                                                                                                                                                       | Exit code |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| same           | No differences, and every sample kept the house rules on both builds: the paste was handled (for a sample that pastes), no page errors, and one Ctrl+Z undid the last change. | 0         |
| different      | At least one difference in the Content Model, HTML, computed styles, text, paste path, or what one Ctrl+Z took back, or a broken house rule.                                  | 1         |
| blocked        | A build failed or a sample couldn't run.                                                                                                                                      | 2         |

`run` writes `result.json`, screenshots before and after annotation, `paste.webm`, `content-model.json` and `content-model-live.json` (see [What a paste records](#what-a-paste-records)), `editor.html`, and, for a sample that pastes, `received-clipboard.html`; for a scenario, `result.json` also says what each step did. `result.json` names the sample by `fileSha256`, the file's digest as `sha256sum` gives it, and `clipboardSha256`, the digest of what went on the clipboard (null for a scenario that pastes nothing), which `sample.sha256` still holds for older readers. Every run also records the house rules, whatever its checks: the paste was handled (for a sample that pastes), no page errors, and one Ctrl+Z undoes the last change (without an `undo` check, rooster presses Ctrl+Z once after everything is measured). They count toward the verdict only through an `undo` or `noPageErrors` check. `run` and `verify` print each build's house rules, and when a run fails, every check's value, with each failure's basis.

`verify` adds `verify.json` and a folder per side. `verify.json` has the outcome and its `exitCode`, the checks that need judgment, each side's checks with their basis and its house rules, and `warnings`: a Word copy that looks script-made or was copied with "Rely on CSS for font formatting" off (see [Samples](#samples)), a patch that leaves the bundle as it was, two builds with the same bundle, a house rule the candidate breaks that no check covers, or one Ctrl+Z that took back a different change on each build.

`diff` writes `diff.json`, `diff.md`, and a folder per sample with each side's evidence and a `side-by-side.png` for changed samples. Besides each element's own computed styles, it compares the style every piece of visible text shows, with the words lined up, so a `<b>` that's gone from around a word shows as `Text "Subsection": fontWeight 700 → 400` even though no element is left to compare. It treats empty-string Content Model values as unset, folds a border color that only follows a changed text color into that color change, leaves out text that only moved to another line, says "unavailable" for the paste path on builds without the DevTools hook, and notes, without failing, a sample whose paste source differs from `index.json` when the demo can't reach that source, and a Word copy that looks script-made or was copied with "Rely on CSS for font formatting" off. Missing or malformed output is never a pass.

Results name the harness by the git tree of `tools/rooster` as it was on disk (`harness.tree`), so they stay comparable across commits that don't change the tool: `git rev-parse <commit>:tools/rooster` gives the same hash.

## Cases

A case is a kept check that proves rooster can see one kind of problem in a real browser: it fails on a known-bad build for the named reason and passes on a known-good one. Cases test the tool, not RoosterJS. A fix keeps its regression test in the package tests, and one-off repros and screenshots stay in `.personal/`, except the sample or scenario its PR links ([The PR for a bug](../../.claude/skills/verify-roosterjs/SKILL.md#the-pr-for-a-bug)). Add a case only for a new kind of check, or a new way of driving the demo.

Each case is `cases/<id>/case.js`: the sample, an optional required `pasteSource`, the checks, the `expectedBaseFailures`, and a `proof` (base, candidate, and any planted patch) that `selftest` re-runs.

| Case                        | Calibrates                                                                    | Known bad → known good                                                          |
| --------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `word-online-table-padding` | `css`                                                                         | `c785db6` → `69bbe67` (#3485)                                                   |
| `word-desktop-nested-list`  | `list`, `model`, `layout`                                                     | `7a998cc` → `c9e400c` (#3469)                                                   |
| `word-heading-bold-leak`    | `dom`, `css` on `::marker`, `css` with `effective`                            | `5da4980` → `c785db6` (#3484)                                                   |
| `oversized-image`           | `image`                                                                       | `80e65b7` → `84d11b0` (#3199), DOM only: these builds predate the DevTools hook |
| `pasted-table-rows`         | `table`, `text`                                                               | `cc69e7f` + `planted.patch` → `cc69e7f`                                         |
| `undo-restores`             | `undo`, both ways                                                             | `cc69e7f` + `planted.patch` → `cc69e7f`                                         |
| `no-page-errors`            | `noPageErrors`                                                                | `cc69e7f` + `planted.patch` → `cc69e7f`                                         |
| `markers-inside-cell`       | `list` with `markersInside` (marker ink from pixels)                          | `cc69e7f` + `planted.patch` → `cc69e7f`                                         |
| `table-insert-row-span`     | scenario steps (ribbon, menus, cells, typing, a drag), with `table` and `dom` | `7285f40` → `7fd6465` (#3453), DOM only: these builds predate the DevTools hook |

The three Word cases also require the paste to take the `wordDesktop` or `wacComponents` path, so a run that takes another path is blocked, not failed.

## Map check

`yarn rooster mapcheck` replays every feature map on one build, `origin/master` unless `--sha` names another (`--patch` works as for `run`), and says where the map and the editor disagree. `--area tables` replays one map, and still checks the whole map's pages and files. CI runs it on master every night, and on pull requests that change rooster or the map ([`nightly-map-check.yml`](../../.github/workflows/nightly-map-check.yml)), on Windows, where the maps were proven: Linux has no Calibri, the demo's default font, so a run there can disagree with the map for reasons that have nothing to do with the editor.

It plays every checks file in a `_checks/` folder under `scenarios/` or `samples/` with the sample it checks, and every kept case, in the area of the page that names it. A checks file checks the sample with its name, or with `_` before its name, or else the sample with the longest name that begins its own, followed by a hyphen: `_checks/shade-cell-black-text-color.json` adds checks to `shade-cell-black.json`. Each run lands in one group:

-   **pass**: every check passed, and none of them fails on purpose.
-   **drift**: a check the map expects to pass failed. The editor changed, or the map did.
-   **newly passing**: a check that fails on purpose passed, so its page, issue, or question needs updating.
-   **still open**: a check that fails on purpose still fails.
-   **blocked**: the run couldn't validly happen, so it's neither a pass nor drift.

A check fails on purpose, for an open question or a known bug, only when its checks file says so: `"failsOnPurpose": { "<id>": "<link>" }`, where the link is the page section, such as `.claude/skills/verify-roosterjs/features/tables.md#gotchas`, or the issue that tracks it. A run that doesn't match the map plays once more on a fresh page, and a check counts as drift or newly passing only when both plays agree. One that changed between them is flaky, and counts as the map expects. A blocked play never makes drift.

It also checks the map itself: every page is in the index, every file a page names exists (paths under `tools/rooster/`, `_checks/` files, `_` helper files, and each scenario in a page's list of them), every scenario folder has a page, every scenario has a checks file, every checks file has a sample, and every `failsOnPurpose` link leads somewhere.

It writes `mapcheck.md`, the report the nightly issue shows, and `mapcheck.json`, with a folder per run holding what `run` saves. Both name the commit checked, the OS, and, with `--last-healthy <sha>` (or `none`), the last commit on record where every map was healthy, which the nightly workflow looks up from its last successful run on master. Each finding, a check that drifted or newly passes or a run that was blocked, comes with its area, scenario, checks file, check id and basis, page, the issue or page section that tracks it when it fails on purpose, and the command that plays it again on the same build, so the issue is enough to start from. When the build fails, the report says so once, as `diff` does, instead of blocking every run. Exit 0: healthy. 1: drift, newly passing, or a problem in the map. 2: blocked.

The full `selftest` checks mapcheck's retry rules and how it pairs checks files and reads `failsOnPurpose`, and runs it on a fixture map with a run in each group but blocked.
