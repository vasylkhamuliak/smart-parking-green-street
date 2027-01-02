---
name: spec
description: Write or update a short spec for a feature, new screen, module, route, table, permission or save format. Use the screen brief for new or moved actions. Also use when planning or reading docs/specs. Skip Small work.
---

# Feature spec

Check existing [specs](../../../docs/specs/), [decisions](../../../docs/ideas/parking-map.md) and the [roadmap](../../../docs/roadmap.html).
Update one English `docs/specs/<slug>.md` per feature. Use fictional data. In Orca link to it from the current task.
Follow the [gates](../../../docs/ai/workflow.md#gates). Keep the spec about one screen long.

Start in `draft`. Follow the gates for owner agreement and reporting **Left out**. For a change without a full spec,
put the applicable sections in the plan. Reopen the acceptance table after context compaction.
Record each decision with its reason. Use [feature-test](../feature-test/SKILL.md) for API checks and
[test-edge-cases](../test-edge-cases/SKILL.md) for failures.

## Template

```markdown
# <Feature>
Status: draft | agreed | in progress | done
Date: YYYY-MM-DD

## Problem
The owner's goal in one or two sentences.

## Behavior
Number each action, visible outcome and failure path by role.

## Screen brief
Up to eight lines for UI work. Omit for work without a screen.
- Who, job, frequency and starting point. Mark assumptions.
- Main path and total taps on phone and clicks on laptop, including confirmation. Count typing and scrolling separately.
- Expected next tasks. Mark each supported, left out with a reason, or an open question.
- Each action, where it lives and why. What changes on a phone?
- Relevant loading, empty, no match, long list, denied, dirty, pending, failure, retry and success states.

## Data and access
Format, compatibility with saved yards and who can read or write.

## Acceptance table
One row per behavior, screen job and applicable gate. Link the check or image and record the observed outcome.

| Line | How checked | Result | Evidence |
| --- | --- | --- | --- |
| <number and expected outcome> | <test or manual steps> | <pending, pass, fail or owner waiver> | <path or decision> |

## Left out
Expected tasks outside this change and why.

## Decisions
## Open questions
```

## Example screen brief (fictional)

- An application administrator corrects an account name in Users about once a week, among some 200 accounts (assumed).
- On phone and laptop type part of the name or sign-in in the search, choose Edit, replace the name, then Save.
  Three taps or clicks with the search field, plus typing twice.
- Edit sits beside the name to identify the target. Save and Cancel stay with the fields. On phones actions move below the name.
- Keep the sign-in visible for duplicate names. Keep drafts on failure, block repeat saves and focus the updated row on success.
- Next: correct another account with the search kept (supported), or see which yards this person runs (open question).
  Role changes are left out because they require the operator.
