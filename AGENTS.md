# RoosterJS - Shared AI Guide

This file is the authoritative repository policy for AI-assisted work. Agent
definitions, tool entry points, and skills must follow it rather than duplicate
or override its rules. Referenced documentation supplies task-specific detail;
read it when the triggers below apply. Current source and configuration determine
API signatures and command behavior; report discrepancies in documentation.

## Repository and reference routing

RoosterJS is Microsoft's MIT-licensed, framework-independent TypeScript rich-text
editor. Editing flows through the Content Model between the DOM and editor APIs.
Packages live under `packages/` and share the build in `tools/build.js`. Use Yarn
and Node.js v20+.

-   `roosterjs`: facade and default editor assembly.
-   `roosterjs-content-model-types`: shared model, format, editor, and plugin contracts.
-   `roosterjs-content-model-dom`: DOM/model conversion and shared model helpers.
-   `roosterjs-content-model-core`: transactions, selection, undo, and editor infrastructure.
-   `roosterjs-content-model-api`: editing and formatting APIs.
-   `roosterjs-content-model-plugins`: built-in behaviors and paste processing.
-   `roosterjs-content-model-markdown`: Markdown conversion and integration.
-   `roosterjs-react`: React UI and localization.
-   `roosterjs-editor-adapter`: legacy/current compatibility.
-   `roosterjs-color-utils`: shared color transformations.

Read these references explicitly; links do not imply automatic loading:

-   Before changing model structure or formats, read the relevant sections of
    [Content Model architecture](docs/ai/content-model.md), then the actual types
    in `packages/roosterjs-content-model-types/lib/`.
-   Before implementation or review, read the relevant sections of
    [repository patterns and reuse](docs/ai/repository-patterns.md). Verify current
    exports, signatures, callers, and tests before using a helper.
-   For any review, read and apply the [review policy](docs/ai/review-policy.md).
    The `pr-review` skill supplies scope resolution and reuse investigation.

## Scope and approval

-   Make changes only within the scope explicitly requested and confirmed by the
    user. Investigation, explanation, review, and suggestions are read-only tasks.
-   Before implementation, summarize the proposed changes, intended behavior, and
    acceptance criteria, then obtain explicit approval with an available
    questioning tool (or chat if none is available). Wait for confirmation;
    acknowledgment of the problem is not approval. Do not ask again when the user
    has already approved that exact plan.
-   When no person can answer during the run, such as the Copilot cloud agent
    working from an assigned issue, do not stop for approval: the issue and any
    `@copilot` comments are the confirmed request. State the scope, assumptions,
    and acceptance criteria at the top of the pull request, and raise anything
    outside them there. If an additional change is necessary to proceed, make
    the smallest one and explain the dependency there too, where review
    approves it. If the scope is unclear, finish what you can check, such as a
    reproduction, and keep the pull request a draft with questions instead of a
    fix.
-   Do not implement unsolicited fixes, refactors, cleanups, optimizations, or
    behavior changes. Suggest separate follow-ups. If an additional change is
    necessary to proceed, explain the dependency and obtain approval first.
-   Keep tests and documentation within the approved scope. Do not rewrite tests
    to legitimize unapproved behavior or fix unrelated validation failures.
-   Preserve existing user changes. Before finishing, review the diff against the
    approved scope and remove only your own unapproved changes.

## Architecture and implementation safeguards

-   Edit editor content through the Content Model, not direct editor DOM writes
    from APIs or plugins. DOM access for conversion and owned UI is not forbidden.
-   Keep styling conversion in format parsers and handlers. Structural renderers
    such as `handleList` own structure and orchestration, not property-specific
    CSS fixes; delegate styling through `applyFormat`.
-   Before a styling change, trace parsing -> model format -> rendering. Preserve
    supported styling through round trips, respecting inheritance, defaults, and
    intentional normalization. Equivalent styling need not have identical HTML.
-   Search for existing helpers before adding logic. Respect package ownership
    and public exports; do not import private internals across packages.
-   Validate user input in the UI, not editing APIs.
-   Respect readonly/mutable contracts and cache invalidation. Narrow
    discriminated unions before accessing variant-specific properties.
-   Do not hide typing problems with `any`, double casts, `@ts-ignore`, or weaker
    assertions. Do not conceal failures with swallowed exceptions or silent,
    success-shaped fallbacks.
-   Use `onPluginEvent` for covered events, and `willHandleEventExclusively` for
    conflicting handlers where applicable. Do not recursively dispatch the same
    handler or attach listeners directly to `document`. For additional
    editor-root events, use `attachDomEvent` and release its disposer. Clean up
    owned UI listeners, timers, subscriptions, and asynchronous resources.

## Implementation and test workflow

1. Read the owning code, relevant types, existing callers, and nearby tests.
2. Confirm scope and define a focused scenario checklist: starting content and
   settings, inputs/actions, and observable expected results. Include the
   requested goal or original reproduction, relevant edge cases, and nearby
   behavior that must remain unchanged.
