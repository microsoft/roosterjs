# Repository patterns and reuse map

Read the relevant sections before implementation or review, as directed by
[AGENTS.md](../../AGENTS.md). This reference owns technical patterns and source
navigation, not workflow policy or validation command requirements.

This is a representative source-backed survey, not an exhaustive audit or a frozen
API catalog. Paths below are repository-relative. Re-read sources at the reviewed
revision; line numbers are navigation hints and will drift.

## Package ownership

| Surface                            | Responsibility and review boundary                                                                                                        |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `roosterjs-content-model-types`    | Shared model, format, context, editor, and plugin contracts; preserve discriminated unions and readonly/mutable intent.                   |
| `roosterjs-content-model-dom`      | DOM/model conversion, creators, selection, mutation, normalization, shared DOM utilities, and low-level model editing.                    |
| `roosterjs-content-model-core`     | Editor transactions, model/selection caches, undo, native events, and paste orchestration.                                                |
| `roosterjs-content-model-api`      | Editor-facing editing/formatting operations and their model operations; compose shared helpers instead of rebuilding editor transactions. |
| `roosterjs-content-model-plugins`  | Built-in behaviors and source-specific paste processing; extend editor events and conversion hooks.                                       |
| `roosterjs-content-model-markdown` | Markdown conversion and integration; reuse model merging and editor transactions.                                                         |
| `roosterjs-react`                  | React UI, localization, and UI/plugin integration; do not move React dependencies into framework-independent packages.                    |
| `roosterjs-editor-adapter`         | Legacy/current API and event/selection translation; compatibility code is not a template for new model APIs.                              |
| `roosterjs-color-utils`            | Shared color transformations; inspect this package and DOM color utilities before duplicating color logic.                                |
| `roosterjs`                        | Facade/editor assembly and default plugin wiring.                                                                                         |
| `demo`, `tools`, `.github`         | Demo integration, monorepo build/test tooling, and automation; distinct from runtime editor code.                                         |

Entry-point evidence: `packages\roosterjs\lib\createEditor.ts:1-40`,
`packages\roosterjs-content-model-dom\lib\index.ts:1-99`,
`packages\roosterjs-editor-adapter\lib\editor\EditorAdapter.ts:1-90`,
`packages\roosterjs-color-utils\lib\index.ts:1`, and the transaction, UI, and paste
examples below. Check actual package manifests and `lib\index.ts` exports before
proposing a cross-package dependency. The existing dependency checker starts at
package entry points and permits declared dependencies and explicit exceptions:
`tools\buildTools\checkDependency.js:84-107`.

## Required behavior versus conventions

### Editing transactions and selection

The `formatContentModel` callback's result controls whether the modified model is
written back. The transaction handles undo nesting, images, selection, pending
formatting, and change events. A seemingly equivalent direct DOM write or a false
callback result after model mutation can bypass those behaviors.

Evidence:
`packages\roosterjs-content-model-core\lib\coreApi\formatContentModel\formatContentModel.ts:30-120`.

Prefer the existing formatting wrappers when their selection contract matches.
For example, `formatParagraphWithContentModel` splits at selected breaks, requests
mutable paragraphs, preserves pending format, and reports whether a paragraph was
formatted:
`packages\roosterjs-content-model-api\lib\publicApi\utils\formatParagraphWithContentModel.ts:11-35`.
`apiName` is the established logging convention, not a substitute for correctness.
Follow the shared policy's UI/API input-validation boundary.

### Ownership, mutation, and caches

Use the appropriate mutable selection overload or mutation helper for existing
readonly model objects. `mutateBlock` returns the same object and clears its
cached element, table-row caches, or list-level caches as applicable; it does not
clone a tree. `mutateSegments` also checks membership in the owning paragraph.

Evidence:
`packages\roosterjs-content-model-dom\lib\modelApi\common\mutate.ts:14-65` and
`packages\roosterjs-content-model-dom\lib\modelApi\selection\collectSelections.ts:32-84`.

