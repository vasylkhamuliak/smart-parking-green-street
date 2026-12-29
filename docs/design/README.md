# Design: references and skills

Goal: an interface that looks like a real product, not a typical generated page. The project rules are in the
[natural-ui](../../.claude/skills/natural-ui/SKILL.md) skill.

## Getting started

An example request for Codex or Claude Code:

> Create three interactive map variants on the shared sample yard. Compare an architectural plan,
> an illustrated yard and a view focused on manoeuvring. Keep the selected zone when switching.
> Show how to find a confirmed free space, park and leave. Check each variant and explain the trade-offs.

All concepts share [one scene and set of states](../../.claude/skills/natural-ui/references/yard.md).
After a choice is made, record it in the root `DESIGN.md`. Until then variant palettes are temporary.

## How the skills work

Claude Code reads `.claude/skills/`. For Codex, `.agents/skills` points to the same directory.
If a client does not list skills, open the relevant SKILL.md through the links in [AGENTS.md](../../AGENTS.md).

- `ui-research` studies one specific question. Candidates: Apple Maps and Google Maps for landmarks and label density,
  Uber for the bottom sheet, Waze for the character of silhouettes.
- `frontend-design` helps to find the character of the map. [prototype](../../.claude/skills/prototype/SKILL.md)
  compares variants in the browser. Choosing a concept and integrating it are separate steps.
- `mobile-native` covers phone behaviour, `apple-design` gestures and `emil-design-eng` element feedback.
- `break-ui` tests extreme data. [map-critique](../../.claude/skills/map-critique/SKILL.md) reviews the map with a rubric
  from Impeccable. The commands of the full Impeccable package are not installed.
- [learn-taste](../../.claude/skills/learn-taste/SKILL.md) turns confirmed corrections into rules, only on request.
  Record each decision with its reason and scope.

## Product styles

[references/](references/) covers Uber, Apple, Airbnb, Wise, Linear and Google Material 3. These are third-party analyses,
not official company documents. They are a source of principles. Logos, brand fonts and illustrations are not copied.

## Sites

| Site | Purpose |
|---|---|
| [getdesign.md](https://getdesign.md) | DESIGN.md files of known brands, with previews |
| [Refero Styles](https://styles.refero.design) | Library of site styles and DESIGN.md files |
| [Mobbin](https://mobbin.com) | Screens of real applications. MCP on paid plans only |
| [Refero](https://refero.design) | Screens and flows of real products, with MCP |
| [Page Flows](https://pageflows.com) | User flows in known applications |
| [Nicelydone](https://nicelydone.club) | Web application interfaces |
| [Component Gallery](https://component.gallery) | The same component across design systems |
| [Apple HIG: Maps](https://developer.apple.com/design/human-interface-guidelines/maps) | Apple's official advice on maps |
| [Material Design 3](https://m3.material.io) | Google's official design system |
| [Uber Base](https://base.uber.com) | Uber's official design system |
| [Radix Colors](https://www.radix-ui.com/colors) | Palettes for light and dark themes |

## Sources

| What | Source | Commit | License |
|---|---|---|---|
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills) | 719bc4d | Apache-2.0 |
| `emil-design-eng`, `apple-design`, `ui-research`, `mobile-native`, `break-ui` | [emilkowalski/skills](https://github.com/emilkowalski/skills) | 3ee2f06 | MIT |
| Uber, Apple, Airbnb, Wise, Linear | [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) | 990a5dc | MIT |
| Google Material 3 | [hamen/material-3-skill](https://github.com/hamen/material-3-skill) | 14385f2 | MIT |
| `prototype`, `learn-taste` | [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/3ee2f065beba5b627beba0217d79d17b9c2a8423/skills), with adapted invocation, prototype storage and context limits | 3ee2f06 | MIT |
| Rubric in `map-critique` | [Impeccable](https://github.com/pbakaus/impeccable/blob/98b3a9d307d5e2477bac5fba66b557c8728bf3ad/.agents/skills/impeccable/reference/critique-rubric.md), with a changed introduction | 98b3a9d | [Apache-2.0](../../.claude/skills/map-critique/references/LICENSE) |
| `natural-ui`, `map-critique` review procedure | Written for this project | | |