3. For bugs, add a failing regression test when feasible and demonstrate that it
   fails for the intended reason before the fix.
4. Implement only the approved scope. For styling fixes, cover parsing,
   rendering, and round-trip preservation, including relevant defaults or
   inheritance.
5. After the final edit, validate the scenarios with focused automated tests and
   manual checks where necessary. Rerun affected checks after further edits;
   earlier results do not validate later changes.
6. Report scenario outcomes as passed, failed, or not run, with evidence or a
   specific blocker. Build and lint success alone do not prove the goal.

Permanent tests belong in `packages/<package-name>/test/`, mirroring the source
path. End-to-end paste tests belong in
`packages/roosterjs-content-model-plugins/test/paste/`.

Before writing fixtures, read the API and every creator signature used. Reuse
existing creators and fixture patterns rather than guessing defaults or parameter
order. For example, `createTable(rowCount, format?)` creates rows without cells;
its second argument is not a column count.

Assert actual results and relevant model structure, formatting, and selection;
spy calls alone do not establish correctness. Prefer deterministic model tests
unless DOM behavior is the subject; isolate and clean up necessary DOM fixtures.

## Editor behavior and the feature map

For any bug, fix, or feature that changes what a user sees or does in the
editor, start from the
[`verify-roosterjs` skill](.claude/skills/verify-roosterjs/SKILL.md): its
[feature map](.claude/skills/verify-roosterjs/features/README.md) says what
correct looks like, and `yarn rooster` drives the demo in a real browser on
exact commits.

-   Bugs: reproduce first, then show it. Reproduce the bug the way a user would
    before you change code, even where the map has no page yet. Work from the
    report's words and screenshots; a sample file from the reporter helps, but
    do not require one. Attach screenshots or a short video of the bug and of
    the fix to the PR, never commit them, and include the rest of
    [The PR for a bug](.claude/skills/verify-roosterjs/SKILL.md#the-pr-for-a-bug).
    If you cannot reproduce the bug, or `yarn rooster` reports blocked, say so
    in the PR, with what you tried.
-   Behavior changes, new features included: update the area's map page and its
    `yarn rooster` scenarios or samples in the same PR.
    [Where a new behavior goes](.claude/skills/verify-roosterjs/features/README.md#where-a-new-behavior-goes)
    says which page.

## Validation commands

-   Runtime tests: `yarn test:fast`. Narrow with
    `--testPathPattern=<regex>` and/or `--testNamePattern=<regex>`.
-   Use `yarn test:safari` only when real Safari coverage is required. It requires
    macOS, Safari's **Allow Remote Automation**, and `safaridriver --enable`.
    Both runners use `karma.fast.conf.js` and accept the filters above.
-   On a GitHub Actions runner, which has no display, run `yarn test:fast` under
    `xvfb-run -a`: Karma opens a real Chrome.
-   Never use `yarn test`, direct `karma start`, or other runtime test variants
    locally.
-   Before finishing a code change, run `yarn eslint`, the relevant
    `yarn test:fast` tests, and `yarn b`.
-   If tests changed, also run `yarn buildtest`. Fast runtime tests transpile
    without type-checking; `yarn b` compiles production `lib/` code only.
    `yarn buildtest` compiles tests with `packages/tsconfig.test.json`; it is not a
    runtime test runner.
-   Before pushing code, run `yarn eslint`, `yarn test:fast`, and `yarn b`.
-   Documentation-only changes need link, accuracy, and scope checks, not code
    builds or runtime tests. Read-only reviews follow the review policy.
-   Report runtime tests, test compilation, lint, build, and scenario outcomes
    separately. Never claim a check passed unless it ran successfully; identify
    blockers and unrelated failures without expanding scope.

Other commands (see `package.json` for the exact task sequence):

-   `yarn b`: clean, normalize distribution manifests, and compile CommonJS.
-   `yarn build`: clean, dependency checks, normalization, lint, CommonJS,
    declarations, production packaging, and demo build.
-   `yarn build:ci`: full build, including AMD/MJS, test compilation, packaging,
    demo, and documentation. Run runtime tests separately.
-   `yarn normalize`: write distribution package manifests; it does not generate
    source `lib/index.ts` barrels.
-   `yarn builddemo`: build the demo site.

## Temporary artifacts and contributions

-   Use the repository-root `.personal` directory for temporary files, ad hoc
    reproductions, screenshots, images, and testing artifacts. Create it if
    needed. These files are local-only and must not be committed.
-   Use concise, imperative commit subjects that name the surface area, such as
    `[Table] Add ...` or `Fix ...`. Reference issues/PRs when relevant and split
    larger efforts into coherent commits.
-   Open PRs against `master` unless the user requests another base.

## Iteration report

Report a concise summary and relevant code example (or state no code changed),
every changed file with a Markdown link, and validation results. Include scenario
outcomes separately from tooling checks and state what remains unverified. Do
not claim completion while the requested goal or relevant regressions remain
unverified.
