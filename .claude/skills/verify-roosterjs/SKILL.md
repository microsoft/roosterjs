---
name: verify-roosterjs
description: Check RoosterJS editor behavior the way a user hits it, in a real browser on exact commits, with `yarn rooster` and a feature map of what correct looks like. Use for any bug, fix, or feature that changes what a user sees or does in the editor, to reproduce a bug, prove a fix, compare two builds, check a change before a PR, or update the map when behavior changes.
---

# Verify RoosterJS

`yarn rooster` drives the RoosterJS demo in an installed Edge or Chrome, on the commits you name, and answers with evidence and a verdict an agent can act on: JSON results, an exit code, and **blocked** instead of a guess when a run couldn't validly happen. The feature map in [`features/`](features/README.md) says what each area does, how to reach it, and what correct looks like; its index lists every area and links the ones that have a page. In an area with no page yet, `up`, `key`, `click`, `observe`, and `screenshot` still work on any part of the demo.

`yarn rooster` with no arguments lists every command. [`tools/rooster/README.md`](../../../tools/rooster/README.md) has the details: check kinds, sample formats, and result files. `yarn rooster` runs `node tools/rooster/rooster.js`, so in a checkout whose `package.json` doesn't have the `rooster` script, run that instead.

## Launch

0. In a fresh checkout, install first: `yarn install --frozen-lockfile --ignore-scripts` is enough for rooster. Plain `yarn` also runs postinstall scripts, and one of them (phantomjs-prebuilt's) can fail and make `yarn` exit 1 even though rooster is ready. Either way, `doctor` decides: if it's healthy, other install errors don't matter to rooster.
1. `yarn rooster doctor` checks Node 20+, `playwright-core`, git, Edge and Chrome, the files the demo loads from the internet that rooster has saved (React and Fluent UI from cdnjs, and Fluent UI's fonts), Playwright's ffmpeg, which `run`, `verify`, and `mapcheck` need to record their clips, and every running session. rooster serves its saved copies instead of the internet, so behind a firewall that blocks cdnjs, such as the Copilot cloud agent's, it works once `yarn rooster build --sha <sha>` has run where the internet is reachable; Copilot's setup steps do that. A commit from before #2918 (January 2025) loads an older Fluent UI, which a run behind that firewall doesn't have.
2. `yarn rooster up --sha <sha>` builds that commit's demo, or reuses its cached build in `.personal/rooster/builds/`. It serves the build on 127.0.0.1 and opens it in a fresh headless browser profile. A first build takes about 4 minutes; a cached one starts in seconds, and a new build whose `yarn.lock` an earlier build already installed, like a patched build of the same commit, takes about a minute. Older commits work too: lockfiles from before #3442 install through the registry in this checkout's `.npmrc` (or `ROOSTER_NPM_REGISTRY`), and builds from before the DevTools hook (#3455) keep every DOM check.
3. `up` keeps running until `down`. Start it as a background command and wait for the "ready" line. In a terminal, add `--detach`. To compare two commits, start both `up`s at once: their installs take turns, so the second first-build is ready about 2 minutes after the first.

## Doctor

Run `yarn rooster doctor` before every drive and again after anything surprising. It takes about 4 seconds with a session running, so it's cheap. It proves the session serves the requested build: the sha256 of `index.html` and `scripts/demo.js` must match the build's manifest, and every response carries the session's nonce. It also confirms the editor is ready, clipboard permission is granted, and no page errors happened since the last load. Don't drive an unhealthy session: a result from the wrong build or a stuck page isn't evidence.

## Drive

-   `yarn rooster paste <sample> [--checks <file>]` reloads the demo (a fresh editor and undo stack), clicks into the editor, puts the sample on the clipboard, presses Ctrl+V, and waits for the editor to settle. It prints the paste path the editor took and saves what happened. Paste once without checks and read the `editor.html` it saves before you write selectors: the editor often writes the same text with different elements than the sample (a heading's text straight in its `li`, or "Lead:" as a `<b>` inside a span it shares with the next words).
-   `yarn rooster undo` presses Ctrl+Z and says whether the editor went back to how it was before the last change: the paste, or a later click, key press, or scenario step that changed the editor, including one that pastes again, such as a "(Ctrl)" paste option. A step that makes several changes, such as typing "Hello world", counts only its last; the README's [Scenarios](../../../tools/rooster/README.md#scenarios) section says how rooster splits a step. After `undo`, rooster can't tell what one more Ctrl+Z undoes, so another `undo` says so instead of comparing (blocked, exit 2); an `undo` that doesn't put the editor back fails (exit 1). An `undo` check in `paste --checks`, `play --checks`, or `observe --checks` presses Ctrl+Z too, and the session then presses redo, so the change is back for your next step; the reply says whether redo worked.
-   `yarn rooster observe [--checks <file>]` saves what the editor shows now. `yarn rooster screenshot [<file>]` saves a screenshot; `--selector <css> --scale 4` crops to the first match in the editor at 4 times the pixel density, so a 1px difference is easy to see; add `--page` to crop to something outside the editor, such as a dialog (`.ms-Dialog-main`). A list's bullets and numbers sit outside its items, so crop to the list (`ul`, `ol`, or its cell), or add `--padding 24`.
-   `yarn rooster key <key> [<key> ...] [--checks <file>]` presses keys in order like a user, and `yarn rooster click --text <text> | --title <title> | --label <label> | --selector <css> | --cell <row>,<cell> [--checks <file>]` clicks one element on the page; both then save what the editor shows. `--label` is an element's exact label, such as its `aria-label`, which is how the ribbon names its buttons, and `--cell 1,0` is the first cell of the second row of the first table in the editor. When several elements match, rooster clicks the only visible one, or the only visible one whose whole text is `--text`; otherwise it's blocked, and the message names each visible match with the `--nth` that picks it. A click on something another element covers, such as the ribbon behind a dialog, is blocked and names what covers it, and `key` warns about a key that acts differently on a Mac, and `click` about holding Control or Meta. On a Mac, rooster blocks a step that presses or holds one, so where a feature map says what such a step would do on a Mac, rooster won't run it there. After a paste, `key Control t` picks the "(Ctrl)" paste option Paste text (`asPlainText`), and Control then M, I, or P picks merge format, Paste as image, or Paste as is; `click --text "(Ctrl)"` then `click --title "Paste text (T)"` is the mouse way. The reply says whether the editor pasted again, and with which paste type, and what happened to the "(Ctrl)" paste options. While the button shows, Control opens them, even in a shortcut such as Ctrl+I, which still reaches the editor, and while they're open, the next P, T, M, or I, or Enter, pastes again over the paste. To type or format right after a paste, press `key Escape` first.
-   `click --double`, `--triple`, or `--right` clicks that way, `--with <keys>` holds keys during the click, such as `Shift` to extend the selection or `ControlOrMeta` to open a link, `--hold <ms>` holds the mouse button down that long, as a person's click does (Format painter paints on the release), and `--at <x>,<y>` clicks a point, in px from the element's top-left corner (negative counts from the right or bottom edge). `yarn rooster hover <target>` leaves the mouse over an element, such as a table to show its resizer, or `hover --selector html --at 1,1` moves it out of the way, `select <target> --option <text>` chooses in a `<select>`, `file <file>` picks a file in the file picker the command before opened, such as Insert image's, and `clipboard <sample>` puts a clipboard on without pasting it, for a later `key ControlOrMeta+v`. Use `--right` or `key ContextMenu` rather than Shift+F10 for a menu: Shift+F10 opens none on a Mac, so `key` warns about it, and hold `ControlOrMeta` rather than `Control` for a click or a drag: on a Mac, a press with Control held opens a context menu. A drop the page leaves to the browser, such as with HandleDropInternalContent off, copies with Option on a Mac, not Ctrl, so after such a drop, a drag that held one of `ControlOrMeta` and `Alt` warns, and rooster blocks it on a Mac. The editor's own drop copies with Ctrl or Cmd everywhere.
-   `yarn rooster play <scenario> [--checks <file>]` reloads the demo and plays a scenario: a JSON file of steps a user takes (clicks of every kind, hover, key, type, drag, select, file, and clipboard), after an optional paste. It's how to drive what a paste can't reach, such as the Table tab; it says what each step did, and an `undo` check undoes its last change. An area's scenarios are in `tools/rooster/scenarios/<area>/`, with their checks in its `_checks/`, and the README's [Scenarios](../../../tools/rooster/README.md#scenarios) section has the format.
-   Samples are `.html` files (pasted as `text/html`) or the JSON the demo's Paste pane exports. The library is [`tools/rooster/samples/paste/`](../../../tools/rooster/samples/paste/README.md); its `index.json` says where each sample came from, how it was made (`provenance`), and which paste source it should take. A sample written by hand, or copied from an app a script drove, can't be the only evidence that a bug reproduces (see [Bugs a person can hit](#bugs-a-person-can-hit)).
-   Checks are a JSON list of typed expectations: `css` (add `"pseudo": "::marker"`, with a `selector` such as `li`, for list markers; without a `selector`, it reads the outermost element with its `text` or `textContains`, or else the editor itself), `text`, `dom`, `list` (each item's `markerText` is its bullet or number as it shows, such as `"2.1"` or `"•"`; with `"markersMatchText": ["fontSize", "fontFamily"]`, every bullet or number must look like its own item's text, but an item whose text sits right in its `li` can't fail it, and the result names those items), `table`, `layout` (where an element sits in the editor, and whether it's centered), `model`, `image`, `undo` (add `"expect": { "empty": true }` to require an empty editor), `noPageErrors`, `pasteSource`, `focus` (in the editor or not, or the focused element `matches` a selector), `received` (what a paste event got: its types, text, and HTML, such as after a copy in the editor and a Ctrl+V; a "(Ctrl)" paste option fires none), and `opened` (the tabs the page's script opened with `window.open`, such as the editor's link on Ctrl+click: how many, and the last one's `url`). Selectors look inside the editor, and they're plain CSS, not Playwright's; add `"page": true` to a `css`, `text`, `dom`, or `layout` check to read a popup, the ribbon, or the side pane, and `"shadow": true` to reach into shadow roots, such as the image editor's handles. A `text` check reads a box's value or a `<select>`'s choice. Text color and alignment are `css` checks. `yarn rooster checks` lists every field. Prefer relational expectations and selectors that don't depend on markup: a fixed build may write the same text with different elements. Give every check a `basis` (see [Where correct comes from](#where-correct-comes-from)). For example, `[{ "kind": "list", "basis": "report", "expect": { "items": [{ "level": 1, "text": "One" }, { "level": 2, "text": "Two" }] } }, { "kind": "undo" }]`.
-   A checks file can also be `{ "about": "<what these checks are for>", "checks": [...], "expectedBaseFailures": ["<id>"], "failsOnPurpose": { "<id>": "<page section or issue>" } }`. Sessions run its `checks` and record its `about`; `verify` also uses `expectedBaseFailures`, and `mapcheck` uses `failsOnPurpose` (see [Keeping the map true](#keeping-the-map-true)). Any other field is an error, so a typo can't quietly change a verdict.
-   `css` reads the matched element's own style, and RoosterJS writes bold, italic, and underline as `<b>`, `<i>`, and `<u>` inside a span. To check how text looks, add `"effective": true`, which reads what the text itself shows, or `"piece": "<part of the text>"` for one part of it, or use a `model` check. Text is read as it shows: a `<br>` or block boundary counts as a space.
-   Expected numbers and px values can be ranges, `{ "min": 1 }`, and any expected value can be a list of acceptable values. `layout` with `"within": "td"` measures inside the nearest cell instead of the editor; `list` with `"markersInside": "td"` measures each bullet or number's ink from pixels, since a marker has no box; and `list` with `"textOnMarkerLine": true` requires each item's text to start on its marker's line.
-   `paste` also says which source RoosterJS's own detection rules give for the clipboard and for what the editor got, and what was lost in between when they disagree. On builds before the DevTools hook, a `pasteSource` check with `"from": "clipboard"` still runs; it says which path a build with those rules would take, not which path this build took.

## Compare two builds

-   `yarn rooster diff --base <sha> --candidate <sha>` plays every sample in both builds (it pastes each clipboard and takes each scenario's steps) and reports every difference in the Content Model, rendered HTML, computed styles, the style each piece of text shows, text, and what one Ctrl+Z takes back, with side-by-side screenshots of changed samples. On every sample it also checks the house rules: the paste was handled (for a sample that pastes), no page errors, and one Ctrl+Z undoes the last change. Exit 0: the same. 1: different, or a house rule broke. 2: couldn't run.
-   `yarn rooster verify <case> --base <sha> --candidate <sha>` runs a kept case: it must fail on the base for the case's named reason and pass on the candidate.
-   `yarn rooster verify --sample <file> --checks <file> --base <sha> --candidate <sha>` gives the same verdict for any sample and checks, with no kept case. Use it for a fix's before and after, instead of comparing session pastes by hand. With a plain list of checks, any check failing on the base counts; `{ "checks": [...], "expectedBaseFailures": ["<id>"] }` names the ones that must fail, and `"expectedBaseFailures": []` makes a control that must pass on both builds (verified when it does). `run --sample <file> --checks <file> --sha <sha>` checks one build.
-   `run` and `verify` print each build's house rules (the paste was handled, for a sample that pastes; no page errors; and one Ctrl+Z undoes the last change), and when a run fails, every check's value, with each failure's basis. The house rules are reported on every run; a check of kind `undo` or `noPageErrors` makes them count. When a patch leaves the demo's bundle byte-identical to the build without it, rooster warns that the patch changes nothing the demo runs. When `verify`'s two pages loaded the same build byte for byte, as with the same commit for `--base` and `--candidate`, it says inconclusive, since that tests no fix, unless the checks are a control.

## Bugs a person can hit

-   No PR for a bug until it reproduces from something a real person does: a copy from an app a person opened normally, or their own check by hand. A fix once started from a copy that a hidden, script-started Word made; by hand, the bug only reproduced from a document with a table of contents.
-   With nobody to ask, as when the Copilot cloud agent works from an assigned issue, the rule becomes: no ready PR until a person reproduces the bug. The report is the real person's evidence, so reproduce what it describes, from its own sample when it has one, and label a sample you make, as the next point says. Copilot's PR starts as a draft that it can't mark ready, so say at its top that a person still has to see the bug with its Try it yourself steps before anyone marks it ready.
-   A sample written by hand, or copied from an app a script drove, says so (`provenance` in the library's `index.json`) and can't be the only evidence. `paste`, `run`, `verify`, and `diff` flag a Word copy that looks script-made, and note one copied with Word's "Rely on CSS for font formatting" off.
-   Copying from a person's app uses their own clipboard. Tell them first, make the copies back to back, and save what was on their clipboard and put it back afterward. If you can save only its text, tell them what won't come back, such as formatting or an image. For browser steps, prefer a headless browser, such as `yarn rooster` without `--headed`, which has its own clipboard: a Ctrl+C in a visible browser overwrites theirs.

## Where correct comes from

Every check says where its expectation comes from, with `"basis"`:

-   `report`: the bug report asks for it.
-   `map`: the feature map expects it, including the house rules. `undo` and `noPageErrors` checks are `map` unless they say otherwise.
-   `assumption`: nobody asked for it yet. You think users need it.

Set a basis on every check you write. An assumption can guard a fix, but it can't reject one by itself: when every check the candidate fails is an assumption, `verify` says **needs judgment** (exit 2) and names those checks, instead of not fixed. Then decide whether users need it, or ask a maintainer. An assumption becomes `map` once a maintainer confirms it and the feature's page gets the expectation.

When you write checks for a bug:

-   Measure what the report asks, not a stand-in. For "the numbers stay inside the cell", use `list` with `markersInside`, not an item's position with a range worked out from how wide the numbers were on the base: a fix that shrinks the numbers fails the position and still does what the report asks.
-   Pin what the user sees in the control sample, too: its text color, weight, and size, with `css` and `"effective": true`. A bad fix that turned pasted text red passed every frozen check, and only `diff` caught it.
-   When the bug is about list or text formatting, make sure a sample has a bold item, and items that turn a format off as well as on. A fix to list fonts can drop bold: one real fix did, on a bold Word list heading, until a later fix restored it.

## Fixing a bug

-   Start from a bug a person can hit: see [Bugs a person can hit](#bugs-a-person-can-hit).
-   Try a fix as a patch on a throwaway copy, without committing anything: `yarn rooster verify --sample <file> --checks <file> --base <sha> --candidate <sha> --candidate-patch fix.patch`, or `yarn rooster build --sha <sha> --patch fix.patch` to build it first. Every variant is cached by its digest, and builds with the same `yarn.lock` share one install, so each new variant is ready in about a minute. Write the patch with `git diff --output=fix.patch`; rooster also reads one PowerShell wrote, with a byte order mark or as UTF-16.
-   Run the unit tests near the change with `yarn test:fast --testPathPattern=<part of the test file's path>`. It runs Chrome, the only browser where `itChromeOnly` tests run.
-   Lint only the files you changed. In `packages/`, where the lint config finds its `tsconfig.json`, run `node ../node_modules/eslint/bin/eslint.js -c ../.eslintrc.js <files>` (about a minute, mostly loading the project), then `node node_modules/prettier/bin-prettier.js --check <files>` from the root. `yarn eslint` lints every package.
-   Open the PR with what [The PR for a bug](#the-pr-for-a-bug) lists.

Before you call a fix done, sweep its edges:

1. Read the code around each line you changed: its callers, and sibling code that does the same job. For a list item's italic, that's the bold, italic, underline, and strikethrough handlers. If sibling code already solved the same problem, start from its fix instead of special-casing the caller. Then sweep it anyway, because a precedent can fail on a sibling:
    - #3484 fixed bold on list items by setting `font-weight` on the `<li>` itself, in `boldFormatHandler`. The same move works for italic, since a child can still turn it off with `font-style: normal`.
    - It doesn't work for underline. An underline is a decoration the element draws across everything inside it, and [CSS doesn't let a child remove it](https://developer.mozilla.org/en-US/docs/Web/CSS/text-decoration).
    - So with the underline on the `<li>`, Ctrl+U on part of the item's text couldn't take it off, and the fix for list items' own underline keeps it on the text.
2. List every value that goes through each changed line: on, off, and unset, both inside something that already has the format and outside it.
3. Test each one before and after the fix: with a sample or scenario and `verify` where rooster can reach it, and with a unit test where it can't.
4. Say why the existing tests missed the bug.

For example, a fix stopped a list item from passing `italic` to its text as already shown, since the `<li>` couldn't show `italic: true`. It dropped `italic: false` too, which the `<li>` does show, as `font-style: normal`. So where the surroundings already imply italic, an item that turns italic off, with one italic word, shows that word upright. No sample, frozen check, or unit test covered the off side, and with that fix in, no paste in the demo builds that context, so only a unit test can catch it.

Every miss becomes a test. When a reviewer finds something a fix broke, add the sample or scenario that would have shown it, or a unit test when rooster can't reach it.

## Checking a fix

Do your own sweep. Don't rely on the fixer's.

-   Check that the bug reproduces from something a person does, not only from a sample written by hand or copied from an app a script drove (see [Bugs a person can hit](#bugs-a-person-can-hit)). With nobody to ask, check that the PR says a person still has to see it.
-   Run `verify` with the reproducer's checks, and `diff` the base and the candidate across every sample, and across the area's scenarios with `--samples tools/rooster/scenarios/<area>`.
-   Read the patch. For each changed line, ask what else goes through it, not only whether it fixes the report: sweep its values and contexts as in [Fixing a bug](#fixing-a-bug), and test the ones no sample covers.
-   Explain every behavior change beyond what the report asks for: intended and why, or a bug. A change nobody can explain sends the fix back.

## The PR for a bug

A maintainer should be able to see the bug and the fix without asking for anything. An agent's PR for a bug includes:

-   **Evidence:** before-and-after screenshots, or a short video, of the bug on the public demo or the base build, and of the fix. `yarn rooster screenshot` takes them on any build, and `run` records `paste.webm`. `gh pr create` and `gh pr edit` upload them with `--attach <file>`, images and videos only, and point the body's `![…](<file>)` at the upload.
-   **Try it yourself:** the bug's starting content in the form its area's page uses, added in the same PR and linked by a permalink to its file at the PR's head commit (refresh it after a force-push); the steps a person takes on the public demo, which shows the bug, and on the PR's preview, which shows the fix; and what each one shows.
    -   **A scenario**, for a bug a person reaches by clicking, typing, or pressing keys: add it to `tools/rooster/scenarios/<area>/`, with its checks in `_checks/`, and write its steps out as what a person clicks, types, and presses, from an empty editor as `play` starts, with the labels they see. [tables](features/tables.md#driving-it-with-rooster) has an example. A scenario that pastes first points its `paste` at a paste sample, as in the next point, which a person imports in the Paste pane before the steps.
    -   **A paste sample**, for a paste bug: the clipboard the bug reproduces from, as the Paste pane's `clipboardData.json`, in `tools/rooster/samples/paste/` with its `provenance` (see [Add a sample](../../../tools/rooster/samples/paste/README.md#add-a-sample)). Its file's page has a download button, and the steps import it in the Paste pane. Replace the user name in its file paths with `<USER>`. **Paste** calls `paste()` directly, skipping the browser's paste event, so a bug that needs Ctrl+V may not show this way. When a person can follow them, add the steps in the real app, like Word's.

The public demo, <https://microsoft.github.io/roosterjs/index.html>, is deployed from `master` when master's tests pass, so it can lag. Check that it shows the bug before using it as the "before", or show the base build instead. A PR's preview, which the PR Preview bot links in a comment, is `https://microsoft.github.io/roosterjs/pr-preview/pr-<number>/` until the PR closes. A PR from a fork gets none.

```markdown
## Evidence

| Before                                    | After                                      |
| ----------------------------------------- | ------------------------------------------ |
| ![The bug on the public demo](before.png) | ![The fix on this PR's preview](after.png) |

## Try it yourself

Scenario: [`<name>.json`](https://github.com/microsoft/roosterjs/blob/<commit>/tools/rooster/scenarios/<area>/<name>.json), <where its steps come from, such as "the steps in #<issue>">

1. Open the [public demo](https://microsoft.github.io/roosterjs/index.html), then <each click, key, and text, with the labels a person sees>. <What shows the bug.>
2. Do the same on [this PR's preview](https://microsoft.github.io/roosterjs/pr-preview/pr-<number>/). <What shows the fix.>
```

For a paste bug, the sample takes the scenario's place:

```markdown
## Try it yourself

Sample: [`<id>.json`](https://github.com/microsoft/roosterjs/blob/<commit>/tools/rooster/samples/paste/<id>.json), <how it was made, such as "copied from Word 16.0.20810, opened normally">

1. Open the [public demo's Paste pane](https://microsoft.github.io/roosterjs/index.html#api/paste), click **Import Clipboard Data**, choose the file, and click **Paste**. <What shows the bug.>
2. Do the same on [this PR's preview](https://microsoft.github.io/roosterjs/pr-preview/pr-<number>/#api/paste). <What shows the fix.>
3. In <the app>: <what a person does>, then paste into each with Ctrl+V. <What each shows.>
```

Once the PR is up and the PR Preview bot has commented, follow its Try it yourself steps, headless, on the public demo and the preview, and fix any step that doesn't show what it says.

## Evidence

Everything goes in `.personal/rooster/`, the repo's gitignored folder for local files. Session commands write `sessions/<name>/<NNN>-<command>/`: `observation.json`, `content-model.json`, `content-model-live.json`, `editor.html`, `text.txt`, `styles.json`, `screenshot.png`, and `received-clipboard.html`. `content-model.json` is the page re-parsed into a Content Model, which `model` checks and `diff` read. `content-model-live.json` is the editor's own cached model, which its next command starts from, and it can hold a format the page doesn't show (see the Gotchas in [`features/paste.md`](features/paste.md)). A sample's `fileSha256` is the file's digest, as `sha256sum` gives it, and its `clipboardSha256` (also `sha256`, the old name) is what went on the clipboard: for a scenario, what its paste and `clipboard` steps put there, or null when it puts nothing. `run`, `verify`, `diff`, and `selftest` write a fresh timestamped folder, or `--out`. Read `observation.json`, `result.json`, `verify.json`, or `diff.md`, not just the exit code, and quote the paths you used. Results name the harness by the git tree of `tools/rooster` (`harness.tree`), so a result stays comparable across commits that don't change the tool.

## Proof bar

-   Paste through the user path. `--mode browser` (Ctrl+V) is the default and the only mode that proves it; every result records its mode.
-   A result counts only after a healthy doctor, and only if it records the requested commit, the bundle digest the page loaded, the browser and version, and, when it pastes, the paste mode and the paste path.
-   Blocked means couldn't run, never a pass. Missing or malformed output is never a pass.
-   Trust a kind of check only after it has failed on a known bug and passed on its fix. The kept cases in `tools/rooster/cases/` do that, one per kind of check or way of driving the demo. Cases test the tool, not RoosterJS: a fix keeps its regression test in the package tests (`yarn test:fast`), and one-off repros and screenshots stay in `.personal/`, except the sample or scenario its PR links (see [The PR for a bug](#the-pr-for-a-bug)). Add a case only for a new kind of check, or a new way of driving the demo. The `focus`, `received`, and `opened` checks, `page` and `shadow` reads, and the steps besides a left click, keys, typing, and a drag have no case yet: the self-test shows them working, so check a failure from them by hand before you call it a bug.
-   `yarn rooster selftest` first runs `build`, then the documented first drive through the command line behind a firewall that blocks every host but this machine (`up`, `doctor`, `paste` with and without checks, `observe`, `screenshot`, `key`, `click` of every kind, `hover`, `select`, `file`, `clipboard`, `undo`, `play` with an undo check, `down`, `run`, a control `verify`, a `verify` with one build on both sides, which must be inconclusive, and a `diff` of a scenario that types an emoji), checking what the steps save and say, then re-proves every kept case, the wrong-build check, a zero-difference diff, and a diff against a build planted with one more undo step, which must report what one Ctrl+Z took back. On a cold build cache it builds about a dozen commits and takes over half an hour, so start it in the background early. Its zero-difference diff builds whatever `HEAD` is when it gets there; pass `--sha` to pin it.
-   After changing `tools/rooster/`, run `yarn rooster selftest --quick`: just the first drive, on the commit where your branch left `origin/master`, in about 3 minutes with a cached build. Run the full `selftest` before you push.

## Cleanup

`yarn rooster down` closes the session, and `down --all` closes every session. Sessions also close after 30 idle minutes. Close only the sessions you started. Evidence stays in `.personal/`. `yarn rooster builds` lists cached builds; `builds --clear` removes them. To share builds and installs between checkouts, set `ROOSTER_BUILD_CACHE` to the same folder in each.

## Stop rules

-   Doctor still isn't healthy after one fix and retry: stop and report what's failing.
-   Blocked twice for the same reason: stop and report it. Don't switch to `synthetic-event` mode to get a result.
-   Two builds behave the same when they shouldn't: check the build identity first, and for a paste, the paste path and the mode. Never weaken a check or copy a fix into the base.
-   Never edit product code to make a check pass, unless fixing that bug is your task, as in [Fixing a bug](#fixing-a-bug). A product regression goes to the user, not into the map.

## Command surface

-   Session: `up`, `doctor`, `paste`, `play`, `observe`, `undo`, `key`, `click`, `screenshot`, `down`.
-   One-shot: `run`, `verify` (a kept case, or `--sample` with `--checks`), `diff`, `selftest`, `mapcheck`.
-   Builds: `build`, `builds`. Reference: `checks`.
-   Exit codes: 0 pass, verified, the same, or a healthy map; 1 fail, not fixed, different, or a change in the map; 2 blocked, needs judgment, inconclusive, or a doctor that isn't healthy.

## Keeping the map true

A feature map rots as soon as the editor changes, so the map and the tool get upkeep on four rhythms:

-   **Every PR that changes what a user sees or does in a mapped area**, new features included, updates that area's page and its scenarios or samples, and runs `yarn rooster diff --base <merge-base> --candidate <head>`, with `--samples tools/rooster/scenarios/<area>` for an area that has scenarios. Each difference is either intended (say so in the PR) or a bug. [Where a new behavior goes](features/README.md#where-a-new-behavior-goes) says which page.
-   **Every drive** starts with `yarn rooster doctor`.
-   **Every real use ends with a tune-up.** If the tool or the map slowed you down, made you guess, or gave a false result, write down what happened and what would have helped. A small fix to this folder or `tools/rooster/` can land with the work. Anything bigger goes to the next maintain pass. If `diff` couldn't see a change you know about, that's a missing sample: add one.
-   **Every night**, CI replays every map on master with `yarn rooster mapcheck` ([`nightly-map-check.yml`](../../../.github/workflows/nightly-map-check.yml)), and keeps one issue, "Nightly map check: N changes", open while the map and the editor disagree. It's the first, deterministic half of the map's gardener, the upkeep that keeps the map in line with the editor: it finds the drift, and the maintain pass below fixes it. A checks file that fails on master on purpose, for an open question or a known bug, names those checks in `failsOnPurpose`, each with the page section or issue that tracks it; any other failure is drift. Before you push a change to a map, run `yarn rooster mapcheck --area <area>`.
-   **A periodic maintain pass**, for example before a release: re-read each mapped feature's code for drift, run `selftest` and a `diff` of `master` against the last release (the tip of the `release` branch, where version bumps land), fix doc or harness drift, and report product regressions without papering over them. It ends with one outcome: **clean** (nothing to change), **changed** (one PR of proven corrections), or **blocked** (say exactly what blocked it). It edits only this folder and `tools/rooster/`, never product code.
