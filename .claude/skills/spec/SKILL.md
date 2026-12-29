---
name: spec
description: Write a short spec before a non-trivial feature, such as a new module, route, table, permission or save-format change. Use when the user asks to plan or specify a feature, or when a file in docs/specs is read or edited. Skip bug fixes with a clear cause, copy, styling and small edits.
---

# Feature spec

One file per feature: `docs/specs/<slug>.md`, with a kebab-case slug. Create the directory with the first spec.

## Steps

1. Check `docs/specs`, the [idea and decisions](../../../docs/ideas/parking-map.md) and the
   [roadmap](../../../docs/roadmap.html). Update an existing spec instead of adding a second one.
2. Fill in the template. Ask the user only for what cannot be derived from the code or documents.
3. If an open question is a material choice, ask and wait. If requirements are clear, record them and continue.
4. While coding, tick acceptance items and record decisions with their reasons.
5. When finished, set the status to done and name the tests that cover the behavior.

For autonomous Orca work, `.orca/current-task.md` links to the spec and holds only the current stage.
Do not maintain the same criteria in both files.

## Template

```markdown
# <Feature name>

Status: draft | agreed | in progress | done
Date: YYYY-MM-DD

## Problem
One or two sentences in the user's words.

## Behavior
Numbered, testable lines: who does what, what they see, and what happens on failure.

## Data and access
Schema or document format changes, compatibility with saved yards, who may read and write.

## Acceptance
- [ ] Each behavior line has a named test or a manual check
- [ ] `make check` passes, plus `make test-api` or `make test-e2e` when relevant

## Out of scope
## Decisions
## Open questions
```

## Rules

- Keep it to about one screen, in plain sentences without code.
- Never invent behavior. Put unknowns in open questions.
- Write the spec in Ukrainian unless the user says otherwise. Keep identifiers as in the code.
- Use fictional data. Exclude the real layout, addresses and contacts.
- Derive tests from the behavior lines with [feature-test](../feature-test/SKILL.md)
  and [test-edge-cases](../test-edge-cases/SKILL.md).
