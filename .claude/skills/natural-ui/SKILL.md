---
name: natural-ui
description: Design rules and workflow for every screen of Smart Parking Green Street, so the UI looks like a real product and not AI-generated. Use before creating, restyling or reviewing any page, component, map marker, panel, form, empty state, colour or font in this project, or when asked for "nicer", "natural", "less AI", or "like Apple / Google / Uber". Routes to the other design skills and to the brand references in docs/design/references.
---

# natural-ui

The product: residents open a map of their yard on a phone, often outdoors and in a hurry, to see where a space is free, who
blocks them and how to get out. The map is the interface. Everything else stays quiet around it.

## Order of authority

1. The user's request and accessibility.
2. [DESIGN.md](../../../DESIGN.md) in the project root: the only source of colours, type, radii and spacing.
3. This skill.
4. Other design skills and brand references. Where they disagree with 1-3, ignore them.

## Workflow

- For a review, diagnose the supplied screen. For a local fix, preserve the surrounding style.
  Neither requires choosing a new product direction.
- For a new visual direction, start with the resident’s task. Research a specific unresolved pattern
  with `ui-research` when useful. Its one recommendation concerns that pattern only.
- Until the owner chooses a direction, compare 2–3 alternatives on the [same invented yard](references/yard.md).
  Use sketches for concept requests and `prototype` for working comparisons. Without an app, use standalone HTML.
  Keep the scene, selected zone, time and actions identical across switches. Keep picker controls clear of the map actions.
  Temporary tokens belong to each prototype. Show the tradeoff of each and wait for the owner's choice before adoption.
- Once chosen, record the rationale, semantic colours, type scale, spacing, radii, elevation, motion, map symbols,
  interaction states and examples in root `DESIGN.md`. Use those tokens in production. Extend missing roles there.
  A local preference applies only to the surface the user commented on unless explicitly generalized.
- After building, run the relevant checks below. Report evidence and limitations.

## What makes this yard recognizable

Give each concept a distinct way of reading the yard. Possible starting points:

| Direction | Distinguishing decision | Risk to test |
|---|---|---|
| Architectural plan | Outline buildings, leave driving lanes as negative space, draw car footprints to scale | Fine lines disappear outdoors |
| Neighbourhood sketch | Orient by entrances, planted areas and original vehicle silhouettes | Landmarks compete with occupancy |
| Driver’s view | Emphasize the selected car, its heading and clearance to the exit | Foreshortening hides far spaces |

These are hypotheses. A palette swap alone is one concept. Choose a distinctive detail that helps orientation.
Try materials from the scene (asphalt, painted lines, foliage) as palette sources, reserving status colours for data.
Keep the geometry faithful. Never draw assigned bays in an unmarked yard. Let close zoom reveal detail without
moving landmarks. Keep one clear focal point at overview scale. Decorative defaults below may be relaxed
for a named purpose if comparison shows a benefit. Privacy, accessibility and truthful states always apply.

## References

For forms, dialogs, lists and empty, loading or error states, read [ux-rules](references/ux-rules.md).

Read only the one or two files the direction needs, in `docs/design/references/`:

| File | Take from it |
|---|---|
| `uber.md` | black and white discipline, one main action, transport vocabulary |
| `apple.md` | hierarchy through type and space, one interactive colour |
| `google-material-3/` | colour roles, states, bottom sheets and adaptive layout |
| `airbnb.md` | friendly consumer tone, soft shapes |
| `wise.md` | green brand that is not childish, strong contrast |
| `linear.md` | dense tools: the yard editor and admin tables, not the resident map |

Borrow principles, proportions and rhythm. Do not copy logos, proprietary fonts (SF Pro on non-Apple devices, Uber Move,
Airbnb Cereal), illustrations, or a brand's whole look: the result must read as this product. These files are third-party
analyses, mostly of marketing pages. Their hero sizes and promo bands do not belong in an app screen.

## Which skill for what

