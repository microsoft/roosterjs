---
name: roosterjs-grill-me
description: Stress-test a RoosterJS design, feature proposal, refactor, or bug-fix plan through evidence-based questioning before implementation. Use when asked to "grill me", "grill this design", "challenge this approach", or pressure-test a RoosterJS architecture decision.
---

# Grill Me: RoosterJS Design

Help the user turn a proposal into a defensible RoosterJS design. Challenge assumptions and expose failure modes through a focused interview, not a generic checklist or an unsolicited implementation.

## Interview rules

-   Read the applicable `AGENTS.md` instructions first.
-   Ask exactly one question per turn using `ask_user` when available. Do not hide several questions inside one prompt.
-   Prefer concrete choices, with a recommended option and its tradeoff when evidence supports one. Always leave room for the user's own answer.
-   Be direct about weaknesses in the design, but respectful toward the person. Challenge reasoning, not competence.
-   Before asking a question, investigate whether the repository can answer it. Ask the user about intent, requirements, and tradeoffs; resolve implementation facts from code and tests.
-   Label facts, assumptions, and unresolved decisions distinctly. Do not present an untested behavior or a hypothetical browser issue as established fact.
-   Pursue the consequences of an answer before switching topics. If an answer contradicts an earlier decision, surface the conflict and resolve it.
-   Prioritize risks that could change the architecture or observable behavior. Skip irrelevant topics rather than mechanically covering every item below.
-   Do not edit code, create planning files, commit, or open a PR during the interview unless explicitly requested.

## 1. Establish the design target

Use the proposal already in the conversation. If none exists, ask for the RoosterJS behavior or design decision the user wants challenged.

Identify the user-visible outcome, current behavior, constraints, and explicit non-goals. Do not demand all of them at once: investigate first, then ask about the highest-impact missing requirement.

For a bug, distinguish the reproduction from the proposed fix. For a feature, distinguish required behavior from a suggested implementation.

## 2. Build an evidence map

Trace the relevant path through the repository before questioning its design:

-   `packages/roosterjs-content-model-types/lib/`: model nodes, format parts, editor interfaces, contexts, and event contracts.
-   `packages/roosterjs-content-model-api/lib/`: public entry points, model operations, and existing formatting helpers.
-   `packages/roosterjs-content-model-core/lib/`: editor infrastructure, model lifecycle, selection, and undo integration.
-   `packages/roosterjs-content-model-dom/lib/`: DOM-to-model processors/parsers and model-to-DOM handlers/appliers.
-   `packages/roosterjs-content-model-plugins/lib/`: built-in interaction and paste behavior.
-   `packages/roosterjs/lib/`: facade integration when the public quick-start surface is affected.
-   Matching `test/` paths in affected packages: existing contracts and regression coverage.

Read only the surfaces relevant to the proposal. Look for an existing helper or analogous implementation before proposing a new abstraction. Verify actual dependency directions and public exports instead of inferring them from package names.

Keep a compact working record in the conversation:

-   Confirmed behavior, with links to source or tests.
-   Decisions made and the reason for each.
-   Open risks and the evidence or user decision needed to resolve them.

If evidence is unavailable, state the limitation and keep the affected conclusion provisional.

## 3. Question the highest-risk branch

Select one unresolved decision. Briefly explain the concrete failure mode, then ask one focused question that forces a meaningful choice. After the answer, check its implications against the code and earlier decisions.

Use the following RoosterJS lenses as prompts for investigation, not as a questionnaire to dump on the user.

### Ownership and public contracts

-   Which layer owns the behavior: public API, model helper, core infrastructure, DOM conversion, or plugin?
-   Does the proposal preserve the framework-independent core and existing dependency direction?
-   Can an existing helper express the operation without introducing a second implementation?
-   Is a new public type, option, event, or format part necessary? What is the behavior for existing callers that omit it?
-   Are defaults, exports, documentation, and affected consumers accounted for?

### Content Model invariants

-   Describe the exact before-and-after `BlockGroup -> Block -> Segment` structure.
-   Does the operation preserve valid nesting, selection markers, format holders, decorators, and supported mutability contracts?
-   Which node owns each format value, and what happens to inherited versus explicitly set formatting?
-   Are empty paragraphs, general blocks/segments, and entities preserved when traversing or splitting content?
-   Repeated operations must have intentional behavior: distinguish a toggle from an idempotent setter.

