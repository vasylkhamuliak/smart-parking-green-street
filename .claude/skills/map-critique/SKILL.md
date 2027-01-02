---
name: map-critique
description: Review SPGS yard map screenshots, prototypes or implemented screens for legibility, parking state, wayfinding, distinctive character and touch interactions. Use for map critique and comparing directions. Skip unrelated UI and general code review.
---

# Yard map review

Read the [map rules](../natural-ui/SKILL.md#map-only). For a review, provide observations and suggestions.
If fixes are requested, repeat the relevant check after each change. Use fictional data.

## First impression

Inspect the screen before reading the author's explanation. Record what attracts attention,
where the entrance is, which space is confirmed free by the latest observation, and where
users can end a parking session. Compare this with the example data.
Do not attribute your first impression to real users.

## Scenarios

Use the [same yard](../natural-ui/references/yard.md) when comparing designs.
For a local fix, select only relevant scenarios.

| Check | Success criterion |
| --- | --- |
| Remove color | A recently confirmed free zone can be distinguished from an unconfirmed zone without a color legend. |
| Open a panel near the edge | The selected zone, status and action remain visible. Closing preserves context and restores focus. |
| Tap two adjacent cars | Selection is unambiguous. A list or zoom helps identify a car in a dense group. |
| Start and end a parking session | Each action has a visible result. Repeated taps while waiting do not duplicate requests. Errors do not look like success. |
| Test without gestures | The same statuses, timestamps and actions are available using the keyboard and a text list. Focus is visible. |
| Increase text size to 200% | Labels and actions remain accessible. The bottom panel scrolls independently of the map. |
| Block the exit, if supported | The obstructing car is identifiable. An unknown owner has no fictitious contact button. |

Use the widths and captures from [visual acceptance](../playwright-check/SKILL.md#visual-acceptance). Check grayscale on the same images.
For mobile interaction, separately report results from a device. A screenshot confirms only visible details.
If only a description is available, identify risks and propose a test. Do not present assumptions as observed defects.

## Visual critique

Hide the product name and panels. Which details still help identify the yard and navigate it?
Compare silhouettes, scale, route contrast, building rhythm and label legibility.
Name one detail to preserve. Identify anything that distracts from the action.
For a deeper evaluation, apply relevant criteria from [Impeccable](references/critique-rubric.md).

## Report

Lead with the most important error or strength. Address misleading states and inaccessible actions first,
then navigation, then aesthetics. For each issue, describe the screen state, concrete evidence,
impact, smallest fix and verification method. Distinguish subjective preferences.
Explain each option's tradeoffs. Finish by listing what remains unverified.