| Need | Skill |
|---|---|
| New visual direction or a public page | `frontend-design` |
| Find how good products solve a pattern | `ui-research` |
| Transitions, press states, small details | `emil-design-eng` |
| Dragging the bottom sheet, map gestures | `apple-design` |
| Phone behaviour: safe areas, taps, viewport | `mobile-native` |
| Interactive alternatives | `prototype` |
| Worst-case data | `break-ui` |
| Map review, visual comparison and verification | `map-critique` |
| Record confirmed feedback on explicit request | `learn-taste` |

Open only the relevant sibling SKILL.md. Project rules take priority over conflicting generic defaults.
Cross-references to absent upstream skills are optional. Do not reinstall or delegate automatically.

## Project rules

**Map and status**
- Model occupancy (free, occupied, unknown), obstruction and selection independently.
  A selected, occupied car can also be blocked. Keep all three facts legible in 2D and 3D.
- Encode status with a redundant shape, icon or texture and plain text on selection.
  For example, use an open contour for confirmed free space, a car silhouette for occupied,
  hatching for unknown, a separate obstruction marker and a focus outline for selection.
- Show confirmation age for each zone on inspection and in an accessible list. Overall sync time is separate.
  Expired free and occupied observations both become unknown. Use the domain expiry rule.
  Missing data, network failure and zero confirmed free zones are distinct states.
- Keep the localized equivalents of “I parked” and “I left” one thumb tap away once the required car and position are known.
  Allow arbitrary placement. With several cars, make the current choice visible. Keep optional fields out of the way.
  Aim for at least 44 × 44 CSS px per action. Resolve dense targets with zoom or a list.
- Preserve map position when a sheet closes. Provide keyboard and non-drag alternatives.
  Only offer contact when available. Distinguish a suggested exit path from verified clearance.

**Colour and surface**
- Flat fills. No purple or indigo by default, no gradients as decoration, no glow, blobs or grain.
- No glass panels. One translucent bar over the map is acceptable only if text on it keeps 4.5:1 over every map area.
- One accent. Depth comes from contrast and hairlines; shadow only on things that float above the map.
- Avoid the second-wave defaults too: cream with serif and terracotta, near-black with acid green.

**Shape and layout**
- Radius depends on the role and size of the element, not one large radius everywhere.
- Not everything is a card. No cards in cards, no row of three identical icon cards, no coloured side stripe.
- Lists for lists, tables for comparisons. A number gets a big tile only if someone acts on it.
- App screens have no hero, no slogan and no feature grid.

**Type**
- The font must contain Ukrainian letters (including U+0491, U+0454, U+0456 and U+0457) and the apostrophe. Check this before choosing it.
- One family is enough. Body text is 16 px on phones. Changing numbers use `tabular-nums`.
- No small capitals label above headings, no gradient text, no single highlighted word in a headline.

**Icons and pictures**
- One icon set, one stroke width. No emoji as icons, no sparkles, no tinted square behind every icon.
- Use original drawings of invented yards. Keep all examples synthetic, including photos, vehicles and contacts.

**Motion**
- Motion answers an action or shows where something went. No fade-up on scroll, hover lift, count-up or pulsing dots.
- Respect `prefers-reduced-motion`.

**Words**
- Plain Ukrainian and plain English, both in the message files. Use specific action labels, such as the Ukrainian equivalent of "Notify owner".
- An empty state says why it is empty and what to do. An error says what happened and how to fix it.
- No marketing words, exclamation marks or arrows after links.

## Before finishing

Use [map-critique](../map-critique/SKILL.md) for the map. For other screens check real Ukrainian copy,
long names, empty and error states, keyboard focus, touch targets and reduced motion. At the end of a stage
with important changes, check 390 and 1440 CSS px using [playwright-check](../playwright-check/SKILL.md):
DOM first, captures only for visual questions. Verify contrast on actual backgrounds including selected states.
Name the detail that makes the task easier. Remove clutter only when it serves no purpose.
Report what was checked in code, browser or on hardware separately.