Editing operations belong in the Content Model. Reject direct editor DOM mutation as a shortcut in API or plugin editing logic; distinguish it from legitimate DOM conversion or UI-only work.

### Selection, editing, and undo

-   What is the result for a collapsed caret versus a range, including partially selected segments?
-   Where do the selection and pending format end up after the operation?
-   Are backward ranges, table/image selections, and boundaries between blocks relevant?
-   Does the proposal use the existing editing transaction and undo mechanisms? What should one undo and redo restore?
-   Could keyboard input, IME composition, plugin ordering, or reentrant events invalidate its assumptions?

### DOM conversion and persistence

-   Can the required semantics survive DOM-to-model-to-DOM conversion?
-   Does a new format require both parsing and application, including default-value handling?
-   Is equivalence semantic rather than a requirement for byte-identical HTML?
-   What happens to unsupported elements, entities, links, or custom metadata?
-   If the feature crosses clipboard, serialization, or Markdown boundaries, which representations must preserve it and which losses are intentional?

### Structural and browser edge cases

-   Check nested/mixed lists, numbering continuity, indentation, and list boundaries when applicable.
-   Check merged cells, spans, nested content, and multi-cell selection for table operations.
-   Check RTL text, mixed direction, whitespace, line breaks, inline formatting, and empty content where relevant.
-   Separate browser-normalized DOM behavior from model behavior. Identify which claims need real-browser evidence.
-   For visible behavior, use the shared demo page when available. Respect its content and options; get permission before destructive setup.

### Reliability, accessibility, and cost

-   Does the operation preserve editable content rather than silently dropping unsupported nodes?
-   Are plugin lifecycle, disposal, stale state, and event ordering handled?
-   For imported content or URLs, does the design preserve existing sanitization boundaries?
-   For user-facing interaction, are focus, keyboard access, and announcements consistent with existing patterns?
-   Is traversal or conversion cost reasonable for large documents, without repeated full-document work?
-   Define a measurable performance target only when performance is a requirement; do not invent one.

## 4. Turn decisions into falsifiable checks

For each consequential decision, identify an observable result that would prove it wrong. Prefer a small concrete example over a claim such as "selection should work."

Pin down:

-   Input HTML or model, initial selection, and operation.
-   Expected model structure and formatting.
-   Expected selection and undo/redo outcome.
-   Expected rendered or exported semantics when conversion matters.
-   The smallest test surface that owns that contract.

Keep unit tests under the affected package's `test/` directory, mirroring the source path. Paste regressions belong under `packages/roosterjs-content-model-plugins/test/paste/` when applicable.

If implementation is later requested, carry forward this verification plan:

```text
yarn test:fast --testPathPattern=<relevant-area>
yarn eslint
yarn b
```

Use `--testNamePattern=<regex>` when further narrowing is useful. Follow the validation commands in [AGENTS.md](../../../AGENTS.md), including the Safari exception when real Safari coverage is required. Browser checks supplement unit tests. Do not claim a planned check has passed.

## 5. Conclude when the design is actionable

Stop when the material branches are resolved, when the user asks to stop, or when progress needs evidence that is not available. Do not prolong the interview with speculative edge cases after the meaningful risks are covered.

Return a concise design recap:

1. **Outcome and scope:** required behavior and explicit non-goals.
2. **Chosen design:** owning layer, data flow, and reused abstractions.
3. **Contracts:** model invariants, selection, undo, conversion, and compatibility decisions.
4. **Alternatives rejected:** substantive tradeoffs, not strawman options.
5. **Verification:** concrete regression cases and any browser checks needed.
6. **Open blockers:** unresolved decisions or missing evidence; explicitly say when there are none.

Distinguish "ready to implement" from "implemented and verified." Offer the next step without taking it automatically.

## Example invocations

-   "Grill me on adding a new paragraph format to RoosterJS."
-   "Grill this design for preserving selection when merging table cells."
-   "Challenge my plan to fix nested-list paste without changing existing exports."
-   "Pressure-test whether this behavior belongs in a plugin or a model API."
