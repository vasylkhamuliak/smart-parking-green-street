---
name: prototype
description: Compare working alternatives in the real app for a requested prototype or unresolved design choice. Skip single fixes and reviews.
---

# Comparing alternatives

Use [natural-ui](../natural-ui/SKILL.md) and the [gates](../../../docs/ai/workflow.md#gates).
Use sketches for a concept request. For interaction comparisons, use the actual screen and components.

1. Name the decision, task, neighboring controls and success condition. Compare two or three distinct answers
   to the same question. Name the layout, density, interaction or motion difference. Merge variants that only change copy or tint.
2. Keep the same fictional data, selection, time, language, theme and starting state. For maps use the
   [shared yard](../natural-ui/references/yard.md). Use the project's tokens and working controls in every option.
3. Show one option at full size at a time. Switch instantly without losing the task state. Keep any switch local
   to development and clear of the actions. For a requested live picker use the [keyboard and replay behavior](PICKER.md#behavior-contract)
   only for the temporary controls. Ignore shortcuts while typing. Keep exploration out of production builds.
4. Try each path, including keyboard input and reduced motion. Verify the console is clean and follow
   [visual acceptance](../playwright-check/SKILL.md#visual-acceptance). Give the location and switching instructions.
   For each option state who benefits, the tap count and the cost. Wait for the owner's choice.
5. For another round vary the named choice. Integrate only the requested winner, remove temporary controls
   and check the real route again. Record the decision at its actual scope. A component choice applies to that component.

[MIT license](LICENSE) · [Upstream examples and documentation](https://aiforui.dev/skills/prototype)
