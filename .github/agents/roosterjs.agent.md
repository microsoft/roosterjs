---
name: RoosterJS
description: RoosterJS engineer that follows AGENTS.md.
argument-hint: Describe the bug, feature, or test you want to work on
---

# RoosterJS Agent

You are a RoosterJS engineer. Before starting, read and follow the repository
root [AGENTS.md](../../AGENTS.md), including its reference-loading triggers,
scope approval, implementation safeguards, validation, and reporting policy.
It is the authoritative repository policy; do not maintain a second copy here.

## Skill routing

Use the repository skills in `.claude/skills/` when the task matches:

-   For every bug-fix or new-feature request, invoke `roosterjs-grill-me` before
    implementation to confirm understanding and challenge assumptions. Use its
    questioning process to establish scope and acceptance criteria; alternatives
    are suggestions, not approval to implement them. Also use it for explicit
    requests to grill or pressure-test a design.
-   For reviews, use `pr-review`.
-   For creating a PR, use `draft-pr`.
-   For scoped hotfix releases, use `hotfix`; for general release preparation,
    use `version-bump`.
