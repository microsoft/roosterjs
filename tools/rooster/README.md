# rooster verify

Checks a RoosterJS behavior the way a user hits it, on two commits, and says whether the check can tell them apart.

It's built for agents checking their own work, so it answers in a way they can act on: JSON results, an exit code, and `blocked` instead of a guess when a run couldn't validly happen (see [Results](#results)). People can run it too.

## Usage

```
yarn rooster verify word-online-table-padding --base c785db6 --candidate 69bbe67 --out .personal/rooster/padding-proof
yarn rooster run word-online-table-padding --sha 69bbe67 --out .personal/rooster/padding-candidate
```

Results go in `--out`, which must be a new or empty folder. Without `--out`, each run makes a new folder in `.personal/rooster/`. `.personal/` is the repo's gitignored folder for local files and screenshots (see `.github/copilot-instructions.md`), so results stay out of commits.

Options: `--browser msedge|chrome` (default `msedge`), `--mode browser|synthetic-event` (default `browser`), `--headed`, `--keep-copies`, and `--inject-wrong-build` (a self-test that serves the candidate's build for the base run).

You need Node 20+, Yarn 1, git, an installed Edge or Chrome, and network access: installs use the npm feed, and the demo loads React and Fluent UI from cdnjs. For clips, run `node node_modules/playwright-core/cli.js install ffmpeg` once. Without it, runs still work but save no clip.

`playwright-core` needs Node 20, so it's an optional dependency: on older Node, such as the Node 18 that CI uses, `yarn` skips it and the rest of the install still works. Without it, or on Node older than 20, `yarn rooster` stops right away with a message saying what to do, and exits 2.

## What a run does

1. Copies the commit with `git worktree add --detach` into the temp folder, installs it with its own `yarn.lock` (`yarn install --frozen-lockfile --ignore-scripts`), and builds the demo with its own `webpack.config.js`, the config `yarn start` serves.
2. Serves that copy on 127.0.0.1 with a free port, then proves the page loaded it: every response must carry the run's nonce, and the sha256 of every loaded file, including `scripts/demo.js`, must match the copy's build. Otherwise the run is `blocked`.
3. Launches the browser with a fresh profile, opens the demo, focuses the empty editor, puts the fixture on the clipboard as `text/html`, and presses Ctrl+V.
4. Confirms the paste took the case's path: in browser mode the paste event must be trusted, and the editor's `beforePaste` event (seen through the DevTools hook) must show the case's processor.
5. Waits for the targets, reads their computed style, and saves evidence.
6. Removes the copies, unless you pass `--keep-copies`.

`verify` does this for the base and the candidate, then compares them.

## Results

Each run writes to its own folder (`base/` and `candidate/` for `verify`):

-   `result.json`: the case, harness version and commit, requested and observed build (including the bundle digest), fixture digest, paste mode, browser and version, verdict and reason, expected and actual values, and artifact names.
-   `screenshot.png` after the paste, `screenshot-annotated.png` with outlines and a caption added after measuring, `paste.webm` showing the paste and the settled result, `content-model.json` from `window.__ROOSTERJS_DEVTOOLS_EDITORS__`, and `received-clipboard.html`, the HTML the paste event delivered.

`verify` also writes `verify.json`, `rooster.log`, and a build log per commit.

| Verdict | Meaning                                                                                                                                 | `run` exit code |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| pass    | The check ran and every expected value matched.                                                                                         | 0               |
| fail    | The check ran and a value was wrong or missing.                                                                                         | 1               |
| blocked | The run couldn't validly happen: the build, browser, or clipboard failed, the wrong build was served, or the paste took the wrong path. | 2               |

| Outcome      | Meaning                                                               | `verify` exit code |
| ------------ | --------------------------------------------------------------------- | ------------------ |
| verified     | The base fails for the case's named reason, and the candidate passes. | 0                  |
| not fixed    | The candidate fails.                                                  | 1                  |
| inconclusive | Anything else, including a blocked run or a base that passes too.     | 2                  |

Missing or malformed output is never a pass.

## Paste modes

Only `browser` mode (Ctrl+V with the clipboard) proves the user path. `synthetic-event` dispatches a `paste` event from script. Every result records its mode.

## Cases

There's one case so far: `cases/word-online-table-padding/` (#3485). `case.js` holds the steps and checks. `fixture.html` mirrors the HTML from the public test and is deliberately left unformatted.
