# RoosterJS review policy

Before any review, read the repository root [AGENTS.md](../../AGENTS.md) for shared
policy, scope approval, implementation safeguards, and validation commands. This
file owns review-specific requirements. For scope resolution and reuse
investigation, use the [pr-review skill](../../.claude/skills/pr-review/SKILL.md).
Read the relevant sections of [repository patterns](repository-patterns.md) and
verify supporting sources at the reviewed revision.

### Review order

1. First inspect changed code for code smells, anti-patterns, and bad practices.
2. Then check correctness, edge cases, regressions, API compatibility, and test coverage.
3. Read surrounding code, relevant types, callers, and tests before reporting a finding. Reuse repository conventions and existing helpers as the baseline.

### Code smells, anti-patterns, and bad practices

Look for:

-   Duplicated logic or new implementations of behavior already provided by shared helpers.
-   Unnecessary complexity: deeply nested branches, oversized functions, redundant state, and abstractions that obscure behavior.
-   Weak typing: unnecessary casts, `any`, double casts, suppressed diagnostics, and missing discriminated-union narrowing.
-   Hidden failures: swallowed exceptions, broad catches, silent defaults, and success-shaped fallbacks that conceal errors or invalid input.
-   Unsafe mutation, stale caches, inconsistent state, and violations of readonly or ownership contracts.
-   Missing cleanup for event listeners, timers, subscriptions, or other resources.
-   Unnecessary work in typing, selection, DOM conversion, or other frequently executed paths.
-   RoosterJS architecture violations, especially direct editor DOM changes from APIs or plugins instead of edits through the Content Model.

Treat these as investigation prompts, not automatic findings. Explain the concrete consequence in the changed code; do not request speculative refactors or preference-based cleanup.

### Plugin events and DOM listeners

-   Check whether a DOM event listener duplicates an event already exposed through `PluginEvent`. Handle covered events through `onPluginEvent` instead.
-   Look for calls to `onPluginEvent` from within `onPluginEvent`, including indirect calls that cause recursive event handling.
-   Do not attach event listeners directly to `document`. Use `attachDomEvent` for DOM events not covered by `PluginEvent`, and clean up the returned disposer.
-   When plugins conflict over handling the same event, use `willHandleEventExclusively` to express exclusive handling rather than competing listeners or ad hoc coordination.

### Package boundaries and API responsibilities

-   Verify that new functions belong to the correct package based on their responsibilities and dependencies. Follow existing package boundaries and placement of similar functions.
-   Keep parameter validation out of editing APIs. Validate user input in the UI before invoking an API.

### Correctness and regression checks

-   Trace affected behavior through relevant callers and consumers, not just the changed lines.
-   Check empty content, collapsed and expanded selections, nested structures, and readonly versus mutable models where relevant.
-   Verify that public interfaces, format handling, selection behavior, undo/redo, and existing UX remain consistent when affected.
-   Check that tests exercise the changed behavior and meaningful failure cases rather than only implementation details.
-   Check that a change to what a user sees or does in an area with a [feature map](../../.claude/skills/verify-roosterjs/features/README.md) page updates that page and its rooster scenarios or samples in the same PR.
-   Check whether tests rely on DOM manipulation, browser layout, focus, selection, or timing in ways that can make them unstable in CI. Prefer deterministic Content Model tests when DOM behavior is not the subject of the test; when DOM interaction is necessary, verify isolation and cleanup.
-   Verify that tests invoke the intended function and assert its actual output and the expected Content Model changes, including relevant structure, formatting, and selection state. Assertions should fail if the function returns an incorrect result or leaves the model unchanged when a change is expected; spy calls alone do not prove correctness.
-   Check creator signatures and Content Model types before judging test fixtures. Runtime tests use transpilation without type-checking, so passing tests alone do not establish type safety.
-   Follow the validation section of [AGENTS.md](../../AGENTS.md). If running
    checks, distinguish runtime tests from test compilation and run them against
    the reviewed revision, not an unrelated current checkout.

### Reporting findings

-   Report actionable problems introduced or worsened by the change. Do not flag unrelated pre-existing issues.
-   When a verified pre-existing problem is related to the PR but was not introduced or worsened by it, open a separate GitHub issue instead of asking the author to fix it in the PR or treating it as a blocking review finding.
-   Before opening an issue, search for an existing issue describing the same problem and reuse it to avoid duplicates. Include the code evidence, triggering scenario, concrete impact, and a link to the PR in new issues; link the new or existing issue in the review as a non-blocking follow-up.
-   Prioritize correctness and maintainability risks over cosmetic style. Respect intentional behavior changes supported by the requirements.
-   For each finding, identify the affected location, describe the triggering scenario and concrete impact, and suggest a focused correction.
-   For each potential regression reported, include reproducible steps as a numbered list, specifying any required setup or input, the actions to perform, and the expected versus actual behavior. State whether the steps were verified by execution or derived from code analysis.
-   Ground findings in code evidence. Verify assumptions against callers, types, and tests; omit speculative findings when the evidence does not establish a problem.
-   Keep each comment focused on one distinct issue, avoid duplicates, and order findings by severity.
-   If no actionable issues are found, say so without inventing findings. State validation gaps when relevant.