Newly created mutable models do not require meaningless calls to mutation helpers.
When changing structure, verify that the insertion path, paragraph, marker, and
relevant table context still describe the resulting model. Prefer
`getClosestAncestorBlockGroupIndex` to another ancestor loop; its path runs from
nearest ancestor toward the root, and its stop types encode boundaries such as
table cells:
`packages\roosterjs-content-model-dom\lib\modelApi\editing\getClosestAncestorBlockGroupIndex.ts:8-38`.

### Construction and normalization

Use creators rather than hand-copying model defaults. For example, `createListItem`
creates an unselected format holder and clones level definitions through
`createListLevel`; copying an existing item's fields indiscriminately may retain
state that creation intentionally omits:
`packages\roosterjs-content-model-dom\lib\modelApi\creators\createListItem.ts:14-31`.

Reuse `normalizeContentModel` when its contract fits: it unwraps level-less list
items, normalizes paragraphs, recurses into table cells, and removes empty blocks.
It is not a repair mechanism for arbitrary invalid insertion paths:
`packages\roosterjs-content-model-dom\lib\modelApi\common\normalizeContentModel.ts:8-47`.

### Format changes

Format fields have shared types plus parser/applier registration; inspect the
relevant category as well as the handler. `defaultFormatHandlerMap` is already
typed over every `FormatKey`, so do not propose a second untyped registry or a
lint rule that merely repeats that compile-time check.

Evidence:
`packages\roosterjs-content-model-types\lib\contentModel\format\FormatHandlerTypeMap.ts:43-45` and
`packages\roosterjs-content-model-dom\lib\formatHandlers\defaultFormatHandlers.ts:57-95`.

For a new segment-format property, update `EmptySegmentFormat`. Its keys filter
selection-marker formatting, and its values reset pending formatting during
paste. Missing this integration can drop a new field or leave stale formatting:

-   `packages\roosterjs-content-model-dom\lib\constants\EmptySegmentFormat.ts:6-19`
-   `packages\roosterjs-content-model-dom\lib\modelApi\creators\createSelectionMarker.ts:12-29`
-   `packages\roosterjs-content-model-core\lib\command\paste\mergePasteContent.ts:76-83`

### Plugins, events, and owned UI

Use `onPluginEvent` for events already represented by `PluginEvent`. The dispatcher
supports `willHandleEventExclusively` for non-broadcast events; ad hoc competing
listeners or recursive event dispatch may change which plugins execute:
`packages\roosterjs-content-model-core\lib\coreApi\triggerEvent\triggerEvent.ts:23-45`.
Forwarding to a separately owned child plugin is not recursion by itself; the
emoji plugin deliberately delegates events, exclusivity, and lifecycle:
`packages\roosterjs-react\lib\emoji\plugin\createEmojiPlugin.ts:59-85`.

For extra editor-root DOM events, use `attachDomEvent` and release its returned
disposer. Do not introduce direct document listeners. Legitimate external UI or
scroll-container listeners still need matching cleanup; do not ban all DOM access
in plugins.

Evidence:
`packages\roosterjs-content-model-core\lib\coreApi\attachDomEvent\attachDomEvent.ts:12-42` and
`packages\roosterjs-content-model-plugins\lib\tableEdit\TableEditPlugin.ts:51-85`.
Check initialization/disposal ownership and asynchronous callbacks rather than
requiring every synchronous method to add a redundant null guard.

### Paste and Markdown

Extend the conversion pipeline instead of implementing another paste engine.
`addParser` appends a parser in a category, `setProcessor` replaces a processor
entry, and `chainSanitizerCallback` composes filtering without bypassing the
earlier rejection. These are different contracts, not interchangeable helpers.

Evidence:
`packages\roosterjs-content-model-plugins\lib\paste\utils\addParser.ts:11-24`,
`packages\roosterjs-content-model-plugins\lib\paste\utils\setProcessor.ts:6-16`,
`packages\roosterjs-content-model-plugins\lib\paste\utils\chainSanitizerCallback.ts:10-36`,
and `packages\roosterjs-content-model-plugins\lib\paste\PastePlugin.ts:149-185`.

