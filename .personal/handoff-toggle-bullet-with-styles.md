# Handoff: separate styled-bullet API

## Status

Implementation and validation are complete. All changes remain uncommitted on
`u/juliaroldi/bullet-styles`. No commits, pushes, or PRs were created.
The user requested this handoff, not further implementation.

The branch already contained bullet-style functionality before this session.
Preserve that baseline and any subsequent user edits.

## Explicitly approved design

-   Add `toggleBulletWithStyles(editor, style, removeMargins = false)`.
-   Within one `formatContentModel` transaction:
    1. Call `setListType(model, 'UL', removeMargins, false)` to ensure bullets exist.
    2. Call the existing `setModelListStyle(model, style)` unchanged.
-   Style only the **first selected list thread**, at that item's level. Unselected
    items belonging to that thread are also styled.
-   Other selected blocks are still created/converted into bullets, but other
    threads and independently selected deeper levels are not separately styled.
    The user explicitly chose this behavior over styling every selected thread.
-   Repeated style application must not toggle bullets off.
-   Restore `toggleBullet(editor, removeMargins = false)` to toggle-only behavior,
    removing its third `style` argument.
-   Migrate the demo style picker and relevant tests; export the new API.

Do not broaden `setModelListStyle` to all-selected behavior without new approval.

## Implementation

-   [New public API](../packages/roosterjs-content-model-api/lib/publicApi/list/toggleBulletWithStyles.ts):
    focuses once, ensures the list, styles the first thread, and returns whether
    either operation changed the model. Preserves pending formatting when list
    structure changes.
-   [List-type helper](../packages/roosterjs-content-model-api/lib/modelApi/list/setListType.ts):
    added fourth parameter `toggle = true`. In non-toggling mode, selections already
    in the expected list type return false before splitting paragraphs or normalizing.
    A shared private predicate avoids duplicating the type check. Existing default
    behavior is preserved.
-   [Ordinary toggle](../packages/roosterjs-content-model-api/lib/publicApi/list/toggleBullet.ts):
    removed the style argument and duplicated thread/style traversal.
-   [API exports](../packages/roosterjs-content-model-api/lib/index.ts):
    exports the new function. The facade already re-exports this package.
-   [Demo style picker](../demo/scripts/controlsV2/demoButtons/setBulletedListStyleButton.ts):
    both predefined and custom bullets call the new API.
-   [List-type regression tests](../packages/roosterjs-content-model-api/test/modelApi/list/setListTypeTest.ts):
    cover non-toggling preservation of nested lists and BR structure, plus list
    creation at an empty caret.
-   [Styled-bullet tests](../packages/roosterjs-content-model-api/test/publicApi/list/toggleBulletWithStylesTest.ts):
    renamed from `toggleBulletWithStyleTest.ts`, migrated to the new API, and
    updated for explicitly approved first-thread-only behavior. Tests assert
    formatter results and actual model/metadata changes, not just spy calls.

The old singular-name test file is deleted; the new API and renamed test file are
untracked. Include both new files when eventually staging changes.
`git diff --stat` alone omits these untracked additions.

`toggleBulletTest.ts` was briefly adjusted during the first refactor, then restored
to its baseline expectation when the API split restored the original call shape.
It has no net diff.

## Validation completed successfully

### Runtime tests

```text
yarn test:fast --testPathPattern="setListTypeTest|toggleBullet.*Test|toggleNumberingTest|setModelListStyleTest|setListStyleTest"
```

Final result: **63 tests passed**.

The first non-toggling regression test was run before implementing the helper
option and failed for the intended reason: existing nested list structure was
outdented and its BR paragraph split. It passed after implementation.

### Test compilation

```text
yarn buildtest
```

Passed. Runtime tests use transpilation without type-checking, so this is a
separate check.

### Other checks

```text
yarn eslint
yarn b
yarn builddemo
git --no-pager diff --check
```

All passed. The demo build took approximately 221 seconds.
No full runtime suite was run.

### Browser verification

Used the already-running demo server at `http://localhost:3000/`.
No server was started or stopped by this session.
The existing server was identified as PID 35204 running `node tools/start.js`;
recheck ownership if needed rather than assuming that PID remains valid.

Current shared page:
`5b3cfce9-1186-4025-a6db-a16613cb7c14` (not visible).

Verified through the actual demo ribbon:

1. Restore this snapshot:
    - HTML: `<ul><li>first</li></ul><div><br></div><ul><li>second</li></ul>`
    - Selection: range, start `[0,0,0,0]`, end `[2,0,0,6]`, not reverted.
2. Select Paragraph > Set unordered list style > Square.
3. Before the API split, both lists became square.
4. After the split, only the first list became square; the second retained its
   original style. Repeating Square retained both lists and the same styles.
5. Starting with `<div>plain</div>` selected from `[0,0,0]` to `[0,0,5]`,
   Square created and styled a bullet list. One Undo restored the plain paragraph;
   Redo restored the styled list.
6. The ordinary Bulleted list command then removed the bullets as before.

The initially empty editor content and selection were restored after verification:

```json
{
    "html": "<div style=\"font-family: Calibri; font-size: 11pt; color: rgb(0, 0, 0);\"><br></div>",
    "additionalState": {},
    "isDarkMode": false,
    "selection": {
        "type": "range",
        "start": [0, 0],
        "end": [0, 0],
        "isReverted": false
    }
}
```

Main ribbon tab selected; side pane hidden. No editor options were changed.
Temporary before/after screenshots and the temporary state file were removed.

## Continuation constraints

-   Follow [AGENTS.md](../AGENTS.md) and current session instructions.
-   Use `yarn test:fast` for runtime tests; `yarn buildtest` for test compilation.
-   Ask for explicit scope approval before new implementation or behavior changes.
    The `roosterjs-grill-me` skill was used for this design.
-   Keep temporary artifacts under the repository-root `.personal` folder, local-only.
-   Preserve browser content/selection before any navigation or rebuild-triggering
    edits. Prefer the shared page and existing server.
-   No outstanding blockers or additional implementation tasks were identified.
