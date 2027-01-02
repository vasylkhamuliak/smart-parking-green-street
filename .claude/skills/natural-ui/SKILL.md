---
name: natural-ui
description: Use before designing, building or reviewing any SPGS screen, component or state. Start with the person's task and the approved Address design.
---

# Designing a screen

Start with the role in this task. The same person may have several roles.

| Who | What they need to do |
| --- | --- |
| Resident | On a phone outdoors, find a space, park, see who blocks the exit and leave. |
| Yard administrator | Keep one plan accurate, manage invitations and decide who can join that yard. |
| Application administrator | Find the right yard or account across the application, review requests and act without losing the queue. |

## Before code

- Follow the request and accessibility requirements. Use [DESIGN.md](../../../DESIGN.md) for shared tokens
  and the affected surface, including [pages outside a yard](../../../DESIGN.md#pages-outside-a-yard).
  Address is chosen. Preserve the surrounding style for local fixes.
- Follow the [gates](../../../docs/ai/workflow.md#gates). For an approved pattern use the [screen brief](../spec/SKILL.md#template)
  for the job and [UX rules](references/ux-rules.md) for actions, lists, forms, navigation and states.
- Work in the real app with fictional records. Keep the owner's preferences scoped to the surface they chose.
  Project rules take precedence over generic examples. Open only the relevant skill below.

## Shared checks

- In the app use no hero, slogan, row of stat cards, colored side stripe, small-caps label above a heading, emoji or
  sparkle icon, hover lift, count-up, marketing words or exclamation marks.
- Use flat surfaces and hairlines. Avoid decorative gradients, glow, glass, nested cards and icon tiles.
  Use lists for records and tables for comparisons. Give a count space only when it informs a decision.
- Use the project type scale and icon set. Check Ukrainian letters, apostrophes and changing numbers.
  Keep plain Ukrainian and English copy in the message files. Label actions with specific verbs.
- Motion shows the result of an action. Respect reduced motion. Check both themes on the actual backgrounds.
- For [visual acceptance](../playwright-check/SKILL.md#visual-acceptance), use the screen brief and UX rules.

## Optional skills

| Need | Skill |
| --- | --- |
| Unresolved pattern or new direction | `ui-research` for one question, `frontend-design` for a direction |
| Working comparison | [prototype](../prototype/SKILL.md) |
| Phone behavior or feedback | `mobile-native` for device issues, `emil-design-eng` for transitions and press states |
| Stress review | [break-ui](../break-ui/SKILL.md) |
| Record confirmed feedback on explicit request | `learn-taste` |

For a material interaction choice, compare the same task and state. Use the [design references](../../../docs/design/README.md#product-styles) selectively.

## Map only

- Preserve geometry, landmarks and scale. Never draw assigned bays in an unmarked yard.
- Keep occupancy (free, occupied, unknown), obstruction and selection legible together in 2D and 3D.
  Use shape, icon or texture as well as color, and plain text on selection. Verify contrast over every map area.
- Show each zone's confirmation age on inspection and in an accessible list, separate from overall sync time.
  Expired free and occupied observations become unknown. Distinguish missing data, network failure and zero confirmed free zones.
- Once car and position are known, keep “I parked” and “I left” one tap away. Show the selected car,
  allow arbitrary placement and resolve dense targets with zoom or a list.
- Preserve map position on sheet close. Provide keyboard and non-drag alternatives. Offer contact only when available.
  Distinguish a suggested path from verified clearance.
- Use `apple-design` for gestures, [map-critique](../map-critique/SKILL.md) for map checks
  and the [same fictional yard](references/yard.md) for comparisons.