Core paste converts to a model, passes merge options, uses `mergeModel` unless a
custom merge is supplied, and records the paste transaction:
`packages\roosterjs-content-model-core\lib\command\paste\mergePasteContent.ts:65-93`.
Markdown integration clones the saved pre-paste model, merges, and uses a named
transaction with conditional snapshot behavior:
`packages\roosterjs-content-model-markdown\lib\plugins\MarkdownPastePlugin.ts:102-135`.
Do not generalize that specific snapshot policy to all plugins.

### UI, localization, and intentional style exceptions

Reuse typed `LocalizedStrings` and `getLocalizedString`, which accepts literal or
function-valued localized strings and a default:
`packages\roosterjs-react\lib\common\utils\getLocalizedString.ts:10-24`.
Optional demo plugins have construction and option-state/UI integration; inspect
the affected wiring rather than assuming a new export alone exposes the feature.
Example: `demo\scripts\controlsV2\mainPane\MainPane.tsx:574-620`.

Read configuration before raising style findings. Type-only imports and named
exports are enforced, but color-utils permits default exports. Global
`window`/`document` restrictions have adapter and React exceptions. `eqeqeq` is
disabled; do not demand an unrelated equality-style migration.
Evidence: `.eslintrc.js:34`, `.eslintrc.js:67`, `.eslintrc.js:149-182`.

## Reuse search starting points

These are directories to investigate, not permission to import private internals
across packages. Verify current exports and signatures before recommending reuse.

| New responsibility                                | Search existing code first                                                                                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Construct a model node                            | DOM `lib\modelApi\creators`: `createParagraph`, `createSelectionMarker`, `createListItem`, `createTable`, `createTableCell`.                                 |
| Find selected content                             | DOM `lib\modelApi\selection`: `iterateSelections`, `getSelectedParagraphs`, `getSelectedSegmentsAndParagraphs` in `collectSelections.ts`.                    |
| Change an existing block/segment                  | DOM `lib\modelApi\common\mutate.ts`: `mutateBlock`, `mutateSegment`, `mutateSegments`.                                                                       |
| Insert/delete/merge structured content            | DOM `lib\modelApi\editing`: `mergeModel`, `deleteSelection`, `getClosestAncestorBlockGroupIndex`; inspect options and context effects.                       |
| Append content or normalize                       | DOM `lib\modelApi\common`: `addBlock`, `addSegment`, `addTextSegment`, `normalizeContentModel`.                                                              |
| Format selected paragraphs/segments/images/tables | API `lib\publicApi\utils`: `formatParagraphWithContentModel`, `formatSegmentWithContentModel`, `formatImageWithContentModel`, `formatTableWithContentModel`. |
| Edit lists/tables                                 | API `lib\modelApi\list` and `lib\modelApi\table`; DOM list/table helpers; public list/table APIs.                                                            |
| Convert or sanitize pasted HTML                   | Core paste orchestration; plugins `lib\paste\utils`; `lib\pluginUtils\Sanitizers\DefaultSanitizers.ts`.                                                      |
| Convert DOM/model                                 | DOM `lib\domToModel`, `lib\modelToDom`, contexts, format handlers, and shared `lib\domUtils`.                                                                |
| Resolve UI strings or colors                      | React `getLocalizedString`; `roosterjs-color-utils`; DOM color utilities.                                                                                    |

## Tests and build facts

Tests live under each package's `test` directory and commonly assert concrete
model structure and formatting using creators. Existing spies and DOM fixtures
are examples, not proof that a spy-only assertion or layout-dependent test is
appropriate for new logic.

Fast Karma tests use transpilation without type checking
(`karma.fast.conf.js:29-39`); `yarn buildtest` separately compiles test sources
(`tools\buildTools\buildTest.js:6-16`). Production compilation uses
`packages\tsconfig.json`; test compilation uses `packages\tsconfig.test.json`.
See [AGENTS.md](../../AGENTS.md) for required validation commands and the
[review policy](review-policy.md) for review validation.

`yarn normalize` writes distribution package manifests, not source barrel files:
`tools\buildTools\normalize.js:30-72`. Review new public exports in source
`lib\index.ts` explicitly. Build/version groups are centralized in
`tools\buildTools\common.js:137-197`; do not infer a version bump from every
non-package change.
